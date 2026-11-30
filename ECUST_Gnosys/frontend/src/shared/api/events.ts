// 职责：包装服务端事件流，处理游标、断线重连和关闭。
export interface EventHandlers {  // 注：定义 EventHandlers 的类型约束
  update: (payload: unknown, id: number) => void  // 注：提供字段「更新」
  end: () => void  // 注：提供字段「结束」
  fail: (error: string, retrying: boolean) => void  // 注：提供字段「fail」
}  // 注：结束当前语法块、列表或调用

/** EventSource owns reconnects and forwards its last received event ID. */
export function subscribeEvents(path: string, after: number, handlers: EventHandlers): () => void {  // 注：从指定游标订阅 SSE，返回主动停止订阅的函数
  let cursor = after  // 注：初始化「游标」
  let closed = false  // 注：初始化「closed」
  const url = new URL(path, location.origin)  // 注：初始化「地址」
  url.searchParams.set('after', String(cursor))  // 注：调用 url.searchParams.set 处理当前步骤
  const stream = new EventSource(url)  // 注：初始化「事件流」
  function close() {  // 注：声明负责关闭的函数
    if (closed) return  // 注：条件满足时提前返回，跳过后续操作
    closed = true  // 注：更新「closed」
    stream.close()  // 注：调用 stream.close 处理当前步骤
  }  // 注：结束当前语法块、列表或调用
  stream.addEventListener('update', raw => {  // 注：注册监听器，接收指定的浏览器事件
    if (closed || !(raw instanceof MessageEvent)) return  // 注：条件满足时提前返回，跳过后续操作
    const id = Number(raw.lastEventId)  // 注：初始化「标识」
    if (!Number.isSafeInteger(id) || id <= cursor) return  // 注：条件满足时提前返回，跳过后续操作
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      const payload: unknown = JSON.parse(raw.data)  // 注：初始化「载荷」
      handlers.update(payload, id)  // 注：调用 handlers.update 处理当前步骤
      cursor = id  // 注：更新「游标」
    } catch (error) {  // 注：处理前一步抛出的异常
      close()  // 注：调用 close 处理当前步骤
      handlers.fail(error instanceof Error ? error.message : '流事件无法解析', false)  // 注：调用 handlers.fail 处理当前步骤
    }  // 注：结束当前语法块、列表或调用
  })  // 注：结束当前语法块、列表或调用
  stream.addEventListener('end', () => {  // 注：注册监听器，接收指定的浏览器事件
    if (closed) return  // 注：条件满足时提前返回，跳过后续操作
    close()  // 注：调用 close 处理当前步骤
    handlers.end()  // 注：调用 handlers.end 处理当前步骤
  })  // 注：结束当前语法块、列表或调用
  stream.onerror = () => {  // 注：更新「stream.onerror」
    if (closed) return  // 注：条件满足时提前返回，跳过后续操作
    const retrying = stream.readyState === EventSource.CONNECTING  // 注：初始化「retrying」
    if (!retrying) close()  // 注：依据此条件决定是否执行相关操作
    handlers.fail(retrying ? '连接中断，正在重连…' : '事件连接已关闭，可刷新状态', retrying)  // 注：调用 handlers.fail 处理当前步骤
  }  // 注：结束当前语法块、列表或调用
  return close  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用
