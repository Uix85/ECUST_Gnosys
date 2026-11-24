export interface EventHandlers {
  update: (payload: unknown, id: number) => void
  end: () => void
  fail: (error: string, retrying: boolean) => void
}

/** EventSource owns reconnects and forwards its last received event ID. */
export function subscribeEvents(path: string, after: number, handlers: EventHandlers): () => void {
  let cursor = after
  let closed = false
  const url = new URL(path, location.origin)
  url.searchParams.set('after', String(cursor))
  const stream = new EventSource(url)
  function close() {
    if (closed) return
    closed = true
    stream.close()
  }
  stream.addEventListener('update', raw => {
    if (closed || !(raw instanceof MessageEvent)) return
    const id = Number(raw.lastEventId)
    if (!Number.isSafeInteger(id) || id <= cursor) return
    try {
      const payload: unknown = JSON.parse(raw.data)
      handlers.update(payload, id)
      cursor = id
    } catch (error) {
      close()
      handlers.fail(error instanceof Error ? error.message : '流事件无法解析', false)
    }
  })
  stream.addEventListener('end', () => {
    if (closed) return
    close()
    handlers.end()
  })
  stream.onerror = () => {
    if (closed) return
    const retrying = stream.readyState === EventSource.CONNECTING
    if (!retrying) close()
    handlers.fail(retrying ? '连接中断，正在重连…' : '事件连接已关闭，可刷新状态', retrying)
  }
  return close
}
