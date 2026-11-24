import { onScopeDispose, readonly, ref, shallowRef } from 'vue'
import type { NoteLocator } from '../../entities/notes'
import { subscribeEvents } from '../../shared/api/events'
import { isRecord } from '../../shared/api/http'
import { runsApi, type PendingRecord, type Run, type RunRequest } from './runsApi'

// Keep connections available for Chat, reading and writes on the same HTTP origin.
const maxStreams = 2
const streaming = (status: string) => status === 'queued' || status === 'running'

export function useRuns(bookId: string, notify: (message: string) => void, published: (targets: readonly NoteLocator[]) => void) {
  const api = runsApi(bookId)
  const runs = shallowRef<Run[]>([])
  const pending = shallowRef<PendingRecord[]>([])
  const statuses = ref<Record<string, string>>({})
  const watching = new Map<string, () => void>()
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  const reconciling = new Set<string>()
  const delivered = new Set<string>()
  const lifetime = new AbortController()
  let listing: AbortController | undefined
  let waitingPoll: ReturnType<typeof setTimeout> | undefined

  function report(cause: unknown) {
    if (!lifetime.signal.aborted) notify(cause instanceof Error ? cause.message : '任务操作失败')
  }

  function deliver(item: Run) {
    if (!item.published.length || delivered.has(item.id)) return
    delivered.add(item.id)
    published(item.published)
  }

  async function refresh() {
    if (lifetime.signal.aborted) return
    listing?.abort()
    const controller = new AbortController()
    listing = controller
    try {
      const data = await api.list(controller.signal)
      if (controller.signal.aborted) return
      const previous = new Map(runs.value.map(item => [item.id, item.status]))
      runs.value = data.runs
      pending.value = data.pending
      for (const item of data.runs) {
        if (streaming(item.status)) watch(item.id)
        else if (item.status === 'canceling') void reconcile(item.id)
        else if (streaming(previous.get(item.id) ?? '')) deliver(item)
      }
      clearTimeout(waitingPoll)
      if (data.runs.some(item => streaming(item.status) && !watching.has(item.id))) {
        waitingPoll = setTimeout(() => { void refresh() }, 1500)
      }
    } catch (cause) {
      if (!controller.signal.aborted) report(cause)
    }
  }

  async function reconcile(id: string, attempt = 0) {
    if (lifetime.signal.aborted || reconciling.has(id) || timers.has(id)) return
    reconciling.add(id)
    try {
      const item = await api.get(id, lifetime.signal)
      if (lifetime.signal.aborted) return
      if (streaming(item.status)) {
        if (attempt === 0) watch(id)
        return
      }
      if (item.status === 'canceling' && attempt < 12) {
        timers.set(id, setTimeout(() => {
          timers.delete(id)
          void reconcile(id, attempt + 1)
        }, 800))
        return
      }
      deliver(item)
      delete statuses.value[id]
      if (item.status === 'canceling') {
        runs.value = runs.value.map(previous => previous.id === id ? item : previous)
        statuses.value[id] = '正在取消，可刷新状态'
      } else void refresh()
    } catch (cause) {
      report(cause)
    } finally {
      reconciling.delete(id)
    }
  }

  function watch(id: string) {
    if (lifetime.signal.aborted || watching.has(id) || watching.size >= maxStreams) return
    watching.set(id, subscribeEvents(api.eventPath(id), 0, {
      update(payload) {
        if (!isRecord(payload) || typeof payload.message !== 'string') throw new Error('无法识别任务事件')
        statuses.value[id] = payload.message
      },
      end() { watching.delete(id); void reconcile(id) },
      fail(message, retrying) {
        statuses.value[id] = message
        if (!retrying) watching.delete(id)
      },
    }))
  }

  async function start(input: RunRequest) {
    const result = await api.start(input)
    if (lifetime.signal.aborted) return
    if (!result.id) {
      notify('所选范围已有解释，无需补齐')
      return
    }
    watch(result.id)
    void refresh()
    return result
  }

  async function cancel(id: string) {
    try {
      await api.cancel(id)
      await refresh()
    } catch (cause) { report(cause) }
  }

  async function retry(id: string) {
    try {
      const result = await api.retry(id)
      if (result.id) watch(result.id)
      await refresh()
    } catch (cause) { report(cause) }
  }

  async function adopt(record: PendingRecord) {
    try {
      await api.adopt(record)
      if (lifetime.signal.aborted) return
      published([record.locator])
      notify('已采纳')
      await refresh()
    } catch (cause) { report(cause) }
  }

  onScopeDispose(() => {
    lifetime.abort()
    listing?.abort()
    clearTimeout(waitingPoll)
    for (const close of watching.values()) close()
    for (const timer of timers.values()) clearTimeout(timer)
    watching.clear()
    timers.clear()
  })

  return { runs: readonly(runs), pending: readonly(pending), statuses: readonly(statuses), refresh, start, cancel, retry, adopt }
}

export type RunsController = ReturnType<typeof useRuns>
