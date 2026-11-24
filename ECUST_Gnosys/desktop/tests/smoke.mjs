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
  await window.loadURL(library)
  const title = await waitFor('document.querySelector("#chapter-content[aria-busy=false] .source") && document.querySelector("#chapter-title").textContent')
  assert.ok(title)
  assert.equal(await window.webContents.executeJavaScript('typeof require'), 'undefined')
  assert.equal(await window.webContents.executeJavaScript('typeof process'), 'undefined')
  assert.equal(await window.webContents.executeJavaScript('!!document.querySelector("#gnosys-app[data-page=reader]")'), true)
  await window.webContents.executeJavaScript('document.querySelector("#next").click()')
  await waitFor('location.hash === "#source=1:0" && document.querySelector("#chapter-counter")?.textContent.startsWith("2 /")')
  console.log(JSON.stringify({ library: true, reader: true, nextChapter: true, isolatedRenderer: true, title }))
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

async function waitFor(expression) {
  for (let index = 0; index < 60; index++) {
    const result = await window.webContents.executeJavaScript(expression)
    if (result) return result
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  throw new Error('Desktop UI timeout: ' + expression)
}
