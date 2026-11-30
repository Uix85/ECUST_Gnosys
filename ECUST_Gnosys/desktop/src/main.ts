import { app, BrowserWindow, dialog, Menu } from 'electron'
import { join } from 'node:path'
import { isStopping, managedChildren, startPackagedBackend, stopPackagedBackend } from './backend.js'
import { createWindow, pageUrl } from './window.js'

const defaultPage = 'http://127.0.0.1:8123/'
let quitInProgress = false
app.setName('Gnosys')
if (process.platform === 'win32') app.setPath('userData', join(app.getPath('appData'), 'Gnosys'))

async function openReader() {
  let window: BrowserWindow | undefined
  try {
    const page = app.isPackaged
      ? await startPackagedBackend()
      : pageUrl(process.env.GNOSYS_DESKTOP_URL ?? defaultPage)
    window = createWindow(page)
    window.show()
    await window.loadURL(page.href)
    if (app.isPackaged) {
      for (const child of managedChildren()) {
        if (child.exitCode !== null || child.signalCode !== null) {
          throw new Error(`本地服务在启动后意外退出（${child.exitCode ?? child.signalCode ?? 'unknown'}）。请查看用户数据目录下的 logs/backend.log。`)
        }
        child.once('exit', code => {
          if (isStopping() || quitInProgress) return
          void dialog.showMessageBox(window!, {
            type: 'error',
            title: 'Gnosys 服务已停止',
            message: `本地服务意外退出（${code ?? 'unknown'}）。请查看用户数据目录下的 logs/backend.log。`,
          }).then(() => app.quit())
        })
      }
    }
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '未知错误'
    dialog.showErrorBox('Gnosys 无法打开', message)
    if (window && !window.isDestroyed()) window.destroy()
    app.quit()
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const window = BrowserWindow.getAllWindows()[0]
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })
  app.on('before-quit', event => {
    if (!app.isPackaged || quitInProgress) return
    event.preventDefault()
    quitInProgress = true
    void stopPackagedBackend().finally(() => app.exit(0))
  })
  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    void openReader()
  })
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void openReader()
  })
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
