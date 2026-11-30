// 职责：管理任务列表、有限并发的事件流、状态收敛与发布通知。
import { onScopeDispose, readonly, ref, shallowRef } from 'vue'  // 注：引入此文件依赖的模块 vue
import type { NoteLocator } from '../../entities/notes'  // 注：类型检查时引入 ../../entities/notes
import { subscribeEvents } from '../../shared/api/events'  // 注：引入此文件依赖的模块 ../../shared/api/events
import { isRecord } from '../../shared/api/http'  // 注：引入此文件依赖的模块 ../../shared/api/http
import { runsApi, type PendingRecord, type Run, type RunRequest } from './runsApi'  // 注：引入此文件依赖的模块 ./runsApi

// Keep connections available for Chat, reading and writes on the same HTTP origin.
const maxStreams = 2  // 注：限制任务事件流连接数，为同源的对话、读取和写入请求留余量
const streaming = (status: string) => status === 'queued' || status === 'running'  // 注：初始化「streaming」

export function useRuns(bookId: string, notify: (message: string) => void, published: (targets: readonly NoteLocator[]) => void) {  // 注：为当前书建立 Agent 运行和待核稿状态
  const api = runsApi(bookId)  // 注：初始化「功能接口」
  const runs = shallowRef<Run[]>([])  // 注：以浅响应式引用保存状态，替换整体时通知视图
  const pending = shallowRef<PendingRecord[]>([])  // 注：以浅响应式引用保存状态，替换整体时通知视图
  const statuses = ref<Record<string, string>>({})  // 注：初始化「statuses」
  const watching = new Map<string, () => void>()  // 注：按任务 ID 保存活动连接的关闭回调
  const timers = new Map<string, ReturnType<typeof setTimeout>>()  // 注：初始化「timers」
  const reconciling = new Set<string>()  // 注：初始化「reconciling」
  const delivered = new Set<string>()  // 注：记录已经发给工作区的发布通知，防止重复刷新
  const lifetime = new AbortController()  // 注：初始化「lifetime」
  let listing: AbortController | undefined  // 注：预留「listing」供后续流程更新
  let waitingPoll: ReturnType<typeof setTimeout> | undefined  // 注：预留「waitingPoll」供后续流程更新

  function report(cause: unknown) {  // 注：声明负责report的函数
    if (!lifetime.signal.aborted) notify(cause instanceof Error ? cause.message : '任务操作失败')  // 注：依据此条件决定是否执行相关操作
  }  // 注：结束当前语法块、列表或调用

  function deliver(item: Run) {  // 注：声明负责deliver的函数
    if (!item.published.length || delivered.has(item.id)) return  // 注：条件满足时提前返回，跳过后续操作
    delivered.add(item.id)  // 注：调用 delivered.add 处理当前步骤
    published(item.published)  // 注：调用 published 处理当前步骤
  }  // 注：结束当前语法块、列表或调用

  async function refresh() {  // 注：声明负责刷新的异步函数
    if (lifetime.signal.aborted) return  // 注：条件满足时提前返回，跳过后续操作
    listing?.abort()  // 注：调用 listing?.abort 处理当前步骤
    const controller = new AbortController()  // 注：创建本次请求独立的取消信号
    listing = controller  // 注：更新「listing」
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      const data = await api.list(controller.signal)  // 注：等待「数据」的异步结果
      if (controller.signal.aborted) return  // 注：检查请求是否仍有效，过滤已取消操作
      const previous = new Map(runs.value.map(item => [item.id, item.status]))  // 注：初始化「上一项」
      runs.value = data.runs  // 注：更新「任务列表」
      pending.value = data.pending  // 注：更新「待处理项」
      for (const item of data.runs) {  // 注：依次处理集合中的条目
        if (streaming(item.status)) watch(item.id)  // 注：依据此条件决定是否执行相关操作
        else if (item.status === 'canceling') void reconcile(item.id)  // 注：进入前述条件未满足时的分支
        else if (streaming(previous.get(item.id) ?? '')) deliver(item)  // 注：进入前述条件未满足时的分支
      }  // 注：结束当前语法块、列表或调用
      clearTimeout(waitingPoll)  // 注：取消尚未触发的定时任务
      if (data.runs.some(item => streaming(item.status) && !watching.has(item.id))) {  // 注：依据此条件决定是否执行相关操作
        waitingPoll = setTimeout(() => { void refresh() }, 1500)  // 注：延后执行回调，使连续事件可合并或重试有间隔
      }  // 注：结束当前语法块、列表或调用
    } catch (cause) {  // 注：处理前一步抛出的异常
      if (!controller.signal.aborted) report(cause)  // 注：检查请求是否仍有效，过滤已取消操作
    }  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用

  async function reconcile(id: string, attempt = 0) {  // 注：重新查询任务最终状态并对任务发布结果作同步
    if (lifetime.signal.aborted || reconciling.has(id) || timers.has(id)) return  // 注：条件满足时提前返回，跳过后续操作
    reconciling.add(id)  // 注：调用 reconciling.add 处理当前步骤
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      const item = await api.get(id, lifetime.signal)  // 注：等待「条目」的异步结果
      if (lifetime.signal.aborted) return  // 注：条件满足时提前返回，跳过后续操作
      if (streaming(item.status)) {  // 注：依据此条件决定是否执行相关操作
        if (attempt === 0) watch(id)  // 注：依据此条件决定是否执行相关操作
        return  // 注：返回调用处并提前结束处理
      }  // 注：结束当前语法块、列表或调用
      if (item.status === 'canceling' && attempt < 12) {  // 注：依据此条件决定是否执行相关操作
        timers.set(id, setTimeout(() => {  // 注：延后执行回调，使连续事件可合并或重试有间隔
          timers.delete(id)  // 注：调用 timers.delete 处理当前步骤
          void reconcile(id, attempt + 1)  // 注：调用 reconcile 处理当前步骤
        }, 800))  // 注：续写多行表达式或类型定义
        return  // 注：返回调用处并提前结束处理
      }  // 注：结束当前语法块、列表或调用
      deliver(item)  // 注：调用 deliver 处理当前步骤
      delete statuses.value[id]  // 注：将「删除」传入当前表达式
      if (item.status === 'canceling') {  // 注：依据此条件决定是否执行相关操作
        runs.value = runs.value.map(previous => previous.id === id ? item : previous)  // 注：更新「任务列表」
        statuses.value[id] = '正在取消，可刷新状态'  // 注：将「statuses」传入当前表达式
      } else void refresh()  // 注：进入前述条件未满足时的分支
    } catch (cause) {  // 注：处理前一步抛出的异常
      report(cause)  // 注：调用 report 处理当前步骤
    } finally {  // 注：在成功和失败后都执行清理
      reconciling.delete(id)  // 注：调用 reconciling.delete 处理当前步骤
    }  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用

  function watch(id: string) {  // 注：声明负责监听的函数
    if (lifetime.signal.aborted || watching.has(id) || watching.size >= maxStreams) return  // 注：条件满足时提前返回，跳过后续操作
    watching.set(id, subscribeEvents(api.eventPath(id), 0, {  // 注：调用 watching.set 处理当前步骤
      update(payload) {  // 注：实现更新操作的处理过程
        if (!isRecord(payload) || typeof payload.message !== 'string') throw new Error('无法识别任务事件')  // 注：条件满足时抛出异常，由上层显示或处理
        statuses.value[id] = payload.message  // 注：将「statuses」传入当前表达式
      },  // 注：结束当前语法块、列表或调用
      end() { watching.delete(id); void reconcile(id) },  // 注：实现结束操作的处理过程
      fail(message, retrying) {  // 注：实现fail操作的处理过程
        statuses.value[id] = message  // 注：将「statuses」传入当前表达式
        if (!retrying) watching.delete(id)  // 注：依据此条件决定是否执行相关操作
      },  // 注：结束当前语法块、列表或调用
    }))  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用

  async function start(input: RunRequest) {  // 注：声明负责开始的异步函数
    const result = await api.start(input)  // 注：等待「结果」的异步结果
    if (lifetime.signal.aborted) return  // 注：条件满足时提前返回，跳过后续操作
    if (!result.id) {  // 注：依据此条件决定是否执行相关操作
      notify('所选范围已有解释，无需补齐')  // 注：调用 notify 处理当前步骤
      return  // 注：返回调用处并提前结束处理
    }  // 注：结束当前语法块、列表或调用
    watch(result.id)  // 注：调用 watch 处理当前步骤
    void refresh()  // 注：调用 refresh 处理当前步骤
    return result  // 注：返回当前计算的结果
  }  // 注：结束当前语法块、列表或调用

  async function cancel(id: string) {  // 注：声明负责取消操作的异步函数
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      await api.cancel(id)  // 注：等待 api.cancel 处理当前步骤
      await refresh()  // 注：等待 refresh 处理当前步骤
    } catch (cause) { report(cause) }  // 注：处理前一步抛出的异常
  }  // 注：结束当前语法块、列表或调用

  async function retry(id: string) {  // 注：声明负责重试的异步函数
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      const result = await api.retry(id)  // 注：等待「结果」的异步结果
      if (result.id) watch(result.id)  // 注：依据此条件决定是否执行相关操作
      await refresh()  // 注：等待 refresh 处理当前步骤
    } catch (cause) { report(cause) }  // 注：处理前一步抛出的异常
  }  // 注：结束当前语法块、列表或调用

  async function adopt(record: PendingRecord) {  // 注：把选中的待核结果提交为采用，并刷新任务状态
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      await api.adopt(record)  // 注：等待 api.adopt 处理当前步骤
      if (lifetime.signal.aborted) return  // 注：条件满足时提前返回，跳过后续操作
      published([record.locator])  // 注：调用 published 处理当前步骤
      notify('已采纳')  // 注：调用 notify 处理当前步骤
      await refresh()  // 注：等待 refresh 处理当前步骤
    } catch (cause) { report(cause) }  // 注：处理前一步抛出的异常
  }  // 注：结束当前语法块、列表或调用

  onScopeDispose(() => {  // 注：登记组件作用域销毁时的资源清理
    lifetime.abort()  // 注：调用 lifetime.abort 处理当前步骤
    listing?.abort()  // 注：调用 listing?.abort 处理当前步骤
    clearTimeout(waitingPoll)  // 注：取消尚未触发的定时任务
    for (const close of watching.values()) close()  // 注：依次处理集合中的条目
    for (const timer of timers.values()) clearTimeout(timer)  // 注：取消尚未触发的定时任务
    watching.clear()  // 注：调用 watching.clear 处理当前步骤
    timers.clear()  // 注：调用 timers.clear 处理当前步骤
  })  // 注：结束当前语法块、列表或调用

  return { runs: readonly(runs), pending: readonly(pending), statuses: readonly(statuses), refresh, start, cancel, retry, adopt }  // 注：通过只读引用把状态交给调用组件
}  // 注：结束当前语法块、列表或调用

export type RunsController = ReturnType<typeof useRuns>  // 注：定义 RunsController 的类型约束
