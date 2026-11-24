import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import { createWindow, pageUrl } from '../dist/window.js'

const url = process.env.GNOSYS_DESKTOP_TEST_URL
const output = process.env.GNOSYS_DESKTOP_TEST_DATA
if (!url || !output) throw new Error('Set GNOSYS_DESKTOP_TEST_URL and GNOSYS_DESKTOP_TEST_DATA for a disposable QA server')
app.setPath('userData', mkdtempSync(join(output, 'electron-')))
app.commandLine.appendSwitch('disable-gpu')

let window
const watchdog = setTimeout(() => {
  console.error('Electron desktop smoke test timed out')
  app.exit(1)
}, 30_000)

async function run() {
  assert.throws(() => pageUrl('https://example.com'))
  assert.throws(() => pageUrl('http://username@127.0.0.1:8137/'))
  window = createWindow(pageUrl(url))
  await window.loadURL(url)
  const library = await waitFor('document.querySelector(".book-card a")?.href')
  const encodedBookId = new URL(library).pathname.split('/').at(-1)
  const session = await window.webContents.executeJavaScript(`(async () => {
    const headers = { 'Content-Type': 'application/json' }
    const fixture = await fetch('/__qa/model', { method: 'POST', headers, body: '{}' })
    if (!fixture.ok) throw new Error('Run with the disposable browser_server.py fixture')
    const base = '/api/v1/chat/' + ${JSON.stringify(encodedBookId)} + '/sessions'
    const response = await fetch(base, { method: 'POST', headers, body: '{}' })
    if (!response.ok) throw new Error('Could not create the disposable Chat session')
    const created = await response.json()
    const send = await fetch(base + '/' + created.id + '/messages', {
      method: 'POST', headers, body: JSON.stringify({ content: '桌面离线验收', request_id: crypto.randomUUID() }),
    })
    if (!send.ok) throw new Error('Could not seed a visible Chat session')
    return created
  })()`)
  await window.loadURL(library + '/0')
  const title = await waitFor('document.querySelector("#chapter-content[aria-busy=false] .source") && document.querySelector("#chapter-title").textContent')
  assert.ok(title)
  assert.equal(await window.webContents.executeJavaScript('typeof require'), 'undefined')
  assert.equal(await window.webContents.executeJavaScript('typeof process'), 'undefined')
  assert.equal(await window.webContents.executeJavaScript('!!document.querySelector("#gnosys-app[data-page=reader]")'), true)

  await window.webContents.executeJavaScript('document.querySelector(\'[data-note-layer="L4"]\').click()')
  await waitFor('document.querySelector("dialog[open] label")?.textContent.includes("输入当前位置")')
  await submitDialog('社会关系')
  await waitFor('document.querySelector("[data-panel=note]").getAttribute("aria-selected") === "true" && document.querySelector("#note-target")?.textContent.includes("社会关系")')
  await window.webContents.executeJavaScript(`(() => {
    const request = window.fetch.bind(window)
    window.fetch = (path, options) => {
      if (typeof path !== 'string' || !path.endsWith('/runs') || options?.method !== 'POST') return request(path, options)
      const body = JSON.parse(options.body)
      if (body.target?.term === '社会关系') return Promise.resolve(Response.json({ error: {
        message: '请确认术语', details: { action: 'confirm', candidates: ['实践'] },
      } }, { status: 409 }))
      window.__testConfirmedTerm = body.target?.term
      window.fetch = request
      return Promise.resolve(Response.json({}))
    }
    document.querySelector('#generate-note').click()
  })()`)
  await waitFor('document.querySelector("dialog[open] input")?.value === "实践"')
  await submitDialog('实践')
  await waitFor('window.__testConfirmedTerm === "实践"')

  await window.webContents.executeJavaScript('document.querySelector("[data-panel=chat]").click()')
  const row = JSON.stringify('.session-item[data-session-id="' + session.id + '"]')
  await waitFor('!!document.querySelector(' + row + ')')
  await window.webContents.executeJavaScript(`document.querySelector(${row}).dispatchEvent(new MouseEvent('contextmenu', {bubbles:true}))`)
  await window.webContents.executeJavaScript('document.querySelector("#rename-session").click()')
  await waitFor('document.querySelector("dialog[open] label")?.textContent === "对话名称"')
  await submitDialog('桌面重命名验收')
  await waitFor(`document.querySelector(${row})?.textContent.includes('桌面重命名验收')`)

  await window.webContents.executeJavaScript('document.querySelector("#next").click()')
  await waitFor('location.hash === "#source=1:0" && document.querySelector("#chapter-counter")?.textContent.startsWith("2 /")')
  await window.loadURL(url)
  await waitFor(`(async () => {
    const response = await fetch('/api/v1/workspace/' + ${JSON.stringify(encodedBookId)} + '/state')
    return response.ok && (await response.json()).chapter_idx === 1
  })()`)
  console.log(JSON.stringify({ library: true, reader: true, nextChapter: true, progress: true, isolatedRenderer: true, termDialog: true, confirmTermDialog: true, renameDialog: true, title }))
  window.destroy()
}

void app.whenReady().then(run).then(() => {
  clearTimeout(watchdog)
  app.exit(0)
}, error => {
  clearTimeout(watchdog)
  console.error(error)
  if (window && !window.isDestroyed()) window.destroy()
  app.exit(1)
})

async function submitDialog(text) {
  await window.webContents.executeJavaScript(`(() => {
    const prompt = document.querySelector('dialog[open]')
    const input = prompt.querySelector('input')
    input.value = ${JSON.stringify(text)}
    input.dispatchEvent(new Event('input', { bubbles: true }))
    prompt.querySelector('form').requestSubmit()
  })()`)
}

async function waitFor(expression) {
  for (let index = 0; index < 60; index++) {
    const result = await window.webContents.executeJavaScript(expression)
    if (result) return result
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  throw new Error('Desktop UI timeout: ' + expression)
}
