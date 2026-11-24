import { computed, onScopeDispose, readonly, ref, shallowRef } from 'vue'
import { referencePayload, type ReadingReference } from '../../entities/source'
import { subscribeEvents } from '../../shared/api/events'
import { HttpError, isRecord } from '../../shared/api/http'
import { chatApi, toolTrace, type Message, type Session } from './chatApi'

interface Draft {
  readonly text: string
  readonly references: readonly ReadingReference[]
  readonly requestId?: string
}

const emptyDraft: Draft = { text: '', references: [] }
const active = (message: Message) => message.role === 'assistant' && ['queued', 'running'].includes(message.status)
const isLocalDraft = (id: string) => id.startsWith('draft:')
const retryDelays = [500, 1500] as const

export function useChat(bookId: string, notify: (message: string) => void) {
  const api = chatApi(bookId)
  const resumeKey = 'gnosys-chat-session:' + bookId
  const sessions = shallowRef<Session[]>([])
  const current = shallowRef<Session>()
  const key = ref<string>()
  const messages = shallowRef<Message[]>([])
  const drafts = shallowRef(new Map<string, Draft>())
  const loading = ref(false)
  const loadedList = ref(false)
  const sending = ref(false)
  const status = ref('')
  const needsSync = ref(false)
  const answering = computed(() => messages.value.find(active))
  const draft = computed(() => key.value === undefined ? emptyDraft : drafts.value.get(key.value) ?? emptyDraft)
  const thread = computed(() => key.value !== undefined)
  let sessionRead: AbortController | undefined
  let loadingSession: Promise<void> | undefined
  let listRead: AbortController | undefined
  let closeStream: (() => void) | undefined
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let newDraftKey: string | undefined
  let nextDraftId = 0
  let disposed = false

  function report(cause: unknown) {
    if (!disposed) notify(cause instanceof Error ? cause.message : '对话操作失败')
  }

  function remember(id?: string) {
    try {
      if (id) sessionStorage.setItem(resumeKey, id)
      else sessionStorage.removeItem(resumeKey)
    } catch { /* Storage may be disabled. */ }
  }

  function setDraft(id: string, value?: Draft) {
    const next = new Map(drafts.value)
    if (value) next.set(id, value)
    else next.delete(id)
    drafts.value = next
  }

  function setText(text: string) {
    if (key.value !== undefined) setDraft(key.value, { text, references: draft.value.references })
  }

  function removeReference(index: number) {
    if (key.value === undefined) return
    setDraft(key.value, { text: draft.value.text, references: draft.value.references.filter((_, i) => i !== index) })
  }

  function addReferences(references: readonly ReadingReference[]) {
    if (key.value === undefined) newThread()
    if (key.value === undefined) return
    const next = [...draft.value.references]
    for (const item of references) {
      const value = JSON.stringify(referencePayload(item))
      if (!next.some(previous => JSON.stringify(referencePayload(previous)) === value)) next.push({ ...item })
    }
    setDraft(key.value, { text: draft.value.text, references: next.slice(0, 20) })
  }

  async function list() {
    listRead?.abort()
    const controller = new AbortController()
    listRead = controller
    try {
      const result = await api.list(controller.signal)
      if (controller.signal.aborted) return
      sessions.value = result
      loadedList.value = true
    } catch (cause) {
      if (!controller.signal.aborted) report(cause)
    }
  }

  function disconnect() {
    clearTimeout(retryTimer)
    closeStream?.()
    closeStream = undefined
    sessionRead?.abort()
    status.value = ''
    needsSync.value = false
  }

  function stream(sessionId: string, reply: Message, controller: AbortController) {
    closeStream = subscribeEvents(api.eventPath(sessionId, reply.id), reply.cursor, {
      update(payload, cursor) {
        if (controller.signal.aborted || key.value !== sessionId) return
        if (!isRecord(payload) || typeof payload.kind !== 'string' || !isRecord(payload.data)) {
          throw new Error('无法识别对话事件')
        }
        const { kind, data } = payload
        if (kind === 'status') status.value = [data.message, data.tool].filter(value => typeof value === 'string' && value).join(' · ')
        if (kind === 'completed') status.value = ''
        messages.value = messages.value.map(message => {
          if (message.id !== reply.id) return message
          if (kind === 'delta' && typeof data.text === 'string') return { ...message, cursor, content: message.content + data.text }
          if (kind === 'reasoning' && typeof data.text === 'string') return { ...message, cursor, reasoning: message.reasoning + data.text }
          if (kind === 'tool') {
            const provisional = toolTrace(data, 'event-' + cursor)
            const prior = message.tools.find(tool => tool.id === provisional.id)
            const merged = toolTrace(data, provisional.id, prior)
            const tools = prior ? message.tools.map(tool => tool.id === merged.id ? merged : tool) : [...message.tools, merged]
            return { ...message, cursor, tools }
          }
          return message
        })
      },
      end() {
        if (!controller.signal.aborted && key.value === sessionId) {
          void load(sessionId)
          void list()
        }
      },
      fail(message, retrying) {
        if (!controller.signal.aborted && key.value === sessionId) {
          status.value = retrying ? '连接中断，正在重接；回答会继续保存在本机' : message
          needsSync.value = !retrying
        }
      },
    })
  }

  async function loadSnapshot(id: string, attempt: number) {
    disconnect()
    const controller = new AbortController()
    sessionRead = controller
    loading.value = true
    try {
      const result = await api.get(id, controller.signal)
      if (controller.signal.aborted || key.value !== id) return
      current.value = result.session
      messages.value = result.messages
      const reply = result.messages.find(active)
      if (reply) stream(id, reply, controller)
    } catch (cause) {
      if (controller.signal.aborted || key.value !== id) return
      needsSync.value = true
      const delay = retryDelays[attempt]
      if (delay !== undefined && (!(cause instanceof HttpError) || cause.status >= 500)) {
        status.value = '对话同步失败，正在重试…'
        retryTimer = setTimeout(() => { void load(id, attempt + 1) }, delay)
      } else {
        status.value = '无法同步对话，请重试。'
        report(cause)
      }
    } finally {
      if (sessionRead === controller) loading.value = false
    }
  }

  function load(id: string, attempt = 0) {
    const operation = loadSnapshot(id, attempt)
    loadingSession = operation
    void operation.finally(() => {
      if (loadingSession === operation) loadingSession = undefined
    })
    return operation
  }

  function reload() {
    const id = key.value
    if (id && !isLocalDraft(id) && needsSync.value) void load(id)
  }

  async function openSession(id: string) {
    key.value = id
    current.value = sessions.value.find(item => item.id === id)
    messages.value = []
    remember(id)
    await load(id)
  }

  function newThread() {
    disconnect()
    remember()
    newDraftKey ??= 'draft:' + ++nextDraftId
    key.value = newDraftKey
    current.value = undefined
    messages.value = []
    loading.value = false
  }

  function showList() {
    disconnect()
    remember()
    key.value = undefined
    current.value = undefined
    messages.value = []
    loading.value = false
    void list()
  }

  async function init(restore: boolean) {
    await list()
    if (!restore || disposed || key.value !== undefined) return
    try {
      const saved = sessionStorage.getItem(resumeKey)
      if (saved && sessions.value.some(item => item.id === saved)) await openSession(saved)
    } catch { /* Storage may be disabled. */ }
  }

  async function send(): Promise<boolean> {
    const from = key.value
    const currentDraft = draft.value
    if (loading.value) await loadingSession
    if (from === undefined || key.value !== from || draft.value !== currentDraft || sending.value || answering.value || loading.value || needsSync.value ||
        (!currentDraft.text.trim() && !currentDraft.references.length)) return false
    sending.value = true
    let id = from
    const submission = { ...currentDraft, requestId: currentDraft.requestId || crypto.randomUUID() }
    setDraft(from, submission)
    try {
      if (isLocalDraft(id)) {
        // A new input opened while this request is pending belongs to a different draft.
        if (newDraftKey === from) newDraftKey = undefined
        const session = await api.create()
        id = session.id
        setDraft(id, drafts.value.get(from) ?? submission)
        setDraft(from)
        if (key.value === from) {
          key.value = id
          current.value = session
          remember(id)
        }
      }
      await api.send(id, submission.text, submission.references, submission.requestId)
      if (disposed) return false
      if (drafts.value.get(id) === submission) setDraft(id)
      if (key.value === id) await load(id)
      void list()
      return true
    } catch (cause) {
      if (id === from && isLocalDraft(from)) newDraftKey ??= from
      report(cause)
      return false
    } finally {
      sending.value = false
    }
  }

  async function rename(id: string, input: string) {
    const title = input.replace(/\s+/g, ' ').trim()
    if (!title) { notify('对话名称不能为空'); return }
    try {
      await api.rename(id, title)
      if (current.value?.id === id) current.value = { ...current.value, title }
      await list()
      notify('已重命名')
    } catch (cause) { report(cause) }
  }

  async function remove(id: string) {
    if (!confirm('删除此对话及其历史？')) return
    try {
      await api.remove(id)
      setDraft(id)
      if (key.value === id) showList()
      else await list()
      notify('对话已删除')
    } catch (cause) { report(cause) }
  }

  async function stop() {
    const id = current.value?.id
    const reply = answering.value
    if (!id || !reply) return
    try { await api.stop(id, reply.id) } catch (cause) { report(cause) }
  }

  async function retry(messageId: string) {
    const id = current.value?.id
    if (!id) return
    try {
      await api.retry(id, messageId)
      if (key.value === id) await load(id)
    } catch (cause) { report(cause) }
  }

  function exportThread() {
    if (current.value) location.assign(api.exportPath(current.value.id))
  }

  onScopeDispose(() => {
    disposed = true
    disconnect()
    listRead?.abort()
  })

  return {
    current: readonly(current), sessions: readonly(sessions), messages: readonly(messages),
    loading: readonly(loading), loadedList: readonly(loadedList), sending: readonly(sending), status: readonly(status), needsSync: readonly(needsSync),
    thread, draft, answering, key: readonly(key), init, showList, openSession, newThread, list, send, setText,
    addReferences, removeReference, rename, remove, retry, stop, exportThread, reload,
  }
}

export type ChatController = ReturnType<typeof useChat>
