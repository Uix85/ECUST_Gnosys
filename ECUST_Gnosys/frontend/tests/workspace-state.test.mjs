// 职责：验证工作区阅读、笔记、对话与请求状态边界。
import assert from 'node:assert/strict'  // 注：引入此文件依赖的模块 node:assert/strict
import { after, before, test } from 'node:test'  // 注：引入此文件依赖的模块 node:test
import { setTimeout as delay } from 'node:timers/promises'  // 注：引入此文件依赖的模块 node:timers/promises
import { createServer } from 'vite'  // 注：引入此文件依赖的模块 vite
import { effectScope } from 'vue'  // 注：引入此文件依赖的模块 vue

let vite, useChat, useNotes, useReadingProgress  // 注：预留「vite」供后续流程更新
let stream  // 注：预留「事件流」供后续流程更新

class TestEventSource extends EventTarget {  // 注：将「class」传入当前表达式
  constructor() { super(); stream = this }  // 注：实现constructor操作的处理过程
  close() {}  // 注：实现关闭操作的处理过程
}  // 注：结束当前语法块、列表或调用

before(async () => {  // 注：调用 before 处理当前步骤
  globalThis.window = new EventTarget()  // 注：更新「globalThis.window」
  globalThis.location = new URL('http://127.0.0.1:8123')  // 注：更新「globalThis.location」
  globalThis.EventSource = TestEventSource  // 注：更新「globalThis.EventSource」
  vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false } })  // 注：更新「vite」
  useChat = (await vite.ssrLoadModule('/src/features/chat/useChat.ts')).useChat  // 注：更新「useChat」
  useNotes = (await vite.ssrLoadModule('/src/features/notes/useNotes.ts')).useNotes  // 注：更新「useNotes」
  useReadingProgress = (await vite.ssrLoadModule('/src/features/reading/useReadingProgress.ts')).useReadingProgress  // 注：更新「useReadingProgress」
})  // 注：结束当前语法块、列表或调用
after(async () => { await vite?.close() })  // 注：调用 after 处理当前步骤

function scoped(t, create) {  // 注：声明负责scoped的函数
  const scope = effectScope()  // 注：初始化「scope」
  t.after(() => scope.stop())  // 注：调用 t.after 处理当前步骤
  return scope.run(create)  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

const json = (value, status = 200) => new Response(JSON.stringify(value), {  // 注：初始化「json」
  status, headers: { 'Content-Type': 'application/json' },  // 注：将「状态」传入当前表达式
})  // 注：结束当前语法块、列表或调用
const deferred = () => Promise.withResolvers()  // 注：初始化「deferred」
const ignoreNotice = () => {}  // 注：初始化「ignoreNotice」

test('publishing the old note does not cancel opening another note', async t => {  // 注：调用 test 处理当前步骤
  const notes = scoped(t, () => useNotes('book', ignoreNotice))  // 注：初始化「notes」
  const first = { layer: 'L1', target: {} }  // 注：初始化「首个」
  const second = { layer: 'L2', target: { chapter_idx: 0 } }  // 注：初始化「second」
  const response = deferred()  // 注：初始化「响应」
  let openSignal  // 注：预留「打开取消信号」供后续流程更新
  t.mock.method(globalThis, 'fetch', (_path, options) => {  // 注：调用 t.mock.method 处理当前步骤
    if (JSON.parse(options.body).layer === 'L2') {  // 注：依据此条件决定是否执行相关操作
      openSignal = options.signal  // 注：更新「打开取消信号」
      return response.promise  // 注：返回当前计算的结果
    }  // 注：结束当前语法块、列表或调用
    return Promise.resolve(json({ ...first, key: 'one', content: 'First', revision: 1 }))  // 注：返回当前计算的结果
  })  // 注：结束当前语法块、列表或调用

  assert.equal(await notes.open(first), true)  // 注：调用 assert.equal 处理当前步骤
  const opening = notes.open(second)  // 注：初始化「打开中状态」
  notes.refresh(first)  // 注：调用 notes.refresh 处理当前步骤
  assert.equal(openSignal.aborted, false)  // 注：调用 assert.equal 处理当前步骤
  response.resolve(json({ ...second, key: 'two', content: 'Second', revision: 1 }))  // 注：调用 response.resolve 处理当前步骤
  assert.equal(await opening, true)  // 注：调用 assert.equal 处理当前步骤
  assert.equal(notes.note.value.key, 'two')  // 注：调用 assert.equal 处理当前步骤
})  // 注：结束当前语法块、列表或调用

test('a slow session creation cannot acquire a later new thread or its draft', async t => {  // 注：调用 test 处理当前步骤
  const chat = scoped(t, () => useChat('book', ignoreNotice))  // 注：初始化「对话」
  const creation = deferred()  // 注：初始化「creation」
  const sent = []  // 注：初始化「sent」
  t.mock.method(globalThis, 'fetch', async (path, options) => {  // 注：调用 t.mock.method 处理当前步骤
    if (path.endsWith('/sessions') && options?.method === 'POST') return creation.promise  // 注：条件满足时提前返回，跳过后续操作
    if (path.endsWith('/messages')) sent.push(JSON.parse(options.body).content)  // 注：依据此条件决定是否执行相关操作
    return json({ items: [] })  // 注：返回当前计算的结果
  })  // 注：结束当前语法块、列表或调用

  chat.newThread()  // 注：调用 chat.newThread 处理当前步骤
  const first = chat.key.value  // 注：初始化「首个」
  chat.setText('First question')  // 注：调用 chat.setText 处理当前步骤
  const sending = chat.send()  // 注：初始化「sending」
  chat.showList()  // 注：调用 chat.showList 处理当前步骤
  chat.newThread()  // 注：调用 chat.newThread 处理当前步骤
  const second = chat.key.value  // 注：初始化「second」
  chat.setText('Second question')  // 注：调用 chat.setText 处理当前步骤

  assert.notEqual(second, first)  // 注：调用 assert.notEqual 处理当前步骤
  creation.resolve(json({ id: 'created' }))  // 注：调用 creation.resolve 处理当前步骤
  assert.equal(await sending, true)  // 注：调用 assert.equal 处理当前步骤
  assert.equal(chat.key.value, second)  // 注：调用 assert.equal 处理当前步骤
  assert.equal(chat.current.value, undefined)  // 注：调用 assert.equal 处理当前步骤
  assert.equal(chat.draft.value.text, 'Second question')  // 注：调用 assert.equal 处理当前步骤
  assert.deepEqual(sent, ['First question'])  // 注：调用 assert.deepEqual 处理当前步骤
})  // 注：结束当前语法块、列表或调用

test('Chat recovers the terminal snapshot after a transient end-of-stream read failure', async t => {  // 注：调用 test 处理当前步骤
  const chat = scoped(t, () => useChat('book', ignoreNotice))  // 注：初始化「对话」
  const retried = deferred()  // 注：初始化「retried」
  let reads = 0  // 注：初始化「reads」
  t.mock.method(globalThis, 'fetch', async path => {  // 注：调用 t.mock.method 处理当前步骤
    if (!path.endsWith('/session')) return json({ items: [] })  // 注：条件满足时提前返回，跳过后续操作
    reads++  // 注：递增此处使用的计数
    if (reads === 2) throw new TypeError('Network unavailable')  // 注：条件满足时抛出异常，由上层显示或处理
    if (reads === 3) retried.resolve()  // 注：依据此条件决定是否执行相关操作
    return json({ id: 'session', messages: [{ id: 'reply', role: 'assistant', status: reads === 1 ? 'running' : 'completed' }] })  // 注：返回当前计算的结果
  })  // 注：结束当前语法块、列表或调用

  await chat.openSession('session')  // 注：等待 chat.openSession 处理当前步骤
  stream.dispatchEvent(new Event('end'))  // 注：调用 stream.dispatchEvent 处理当前步骤
  await delay(0)  // 注：等待 delay 处理当前步骤
  assert.equal(chat.needsSync.value, true)  // 注：调用 assert.equal 处理当前步骤
  await Promise.race([retried.promise, delay(3000, undefined, { ref: false })])  // 注：等待 Promise.race 处理当前步骤
  await delay(0)  // 注：等待 delay 处理当前步骤
  assert.equal(reads, 3)  // 注：调用 assert.equal 处理当前步骤
  assert.equal(chat.needsSync.value, false)  // 注：调用 assert.equal 处理当前步骤
  assert.equal(chat.answering.value, undefined)  // 注：调用 assert.equal 处理当前步骤
  assert.equal(chat.messages.value[0].status, 'completed')  // 注：调用 assert.equal 处理当前步骤
})  // 注：结束当前语法块、列表或调用

test('unsynchronized Chat can be recovered manually', async t => {  // 注：调用 test 处理当前步骤
  const chat = scoped(t, () => useChat('book', ignoreNotice))  // 注：初始化「对话」
  let failed = true  // 注：初始化「失败」
  t.mock.method(globalThis, 'fetch', async () => failed ? json({}, 409) : json({ id: 'session', messages: [] }))  // 注：调用 t.mock.method 处理当前步骤
  await chat.openSession('session')  // 注：等待 chat.openSession 处理当前步骤
  assert.equal(chat.needsSync.value, true)  // 注：调用 assert.equal 处理当前步骤
  failed = false  // 注：更新「失败」
  chat.reload()  // 注：调用 chat.reload 处理当前步骤
  await delay(0)  // 注：等待 delay 处理当前步骤
  assert.equal(chat.needsSync.value, false)  // 注：调用 assert.equal 处理当前步骤
  assert.equal(chat.current.value.id, 'session')  // 注：调用 assert.equal 处理当前步骤
})  // 注：结束当前语法块、列表或调用

test('opening a chapter immediately writes progress and pagehide drains later scrolls in order', async t => {  // 注：调用 test 处理当前步骤
  const saves = []  // 注：初始化「saves」
  const firstWrite = deferred()  // 注：初始化「firstWrite」
  const schedule = scoped(t, () => useReadingProgress(async position => {  // 注：初始化「调度」
    saves.push(position.paragraphIndex)  // 注：调用 saves.push 处理当前步骤
    if (saves.length === 1) await firstWrite.promise  // 注：依据此条件决定是否执行相关操作
  }, ignoreNotice))  // 注：续写多行表达式或类型定义
  const position = paragraphIndex => ({ chapterIndex: 1, paragraphIndex, fingerprint: 'fingerprint', quote: 'text' })  // 注：初始化「阅读位置」

  schedule(position(0), true)  // 注：调用 schedule 处理当前步骤
  assert.deepEqual(saves, [0])  // 注：调用 assert.deepEqual 处理当前步骤
  schedule(position(2))  // 注：调用 schedule 处理当前步骤
  schedule(position(4))  // 注：调用 schedule 处理当前步骤
  assert.deepEqual(saves, [0])  // 注：调用 assert.deepEqual 处理当前步骤
  window.dispatchEvent(new Event('pagehide'))  // 注：调用 window.dispatchEvent 处理当前步骤
  firstWrite.resolve()  // 注：调用 firstWrite.resolve 处理当前步骤
  await delay(0)  // 注：等待 delay 处理当前步骤
  assert.deepEqual(saves, [0, 4])  // 注：调用 assert.deepEqual 处理当前步骤
})  // 注：结束当前语法块、列表或调用
