// 职责：隔离每个会话的草稿，管理切换、发送、回复事件流和状态恢复。
import { computed, onScopeDispose, readonly, ref, shallowRef } from 'vue'  // 注：引入此文件依赖的模块 vue
import { referencePayload, type ReadingReference } from '../../entities/source'  // 注：引入此文件依赖的模块 ../../entities/source
import { subscribeEvents } from '../../shared/api/events'  // 注：引入此文件依赖的模块 ../../shared/api/events
import { HttpError, isRecord } from '../../shared/api/http'  // 注：引入此文件依赖的模块 ../../shared/api/http
import { chatApi, toolTrace, type Message, type Session } from './chatApi'  // 注：引入此文件依赖的模块 ./chatApi

interface Draft {  // 注：定义 Draft 的类型约束
  readonly text: string  // 注：提供字段「文本」
  readonly references: readonly ReadingReference[]  // 注：提供字段「引用列表」
  readonly requestId?: string  // 注：声明可缺省字段「请求标识」
}  // 注：结束当前语法块、列表或调用

const emptyDraft: Draft = { text: '', references: [] }  // 注：初始化「空草稿」
const active = (message: Message) => message.role === 'assistant' && ['queued', 'running'].includes(message.status)  // 注：初始化「当前活动项」
const isLocalDraft = (id: string) => id.startsWith('draft:')  // 注：初始化「isLocalDraft」
const retryDelays = [500, 1500] as const  // 注：初始化「retryDelays」

export function useChat(bookId: string, notify: (message: string) => void) {  // 注：为当前书创建会话、草稿和事件流控制器
  const api = chatApi(bookId)  // 注：初始化「功能接口」
  const resumeKey = 'gnosys-chat-session:' + bookId  // 注：初始化「resumeKey」
  const sessions = shallowRef<Session[]>([])  // 注：以浅响应式引用保存状态，替换整体时通知视图
  const current = shallowRef<Session>()  // 注：以浅响应式引用保存状态，替换整体时通知视图
  const key = ref<string>()  // 注：初始化「键」
  const messages = shallowRef<Message[]>([])  // 注：以浅响应式引用保存状态，替换整体时通知视图
  const drafts = shallowRef(new Map<string, Draft>())  // 注：按本地草稿键或会话 ID 隔离输入文本与引用
  const loading = ref(false)  // 注：初始化「加载状态」
  const loadedList = ref(false)  // 注：初始化「loadedList」
  const sending = ref(false)  // 注：初始化「sending」
  const status = ref('')  // 注：初始化「状态」
  const needsSync = ref(false)  // 注：初始化「needsSync」
  const answering = computed(() => messages.value.find(active))  // 注：从消息记录里找出正在处理的助手消息
  const draft = computed(() => key.value === undefined ? emptyDraft : drafts.value.get(key.value) ?? emptyDraft)  // 注：根据当前键取对应草稿，没有内容时返回空草稿
  const thread = computed(() => key.value !== undefined)  // 注：初始化「会话」
  let sessionRead: AbortController | undefined  // 注：预留「sessionRead」供后续流程更新
  let loadingSession: Promise<void> | undefined  // 注：预留「加载状态会话」供后续流程更新
  let listRead: AbortController | undefined  // 注：预留「listRead」供后续流程更新
  let closeStream: (() => void) | undefined  // 注：初始化「关闭事件流」
  let retryTimer: ReturnType<typeof setTimeout> | undefined  // 注：预留「重试定时器」供后续流程更新
  let newDraftKey: string | undefined  // 注：预留「newDraftKey」供后续流程更新
  let nextDraftId = 0  // 注：初始化「下一项草稿标识」
  let disposed = false  // 注：初始化「已卸载」

  function report(cause: unknown) {  // 注：声明负责report的函数
    if (!disposed) notify(cause instanceof Error ? cause.message : '对话操作失败')  // 注：依据此条件决定是否执行相关操作
  }  // 注：结束当前语法块、列表或调用

  function remember(id?: string) {  // 注：声明负责记住的函数
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      if (id) sessionStorage.setItem(resumeKey, id)  // 注：访问当前浏览器会话内保存的恢复信息
      else sessionStorage.removeItem(resumeKey)  // 注：访问当前浏览器会话内保存的恢复信息
    } catch { /* Storage may be disabled. */ }  // 注：处理前一步抛出的异常
  }  // 注：结束当前语法块、列表或调用

  function setDraft(id: string, value?: Draft) {  // 注：整体替换草稿映射，触发浅响应式更新
    const next = new Map(drafts.value)  // 注：初始化「下一项」
    if (value) next.set(id, value)  // 注：依据此条件决定是否执行相关操作
    else next.delete(id)  // 注：进入前述条件未满足时的分支
    drafts.value = next  // 注：更新「drafts」
  }  // 注：结束当前语法块、列表或调用

  function setText(text: string) {  // 注：声明负责setText的函数
    if (key.value !== undefined) setDraft(key.value, { text, references: draft.value.references })  // 注：依据此条件决定是否执行相关操作
  }  // 注：结束当前语法块、列表或调用

  function removeReference(index: number) {  // 注：声明负责移除引用的函数
    if (key.value === undefined) return  // 注：条件满足时提前返回，跳过后续操作
    setDraft(key.value, { text: draft.value.text, references: draft.value.references.filter((_, i) => i !== index) })  // 注：调用 setDraft 处理当前步骤
  }  // 注：结束当前语法块、列表或调用

  function addReferences(references: readonly ReadingReference[]) {  // 注：声明负责addReferences的函数
    if (key.value === undefined) newThread()  // 注：依据此条件决定是否执行相关操作
    if (key.value === undefined) return  // 注：条件满足时提前返回，跳过后续操作
    const next = [...draft.value.references]  // 注：初始化「下一项」
    for (const item of references) {  // 注：依次处理集合中的条目
      const value = JSON.stringify(referencePayload(item))  // 注：初始化「值」
      if (!next.some(previous => JSON.stringify(referencePayload(previous)) === value)) next.push({ ...item })  // 注：依据此条件决定是否执行相关操作
    }  // 注：结束当前语法块、列表或调用
    setDraft(key.value, { text: draft.value.text, references: next.slice(0, 20) })  // 注：调用 setDraft 处理当前步骤
  }  // 注：结束当前语法块、列表或调用

  async function list() {  // 注：声明负责列表的异步函数
    listRead?.abort()  // 注：调用 listRead?.abort 处理当前步骤
    const controller = new AbortController()  // 注：创建本次请求独立的取消信号
    listRead = controller  // 注：更新「listRead」
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      const result = await api.list(controller.signal)  // 注：等待「结果」的异步结果
      if (controller.signal.aborted) return  // 注：检查请求是否仍有效，过滤已取消操作
      sessions.value = result  // 注：更新「sessions」
      loadedList.value = true  // 注：更新「loadedList」
    } catch (cause) {  // 注：处理前一步抛出的异常
      if (!controller.signal.aborted) report(cause)  // 注：检查请求是否仍有效，过滤已取消操作
    }  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用

  function disconnect() {  // 注：声明负责disconnect的函数
    clearTimeout(retryTimer)  // 注：取消尚未触发的定时任务
    closeStream?.()  // 注：调用 closeStream?. 处理当前步骤
    closeStream = undefined  // 注：更新「关闭事件流」
    sessionRead?.abort()  // 注：调用 sessionRead?.abort 处理当前步骤
    status.value = ''  // 注：更新「状态」
    needsSync.value = false  // 注：更新「needsSync」
  }  // 注：结束当前语法块、列表或调用

  function stream(sessionId: string, reply: Message, controller: AbortController) {  // 注：从回复快照的游标继续订阅该消息的事件
    closeStream = subscribeEvents(api.eventPath(sessionId, reply.id), reply.cursor, {  // 注：更新「关闭事件流」
      update(payload, cursor) {  // 注：实现更新操作的处理过程
        if (controller.signal.aborted || key.value !== sessionId) return  // 注：检查请求是否仍有效，过滤已取消操作
        if (!isRecord(payload) || typeof payload.kind !== 'string' || !isRecord(payload.data)) {  // 注：依据此条件决定是否执行相关操作
          throw new Error('无法识别对话事件')  // 注：以明确的异常终止当前操作
        }  // 注：结束当前语法块、列表或调用
        const { kind, data } = payload  // 注：从现有数据或控制器取出本处需要的字段
        if (kind === 'status') status.value = [data.message, data.tool].filter(value => typeof value === 'string' && value).join(' · ')  // 注：依据此条件决定是否执行相关操作
        if (kind === 'completed') status.value = ''  // 注：依据此条件决定是否执行相关操作
        messages.value = messages.value.map(message => {  // 注：更新「messages」
          if (message.id !== reply.id) return message  // 注：条件满足时提前返回，跳过后续操作
          if (kind === 'delta' && typeof data.text === 'string') return { ...message, cursor, content: message.content + data.text }  // 注：条件满足时提前返回，跳过后续操作
          if (kind === 'reasoning' && typeof data.text === 'string') return { ...message, cursor, reasoning: message.reasoning + data.text }  // 注：条件满足时提前返回，跳过后续操作
          if (kind === 'tool') {  // 注：依据此条件决定是否执行相关操作
            const provisional = toolTrace(data, 'event-' + cursor)  // 注：初始化「provisional」
            const prior = message.tools.find(tool => tool.id === provisional.id)  // 注：初始化「prior」
            const merged = toolTrace(data, provisional.id, prior)  // 注：初始化「merged」
            const tools = prior ? message.tools.map(tool => tool.id === merged.id ? merged : tool) : [...message.tools, merged]  // 注：初始化「tools」
            return { ...message, cursor, tools }  // 注：返回当前计算的结果
          }  // 注：结束当前语法块、列表或调用
          return message  // 注：返回当前计算的结果
        })  // 注：结束当前语法块、列表或调用
      },  // 注：结束当前语法块、列表或调用
      end() {  // 注：实现结束操作的处理过程
        if (!controller.signal.aborted && key.value === sessionId) {  // 注：检查请求是否仍有效，过滤已取消操作
          void load(sessionId)  // 注：调用 load 处理当前步骤
          void list()  // 注：调用 list 处理当前步骤
        }  // 注：结束当前语法块、列表或调用
      },  // 注：结束当前语法块、列表或调用
      fail(message, retrying) {  // 注：实现fail操作的处理过程
        if (!controller.signal.aborted && key.value === sessionId) {  // 注：检查请求是否仍有效，过滤已取消操作
          status.value = retrying ? '连接中断，正在重接；回答会继续保存在本机' : message  // 注：更新「状态」
          needsSync.value = !retrying  // 注：更新「needsSync」
        }  // 注：结束当前语法块、列表或调用
      },  // 注：结束当前语法块、列表或调用
    })  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用

  async function loadSnapshot(id: string, attempt: number) {  // 注：从 Server 重读会话快照并接续仍活跃的回复
    disconnect()  // 注：调用 disconnect 处理当前步骤
    const controller = new AbortController()  // 注：创建本次请求独立的取消信号
    sessionRead = controller  // 注：更新「sessionRead」
    loading.value = true  // 注：更新「加载状态」
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      const result = await api.get(id, controller.signal)  // 注：等待「结果」的异步结果
      if (controller.signal.aborted || key.value !== id) return  // 注：检查请求是否仍有效，过滤已取消操作
      current.value = result.session  // 注：更新「当前项」
      messages.value = result.messages  // 注：更新「messages」
      const reply = result.messages.find(active)  // 注：初始化「reply」
      if (reply) stream(id, reply, controller)  // 注：依据此条件决定是否执行相关操作
    } catch (cause) {  // 注：处理前一步抛出的异常
      if (controller.signal.aborted || key.value !== id) return  // 注：检查请求是否仍有效，过滤已取消操作
      needsSync.value = true  // 注：更新「needsSync」
      const delay = retryDelays[attempt]  // 注：初始化「延迟」
      if (delay !== undefined && (!(cause instanceof HttpError) || cause.status >= 500)) {  // 注：依据此条件决定是否执行相关操作
        status.value = '对话同步失败，正在重试…'  // 注：更新「状态」
        retryTimer = setTimeout(() => { void load(id, attempt + 1) }, delay)  // 注：延后执行回调，使连续事件可合并或重试有间隔
      } else {  // 注：进入上述条件不满足时的分支
        status.value = '无法同步对话，请重试。'  // 注：更新「状态」
        report(cause)  // 注：调用 report 处理当前步骤
      }  // 注：结束当前语法块、列表或调用
    } finally {  // 注：在成功和失败后都执行清理
      if (sessionRead === controller) loading.value = false  // 注：依据此条件决定是否执行相关操作
    }  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用

  function load(id: string, attempt = 0) {  // 注：声明负责load的函数
    const operation = loadSnapshot(id, attempt)  // 注：初始化「进行中的异步操作」
    loadingSession = operation  // 注：更新「加载状态会话」
    void operation.finally(() => {  // 注：调用 operation.finally 处理当前步骤
      if (loadingSession === operation) loadingSession = undefined  // 注：依据此条件决定是否执行相关操作
    })  // 注：结束当前语法块、列表或调用
    return operation  // 注：返回当前计算的结果
  }  // 注：结束当前语法块、列表或调用

  function reload() {  // 注：声明负责reload的函数
    const id = key.value  // 注：初始化「标识」
    if (id && !isLocalDraft(id) && needsSync.value) void load(id)  // 注：依据此条件决定是否执行相关操作
  }  // 注：结束当前语法块、列表或调用

  async function openSession(id: string) {  // 注：切到指定会话并从 Server 同步消息
    key.value = id  // 注：更新「键」
    current.value = sessions.value.find(item => item.id === id)  // 注：更新「当前项」
    messages.value = []  // 注：更新「messages」
    remember(id)  // 注：调用 remember 处理当前步骤
    await load(id)  // 注：等待 load 处理当前步骤
  }  // 注：结束当前语法块、列表或调用

  function newThread() {  // 注：打开本地新草稿，首条消息发送时才建立服务端会话
    disconnect()  // 注：调用 disconnect 处理当前步骤
    remember()  // 注：调用 remember 处理当前步骤
    newDraftKey ??= 'draft:' + ++nextDraftId  // 注：更新「newDraftKey」
    key.value = newDraftKey  // 注：更新「键」
    current.value = undefined  // 注：更新「当前项」
    messages.value = []  // 注：更新「messages」
    loading.value = false  // 注：更新「加载状态」
  }  // 注：结束当前语法块、列表或调用

  function showList() {  // 注：退出当前对话回到会话列表并清理活动读流
    disconnect()  // 注：调用 disconnect 处理当前步骤
    remember()  // 注：调用 remember 处理当前步骤
    key.value = undefined  // 注：更新「键」
    current.value = undefined  // 注：更新「当前项」
    messages.value = []  // 注：更新「messages」
    loading.value = false  // 注：更新「加载状态」
    void list()  // 注：调用 list 处理当前步骤
  }  // 注：结束当前语法块、列表或调用

  async function init(restore: boolean) {  // 注：声明负责init的异步函数
    await list()  // 注：等待 list 处理当前步骤
    if (!restore || disposed || key.value !== undefined) return  // 注：条件满足时提前返回，跳过后续操作
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      const saved = sessionStorage.getItem(resumeKey)  // 注：访问当前浏览器会话内保存的恢复信息
      if (saved && sessions.value.some(item => item.id === saved)) await openSession(saved)  // 注：依据此条件决定是否执行相关操作
    } catch { /* Storage may be disabled. */ }  // 注：处理前一步抛出的异常
  }  // 注：结束当前语法块、列表或调用

  async function send(): Promise<boolean> {  // 注：提交当前文本和引用，按需创建服务端会话
    const from = key.value  // 注：初始化「来源」
    const currentDraft = draft.value  // 注：初始化「当前项草稿」
    if (loading.value) await loadingSession  // 注：依据此条件决定是否执行相关操作
    if (from === undefined || key.value !== from || draft.value !== currentDraft || sending.value || answering.value || loading.value || needsSync.value ||  // 注：依据此条件决定是否执行相关操作
        (!currentDraft.text.trim() && !currentDraft.references.length)) return false  // 注：续写多行表达式或类型定义
    sending.value = true  // 注：更新「sending」
    let id = from  // 注：初始化「标识」
    const submission = { ...currentDraft, requestId: currentDraft.requestId || crypto.randomUUID() }  // 注：保留发送快照和请求标识，后续重试可复用
    setDraft(from, submission)  // 注：调用 setDraft 处理当前步骤
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      if (isLocalDraft(id)) {  // 注：依据此条件决定是否执行相关操作
        // A new input opened while this request is pending belongs to a different draft.
        if (newDraftKey === from) newDraftKey = undefined  // 注：依据此条件决定是否执行相关操作
        const session = await api.create()  // 注：等待「会话」的异步结果
        id = session.id  // 注：更新「标识」
        setDraft(id, drafts.value.get(from) ?? submission)  // 注：调用 setDraft 处理当前步骤
        setDraft(from)  // 注：调用 setDraft 处理当前步骤
        if (key.value === from) {  // 注：依据此条件决定是否执行相关操作
          key.value = id  // 注：更新「键」
          current.value = session  // 注：更新「当前项」
          remember(id)  // 注：调用 remember 处理当前步骤
        }  // 注：结束当前语法块、列表或调用
      }  // 注：结束当前语法块、列表或调用
      await api.send(id, submission.text, submission.references, submission.requestId)  // 注：等待 api.send 处理当前步骤
      if (disposed) return false  // 注：条件满足时提前返回，跳过后续操作
      if (drafts.value.get(id) === submission) setDraft(id)  // 注：依据此条件决定是否执行相关操作
      if (key.value === id) await load(id)  // 注：依据此条件决定是否执行相关操作
      void list()  // 注：调用 list 处理当前步骤
      return true  // 注：返回成功标志
    } catch (cause) {  // 注：处理前一步抛出的异常
      if (id === from && isLocalDraft(from)) newDraftKey ??= from  // 注：依据此条件决定是否执行相关操作
      report(cause)  // 注：调用 report 处理当前步骤
      return false  // 注：返回失败或未执行标志
    } finally {  // 注：在成功和失败后都执行清理
      sending.value = false  // 注：更新「sending」
    }  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用

  async function rename(id: string, input: string) {  // 注：声明负责重命名的异步函数
    const title = input.replace(/\s+/g, ' ').trim()  // 注：初始化「标题」
    if (!title) { notify('对话名称不能为空'); return }  // 注：依据此条件决定是否执行相关操作
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      await api.rename(id, title)  // 注：等待 api.rename 处理当前步骤
      if (current.value?.id === id) current.value = { ...current.value, title }  // 注：依据此条件决定是否执行相关操作
      await list()  // 注：等待 list 处理当前步骤
      notify('已重命名')  // 注：调用 notify 处理当前步骤
    } catch (cause) { report(cause) }  // 注：处理前一步抛出的异常
  }  // 注：结束当前语法块、列表或调用

  async function remove(id: string) {  // 注：声明负责移除的异步函数
    if (!confirm('删除此对话及其历史？')) return  // 注：条件满足时提前返回，跳过后续操作
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      await api.remove(id)  // 注：等待 api.remove 处理当前步骤
      setDraft(id)  // 注：调用 setDraft 处理当前步骤
      if (key.value === id) showList()  // 注：依据此条件决定是否执行相关操作
      else await list()  // 注：进入前述条件未满足时的分支
      notify('对话已删除')  // 注：调用 notify 处理当前步骤
    } catch (cause) { report(cause) }  // 注：处理前一步抛出的异常
  }  // 注：结束当前语法块、列表或调用

  async function stop() {  // 注：声明负责停止的异步函数
    const id = current.value?.id  // 注：初始化「标识」
    const reply = answering.value  // 注：初始化「reply」
    if (!id || !reply) return  // 注：条件满足时提前返回，跳过后续操作
    try { await api.stop(id, reply.id) } catch (cause) { report(cause) }  // 注：将「try」传入当前表达式
  }  // 注：结束当前语法块、列表或调用

  async function retry(messageId: string) {  // 注：声明负责重试的异步函数
    const id = current.value?.id  // 注：初始化「标识」
    if (!id) return  // 注：条件满足时提前返回，跳过后续操作
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      await api.retry(id, messageId)  // 注：等待 api.retry 处理当前步骤
      if (key.value === id) await load(id)  // 注：依据此条件决定是否执行相关操作
    } catch (cause) { report(cause) }  // 注：处理前一步抛出的异常
  }  // 注：结束当前语法块、列表或调用

  function exportThread() {  // 注：声明负责导出会话的函数
    if (current.value) location.assign(api.exportPath(current.value.id))  // 注：依据此条件决定是否执行相关操作
  }  // 注：结束当前语法块、列表或调用

  onScopeDispose(() => {  // 注：登记组件作用域销毁时的资源清理
    disposed = true  // 注：更新「已卸载」
    disconnect()  // 注：调用 disconnect 处理当前步骤
    listRead?.abort()  // 注：调用 listRead?.abort 处理当前步骤
  })  // 注：结束当前语法块、列表或调用

  return {  // 注：返回对外结果对象
    current: readonly(current), sessions: readonly(sessions), messages: readonly(messages),  // 注：通过只读引用把状态交给调用组件
    loading: readonly(loading), loadedList: readonly(loadedList), sending: readonly(sending), status: readonly(status), needsSync: readonly(needsSync),  // 注：通过只读引用把状态交给调用组件
    thread, draft, answering, key: readonly(key), init, showList, openSession, newThread, list, send, setText,  // 注：通过只读引用把状态交给调用组件
    addReferences, removeReference, rename, remove, retry, stop, exportThread, reload,  // 注：将「addReferences」传入当前表达式
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

export type ChatController = ReturnType<typeof useChat>  // 注：定义 ChatController 的类型约束
