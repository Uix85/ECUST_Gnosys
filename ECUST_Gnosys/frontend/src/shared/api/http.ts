// 职责：统一请求、JSON 载荷和 HTTP 错误处理。
export class HttpError extends Error {  // 注：将「导出」传入当前表达式
  constructor(  // 注：调用 constructor 处理当前步骤
    readonly status: number,  // 注：提供字段「状态」
    readonly code: string,  // 注：提供字段「错误码」
    message: string,  // 注：提供字段「消息」
    readonly details?: unknown,  // 注：声明可缺省字段「详情」
  ) {  // 注：续写多行表达式或类型定义
    super(message)  // 注：调用 super 处理当前步骤
    this.name = 'HttpError'  // 注：更新「this.name」
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

export function isRecord(value: unknown): value is Record<string, unknown> {  // 注：声明负责isRecord的函数
  return typeof value === 'object' && value !== null && !Array.isArray(value)  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

export async function request(path: string, init?: RequestInit): Promise<Response> {  // 注：声明负责请求的异步函数
  const response = await fetch(path, init)  // 注：等待「响应」的异步结果
  if (response.ok) return response  // 注：条件满足时提前返回，跳过后续操作

  const raw: unknown = await response.json().catch(() => undefined)  // 注：等待「原始数据」的异步结果
  const error = isRecord(raw) && isRecord(raw.error) ? raw.error : undefined  // 注：检查接口数据是否是可安全访问字段的对象
  throw new HttpError(  // 注：以明确的异常终止当前操作
    response.status,  // 注：将「响应」传入当前表达式
    typeof error?.code === 'string' ? error.code : `http_${response.status}`,  // 注：将「typeof」传入当前表达式
    typeof error?.message === 'string' ? error.message : `请求失败（HTTP ${response.status}）`,  // 注：将「typeof」传入当前表达式
    error?.details,  // 注：将「错误」传入当前表达式
  )  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

export async function requestJson(path: string, init?: RequestInit): Promise<unknown> {  // 注：读取 HTTP 响应并将 JSON 作为待校验的数据返回
  const response = await request(path, init)  // 注：等待「响应」的异步结果
  return response.json()  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

export function jsonRequest(method: string, body: unknown, signal?: AbortSignal): RequestInit {  // 注：声明负责jsonRequest的函数
  return {  // 注：返回对外结果对象
    method,  // 注：将「方法」传入当前表达式
    headers: { 'Content-Type': 'application/json' },  // 注：提供字段「headers」
    body: JSON.stringify(body),  // 注：提供字段「请求体」
    signal,  // 注：将「取消信号」传入当前表达式
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用
