import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer } from 'vite'
import { effectScope } from 'vue'

let vite, useChat, useNotes, useReadingProgress
let stream

class TestEventSource extends EventTarget {
  constructor() { super(); stream = this }
  close() {}
}

before(async () => {
  globalThis.window = new EventTarget()
  globalThis.location = new URL('http://127.0.0.1:8123')
  globalThis.EventSource = TestEventSource
  vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false } })
  useChat = (await vite.ssrLoadModule('/src/features/chat/useChat.ts')).useChat
  useNotes = (await vite.ssrLoadModule('/src/features/notes/useNotes.ts')).useNotes
  useReadingProgress = (await vite.ssrLoadModule('/src/features/reading/useReadingProgress.ts')).useReadingProgress
})
after(async () => { await vite?.close() })

function scoped(t, create) {
  const scope = effectScope()
  t.after(() => scope.stop())
  return scope.run(create)
}

const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status, headers: { 'Content-Type': 'application/json' },
})
const deferred = () => Promise.withResolvers()
const ignoreNotice = () => {}

test('publishing the old note does not cancel opening another note', async t => {
  const notes = scoped(t, () => useNotes('book', ignoreNotice))
  const first = { layer: 'L1', target: {} }
  const second = { layer: 'L2', target: { chapter_idx: 0 } }
  const response = deferred()
  let openSignal
  t.mock.method(globalThis, 'fetch', (_path, options) => {
    if (JSON.parse(options.body).layer === 'L2') {
      openSignal = options.signal
      return response.promise
    }
    return Promise.resolve(json({ ...first, key: 'one', content: 'First', revision: 1 }))
  })

  assert.equal(await notes.open(first), true)
  const opening = notes.open(second)
  notes.refresh(first)
  assert.equal(openSignal.aborted, false)
  response.resolve(json({ ...second, key: 'two', content: 'Second', revision: 1 }))
  assert.equal(await opening, true)
  assert.equal(notes.note.value.key, 'two')
})

test('a slow session creation cannot acquire a later new thread or its draft', async t => {
  const chat = scoped(t, () => useChat('book', ignoreNotice))
  const creation = deferred()
  const sent = []
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    if (path.endsWith('/sessions') && options?.method === 'POST') return creation.promise
    if (path.endsWith('/messages')) sent.push(JSON.parse(options.body).content)
    return json({ items: [] })
  })

  chat.newThread()
  const first = chat.key.value
  chat.setText('First question')
  const sending = chat.send()
  chat.showList()
  chat.newThread()
  const second = chat.key.value
  chat.setText('Second question')

  assert.notEqual(second, first)
  creation.resolve(json({ id: 'created' }))
  assert.equal(await sending, true)
  assert.equal(chat.key.value, second)
  assert.equal(chat.current.value, undefined)
  assert.equal(chat.draft.value.text, 'Second question')
  assert.deepEqual(sent, ['First question'])
})

test('Chat recovers the terminal snapshot after a transient end-of-stream read failure', async t => {
  const chat = scoped(t, () => useChat('book', ignoreNotice))
  const retried = deferred()
  let reads = 0
  t.mock.method(globalThis, 'fetch', async path => {
    if (!path.endsWith('/session')) return json({ items: [] })
    reads++
    if (reads === 2) throw new TypeError('Network unavailable')
    if (reads === 3) retried.resolve()
    return json({ id: 'session', messages: [{ id: 'reply', role: 'assistant', status: reads === 1 ? 'running' : 'completed' }] })
  })

  await chat.openSession('session')
  stream.dispatchEvent(new Event('end'))
  await delay(0)
  assert.equal(chat.needsSync.value, true)
  await Promise.race([retried.promise, delay(3000, undefined, { ref: false })])
  await delay(0)
  assert.equal(reads, 3)
  assert.equal(chat.needsSync.value, false)
  assert.equal(chat.answering.value, undefined)
  assert.equal(chat.messages.value[0].status, 'completed')
})

test('unsynchronized Chat can be recovered manually', async t => {
  const chat = scoped(t, () => useChat('book', ignoreNotice))
  let failed = true
  t.mock.method(globalThis, 'fetch', async () => failed ? json({}, 409) : json({ id: 'session', messages: [] }))
  await chat.openSession('session')
  assert.equal(chat.needsSync.value, true)
  failed = false
  chat.reload()
  await delay(0)
  assert.equal(chat.needsSync.value, false)
  assert.equal(chat.current.value.id, 'session')
})

test('opening a chapter immediately writes progress and pagehide drains later scrolls in order', async t => {
  const saves = []
  const firstWrite = deferred()
  const schedule = scoped(t, () => useReadingProgress(async position => {
    saves.push(position.paragraphIndex)
    if (saves.length === 1) await firstWrite.promise
  }, ignoreNotice))
  const position = paragraphIndex => ({ chapterIndex: 1, paragraphIndex, fingerprint: 'fingerprint', quote: 'text' })

  schedule(position(0), true)
  assert.deepEqual(saves, [0])
  schedule(position(2))
  schedule(position(4))
  assert.deepEqual(saves, [0])
  window.dispatchEvent(new Event('pagehide'))
  firstWrite.resolve()
  await delay(0)
  assert.deepEqual(saves, [0, 4])
})
