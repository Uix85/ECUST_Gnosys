import { spawn, type ChildProcess } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { cp } from 'node:fs/promises'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:net'
import { app, dialog } from 'electron'

const serverPort = 8123
const agentPort = 8124
const localHost = '127.0.0.1'
const startupTimeoutMs = 30_000
const children: ChildProcess[] = []
const launchErrors = new WeakMap<ChildProcess, Error>()
let stopping = false

export function managedChildren() {
  return children
}

export async function startPackagedBackend(): Promise<URL> {
  const resources = process.resourcesPath
  const dataDir = join(app.getPath('userData'), 'database')
  const booksDir = join(dataDir, 'books')
  const runtimeDir = join(resources, 'app-runtime')
  const uiDir = join(resources, 'app-ui', 'dist')
  const executableDir = join(resources, 'backend')
  const agentExe = join(executableDir, 'gnosys-agent', 'gnosys-agent.exe')
  const serverExe = join(executableDir, 'gnosys-server', 'gnosys-server.exe')

  if (!existsSync(agentExe) || !existsSync(serverExe) || !existsSync(join(uiDir, '.vite', 'manifest.json'))) {
    throw new Error('安装包缺少 Agent、Server 或前端资源。请重新构建 Windows 安装包。')
  }

  await Promise.all([
    assertPortAvailable(agentPort, 'Agent'),
    assertPortAvailable(serverPort, 'Server'),
  ])
  await migrateLegacyDatabase(dataDir)
  mkdirSync(booksDir, { recursive: true })
  mkdirSync(join(app.getPath('userData'), 'logs'), { recursive: true })
  const logFile = join(app.getPath('userData'), 'logs', 'backend.log')
  const fd = openSync(logFile, 'a')
  const token = randomBytes(32).toString('base64url')
  const agentUrl = `http://${localHost}:${agentPort}`
  const serverUrl = `http://${localHost}:${serverPort}`
  const env = {
    ...process.env,
    GNOSYS_PROJECT_DIR: runtimeDir,
    GNOSYS_TEMPLATE_DIR: join(runtimeDir, 'frontend', 'templates'),
    GNOSYS_DATA_DIR: dataDir,
    GNOSYS_SETTINGS_DB: join(dataDir, 'settings.db'),
    GNOSYS_AGENT_STATE_DB: join(dataDir, 'agent-state.db'),
    GNOSYS_BOOKS_DIR: booksDir,
    GNOSYS_UI_DIST: uiDir,
    GNOSYS_UI_DEV: '0',
    GNOSYS_AGENT_MODE: 'http',
    GNOSYS_AGENT_HOST: localHost,
    GNOSYS_AGENT_PORT: String(agentPort),
    GNOSYS_AGENT_TOKEN: token,
    GNOSYS_AGENT_URL: agentUrl,
    GNOSYS_SERVER_HOST: localHost,
    GNOSYS_SERVER_PORT: String(serverPort),
    GNOSYS_SERVER_URL: serverUrl,
  }

  const agent = launch(agentExe, env, fd)
  try {
    await waitForService(agent, `${agentUrl}/health`, 'Agent')
    const server = launch(serverExe, env, fd)
    await waitForService(server, serverUrl, 'Server')
    return new URL(serverUrl)
  } catch (cause) {
    await stopPackagedBackend()
    throw cause
  } finally {
    closeSync(fd)
  }
}

function launch(executable: string, env: NodeJS.ProcessEnv, logFd: number) {
  const child = spawn(executable, [], { env, windowsHide: true, stdio: ['ignore', logFd, logFd] })
  children.push(child)
  child.on('error', error => {
    launchErrors.set(child, error)
    console.error(`Failed to launch ${executable}:`, error)
  })
  return child
}

async function waitForService(child: ChildProcess, url: string, label: string) {
  const deadline = Date.now() + startupTimeoutMs
  while (Date.now() < deadline) {
    const launchError = launchErrors.get(child)
    if (launchError) throw new Error(`${label} 无法启动：${launchError.message}`)
    if (child.exitCode !== null || child.signalCode !== null) throw new Error(`${label} 启动失败，请查看用户数据目录下的 logs/backend.log。`)
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1000) })
      if (response.ok) {
        if (child.exitCode !== null || child.signalCode !== null) {
          throw new Error(`${label} 启动进程已退出；目标地址可能由其他服务占用。`)
        }
        return
      }
    } catch {
      // The local service is still starting; retry until the bounded deadline.
    }
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  throw new Error(`${label} 启动超时，请查看用户数据目录下的 logs/backend.log。`)
}

export async function stopPackagedBackend() {
  stopping = true
  for (const child of [...children].reverse()) {
    if (child.exitCode !== null || child.signalCode !== null) continue
    if (process.platform === 'win32' && child.pid) {
      await new Promise<void>(resolve => {
        const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
          windowsHide: true,
          stdio: 'ignore',
        })
        killer.once('error', () => resolve())
        killer.once('exit', () => resolve())
      })
    } else {
      child.kill('SIGTERM')
    }
    await waitForExit(child, 5000)
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL')
      await waitForExit(child, 5000)
    }
  }
  children.length = 0
  stopping = false
}

export function isStopping() {
  return stopping
}

function assertPortAvailable(port: number, label: string) {
  return new Promise<void>((resolve, reject) => {
    const probe = createServer()
    probe.once('error', () => reject(new Error(`${label} 端口 ${port} 已被占用；请关闭占用程序后重试。`)))
    probe.listen(port, localHost, () => {
      probe.close(error => error
        ? reject(new Error(`${label} 端口 ${port} 检查失败：${error.message}`))
        : resolve())
    })
  })
}

function waitForExit(child: ChildProcess, timeoutMs: number) {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve()
  return new Promise<void>(resolve => {
    const timeout = setTimeout(() => {
      child.removeListener('exit', onExit)
      resolve()
    }, timeoutMs)
    const onExit = () => {
      clearTimeout(timeout)
      resolve()
    }
    child.once('exit', onExit)
  })
}

async function migrateLegacyDatabase(destination: string) {
  const marker = join(app.getPath('userData'), 'legacy-import.json')
  if (existsSync(marker) || hasEntries(destination)) return

  const choice = await dialog.showMessageBox({
    type: 'question',
    title: '导入旧书库数据',
    message: '是否从旧项目的 database 文件夹导入书籍、笔记和设置？',
    detail: '导入会复制数据到当前用户目录，不会删除或修改旧项目数据。',
    buttons: ['选择旧 database 文件夹', '暂不导入'],
    defaultId: 0,
    cancelId: 1,
  })

  if (choice.response === 0) {
    const picked = await dialog.showOpenDialog({ properties: ['openDirectory'] })
    const source = picked.filePaths[0]
    if (!source) return
    if (source && source !== destination && (existsSync(join(source, 'books')) || existsSync(join(source, 'settings.db')))) {
      await cp(source, destination, { recursive: true, errorOnExist: true, force: false })
    } else {
      await dialog.showMessageBox({ type: 'warning', title: '未导入数据', message: '所选文件夹不是有效的 database 目录。应用将以空书库启动。' })
      return
    }
  }

  writeFileSync(marker, JSON.stringify({ completedAt: new Date().toISOString() }), 'utf8')
}

function hasEntries(path: string) {
  return existsSync(path) && statSync(path).isDirectory() && readdirSync(path).length > 0
}
