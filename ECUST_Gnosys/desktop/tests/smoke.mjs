// 职责：在真实 Electron 窗口验收阅读器核心交互。
import assert from 'node:assert/strict'  // 注：引入此文件依赖的模块 node:assert/strict
import { mkdtempSync } from 'node:fs'  // 注：引入此文件依赖的模块 node:fs
import { join } from 'node:path'  // 注：引入此文件依赖的模块 node:path
import { app } from 'electron'  // 注：引入此文件依赖的模块 electron
import { createWindow, pageUrl } from '../dist/window.js'  // 注：引入此文件依赖的模块 ../dist/window.js

const url = process.env.GNOSYS_DESKTOP_TEST_URL  // 注：初始化「地址」
const output = process.env.GNOSYS_DESKTOP_TEST_DATA  // 注：初始化「output」
if (!url || !output) throw new Error('Set GNOSYS_DESKTOP_TEST_URL and GNOSYS_DESKTOP_TEST_DATA for a disposable QA server')  // 注：条件满足时抛出异常，由上层显示或处理
app.setPath('userData', mkdtempSync(join(output, 'electron-')))  // 注：调用 app.setPath 处理当前步骤
app.commandLine.appendSwitch('disable-gpu')  // 注：调用 app.commandLine.appendSwitch 处理当前步骤

let window  // 注：预留「窗口」供后续流程更新
const watchdog = setTimeout(() => {  // 注：延后执行回调，使连续事件可合并或重试有间隔
  console.error('Electron desktop smoke test timed out')  // 注：调用 console.error 处理当前步骤
  app.exit(1)  // 注：调用 app.exit 处理当前步骤
}, 30_000)  // 注：续写多行表达式或类型定义

async function run() {  // 注：声明负责任务的异步函数
  assert.throws(() => pageUrl('https://example.com'))  // 注：调用 assert.throws 处理当前步骤
  assert.throws(() => pageUrl('http://username@127.0.0.1:8137/'))  // 注：调用 assert.throws 处理当前步骤
  window = createWindow(pageUrl(url))  // 注：更新「窗口」
  await window.loadURL(url)  // 注：等待 window.loadURL 处理当前步骤
  const library = await waitFor('document.querySelector(".book-card a")?.href')  // 注：等待「library」的异步结果
  const encodedBookId = new URL(library).pathname.split('/').at(-1)  // 注：初始化「encodedBookId」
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
  await window.loadURL(library + '/0')  // 注：等待 window.loadURL 处理当前步骤
  const title = await waitFor('document.querySelector("#chapter-content[aria-busy=false] .source") && document.querySelector("#chapter-title").textContent')  // 注：等待「标题」的异步结果
  assert.ok(title)  // 注：调用 assert.ok 处理当前步骤
  assert.equal(await window.webContents.executeJavaScript('typeof require'), 'undefined')  // 注：调用 assert.equal 处理当前步骤
  assert.equal(await window.webContents.executeJavaScript('typeof process'), 'undefined')  // 注：调用 assert.equal 处理当前步骤
  assert.equal(await window.webContents.executeJavaScript('!!document.querySelector("#gnosys-app[data-page=reader]")'), true)  // 注：调用 assert.equal 处理当前步骤

  await window.webContents.executeJavaScript('document.querySelector(\'[data-note-layer="L4"]\').click()')  // 注：等待 window.webContents.executeJavaScript 处理当前步骤
  await waitFor('document.querySelector("dialog[open] label")?.textContent.includes("输入当前位置")')  // 注：等待 waitFor 处理当前步骤
  await submitDialog('社会关系')  // 注：等待 submitDialog 处理当前步骤
  await waitFor('document.querySelector("[data-panel=note]").getAttribute("aria-selected") === "true" && document.querySelector("#note-target")?.textContent.includes("社会关系")')  // 注：等待 waitFor 处理当前步骤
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
  await waitFor('document.querySelector("dialog[open] input")?.value === "实践"')  // 注：等待 waitFor 处理当前步骤
  await submitDialog('实践')  // 注：等待 submitDialog 处理当前步骤
  await waitFor('window.__testConfirmedTerm === "实践"')  // 注：等待 waitFor 处理当前步骤

  await window.webContents.executeJavaScript('document.querySelector("[data-panel=chat]").click()')  // 注：等待 window.webContents.executeJavaScript 处理当前步骤
  const row = JSON.stringify('.session-item[data-session-id="' + session.id + '"]')  // 注：初始化「行」
  await waitFor('!!document.querySelector(' + row + ')')  // 注：等待 waitFor 处理当前步骤
  await window.webContents.executeJavaScript(`document.querySelector(${row}).dispatchEvent(new MouseEvent('contextmenu', {bubbles:true}))`)  // 注：等待 window.webContents.executeJavaScript 处理当前步骤
  await window.webContents.executeJavaScript('document.querySelector("#rename-session").click()')  // 注：等待 window.webContents.executeJavaScript 处理当前步骤
  await waitFor('document.querySelector("dialog[open] label")?.textContent === "对话名称"')  // 注：等待 waitFor 处理当前步骤
  await submitDialog('桌面重命名验收')  // 注：等待 submitDialog 处理当前步骤
  await waitFor(`document.querySelector(${row})?.textContent.includes('桌面重命名验收')`)  // 注：等待 waitFor 处理当前步骤

  await window.webContents.executeJavaScript('document.querySelector("#next").click()')  // 注：等待 window.webContents.executeJavaScript 处理当前步骤
  await waitFor('location.hash === "#source=1:0" && document.querySelector("#chapter-counter")?.textContent.startsWith("2 /")')  // 注：等待 waitFor 处理当前步骤
  await window.loadURL(url)  // 注：等待 window.loadURL 处理当前步骤
  await waitFor(`(async () => {
    const response = await fetch('/api/v1/workspace/' + ${JSON.stringify(encodedBookId)} + '/state')
    return response.ok && (await response.json()).chapter_idx === 1
  })()`)
  console.log(JSON.stringify({ library: true, reader: true, nextChapter: true, progress: true, isolatedRenderer: true, termDialog: true, confirmTermDialog: true, renameDialog: true, title }))  // 注：调用 console.log 处理当前步骤
  window.destroy()  // 注：调用 window.destroy 处理当前步骤
}  // 注：结束当前语法块、列表或调用

void app.whenReady().then(run).then(() => {  // 注：调用 app.whenReady 处理当前步骤
  clearTimeout(watchdog)  // 注：取消尚未触发的定时任务
  app.exit(0)  // 注：调用 app.exit 处理当前步骤
}, error => {  // 注：续写多行表达式或类型定义
  clearTimeout(watchdog)  // 注：取消尚未触发的定时任务
  console.error(error)  // 注：调用 console.error 处理当前步骤
  if (window && !window.isDestroyed()) window.destroy()  // 注：依据此条件决定是否执行相关操作
  app.exit(1)  // 注：调用 app.exit 处理当前步骤
})  // 注：结束当前语法块、列表或调用

async function submitDialog(text) {  // 注：声明负责submitDialog的异步函数
  await window.webContents.executeJavaScript(`(() => {
    const prompt = document.querySelector('dialog[open]')
    const input = prompt.querySelector('input')
    input.value = ${JSON.stringify(text)}
    input.dispatchEvent(new Event('input', { bubbles: true }))
    prompt.querySelector('form').requestSubmit()
  })()`)
}  // 注：结束当前语法块、列表或调用

async function waitFor(expression) {  // 注：声明负责waitFor的异步函数
  for (let index = 0; index < 60; index++) {  // 注：依次处理集合中的条目
    const result = await window.webContents.executeJavaScript(expression)  // 注：等待「结果」的异步结果
    if (result) return result  // 注：条件满足时提前返回，跳过后续操作
    await new Promise(resolve => setTimeout(resolve, 100))  // 注：延后执行回调，使连续事件可合并或重试有间隔
  }  // 注：结束当前语法块、列表或调用
  throw new Error('Desktop UI timeout: ' + expression)  // 注：以明确的异常终止当前操作
}  // 注：结束当前语法块、列表或调用

// 下列行属于传入渲染进程的 JavaScript 字符串，按原始文件行号记录。
// 原文件第 26 行  等待「会话」的异步结果
// 原文件第 27 行  初始化「headers」
// 原文件第 28 行  等待「fixture」的异步结果
// 原文件第 29 行  条件满足时抛出异常，由上层显示或处理
// 原文件第 30 行  拼接此功能的同源 API 路径前缀
// 原文件第 31 行  等待「响应」的异步结果
// 原文件第 32 行  条件满足时抛出异常，由上层显示或处理
// 原文件第 33 行  等待「created」的异步结果
// 原文件第 34 行  等待「发送」的异步结果
// 原文件第 35 行  提供字段「方法」
// 原文件第 36 行  结束当前语法块、列表或调用
// 原文件第 37 行  条件满足时抛出异常，由上层显示或处理
// 原文件第 38 行  返回当前计算的结果
// 原文件第 39 行  续写多行表达式或类型定义
// 原文件第 51 行  等待 window.webContents.executeJavaScript 处理当前步骤
// 原文件第 52 行  初始化「请求」
// 原文件第 53 行  更新「window.fetch」
// 原文件第 54 行  条件满足时提前返回，跳过后续操作
// 原文件第 55 行  初始化「请求体」
// 原文件第 56 行  条件满足时提前返回，跳过后续操作
// 原文件第 57 行  提供字段「消息」
// 原文件第 58 行  续写多行表达式或类型定义
// 原文件第 59 行  更新「window.__testConfirmedTerm」
// 原文件第 60 行  更新「window.fetch」
// 原文件第 61 行  返回当前计算的结果
// 原文件第 62 行  结束当前语法块、列表或调用
// 原文件第 63 行  调用 document.querySelector 处理当前步骤
// 原文件第 64 行  续写多行表达式或类型定义
// 原文件第 81 行  等待 waitFor 处理当前步骤
// 原文件第 82 行  等待「响应」的异步结果
// 原文件第 83 行  返回当前计算的结果
// 原文件第 84 行  续写多行表达式或类型定义
// 原文件第 100 行  等待 window.webContents.executeJavaScript 处理当前步骤
// 原文件第 101 行  初始化「prompt」
// 原文件第 102 行  初始化「输入项」
// 原文件第 103 行  更新「输入项」
// 原文件第 104 行  调用 input.dispatchEvent 处理当前步骤
// 原文件第 105 行  调用 prompt.querySelector 处理当前步骤
// 原文件第 106 行  续写多行表达式或类型定义
