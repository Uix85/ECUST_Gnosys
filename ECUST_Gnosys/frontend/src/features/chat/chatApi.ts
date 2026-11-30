// 职责：封装会话和消息端点，转换消息、引用与工具执行记录。
import { referencePayload, type ReadingReference } from '../../entities/source'  // 注：引入此文件依赖的模块 ../../entities/source
import { isRecord, jsonRequest, request, requestJson } from '../../shared/api/http'  // 注：引入此文件依赖的模块 ../../shared/api/http

export interface Session {  // 注：定义 Session 的类型约束
  id: string  // 注：提供字段「标识」
  title: string  // 注：提供字段「标题」
  updatedAt: string  // 注：提供字段「updatedAt」
}  // 注：结束当前语法块、列表或调用

export interface ToolTrace {  // 注：定义 ToolTrace 的类型约束
  id: string  // 注：提供字段「标识」
  tool: string  // 注：提供字段「工具」
  args: Readonly<Record<string, unknown>>  // 注：提供字段「args」
  status: string  // 注：提供字段「状态」
  error: string  // 注：提供字段「错误」
}  // 注：结束当前语法块、列表或调用

export interface Message {  // 注：定义 Message 的类型约束
  id: string  // 注：提供字段「标识」
  role: 'user' | 'assistant'  // 注：提供字段「角色」
  status: string  // 注：提供字段「状态」
  content: string  // 注：提供字段「正文」
  error: string  // 注：提供字段「错误」
  references: ReadingReference[]  // 注：提供字段「引用列表」
  cursor: number  // 注：提供字段「游标」
  reasoning: string  // 注：提供字段「reasoning」
  tools: ToolTrace[]  // 注：提供字段「tools」
}  // 注：结束当前语法块、列表或调用

const text = (value: unknown): string => typeof value === 'string' ? value : ''  // 注：初始化「文本」

function readSession(raw: unknown): Session {  // 注：声明负责readSession的函数
  if (!isRecord(raw) || typeof raw.id !== 'string') throw new Error('Server 返回了无效的对话')  // 注：检查接口数据是否是可安全访问字段的对象
  return { id: raw.id, title: text(raw.title) || '新对话', updatedAt: text(raw.updated_at) }  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

function references(raw: unknown): ReadingReference[] {  // 注：声明负责引用列表的函数
  if (!Array.isArray(raw)) return []  // 注：条件满足时提前返回，跳过后续操作
  const result: ReadingReference[] = []  // 注：初始化「结果」
  for (const item of raw as unknown[]) {  // 注：依次处理集合中的条目
    if (!isRecord(item) || typeof item.chapter_idx !== 'number' || typeof item.paragraph_index !== 'number') continue  // 注：筛掉不满足要求的当前条目
    const common = {  // 注：初始化「common」
      chapterIndex: item.chapter_idx, paragraphIndex: item.paragraph_index, fingerprint: text(item.fingerprint),  // 注：提供字段「章节索引」
      label: text(item.label) || text(item.quote) || '原文', valid: item.valid !== false,  // 注：提供字段「标签」
    }  // 注：结束当前语法块、列表或调用
    if (typeof item.node_id === 'string') result.push({ kind: 'node', nodeId: item.node_id, ...common })  // 注：依据此条件决定是否执行相关操作
    else result.push({ kind: 'selection', quote: text(item.quote), ...common })  // 注：进入前述条件未满足时的分支
  }  // 注：结束当前语法块、列表或调用
  return result  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

export function toolTrace(item: Readonly<Record<string, unknown>>, fallback: string, previous?: ToolTrace): ToolTrace {  // 注：声明负责工具执行轨迹的函数
  return {  // 注：返回对外结果对象
    id: typeof item.id === 'string' || typeof item.id === 'number' ? String(item.id) : fallback,  // 注：提供字段「标识」
    tool: text(item.tool) || previous?.tool || '',  // 注：提供字段「工具」
    status: text(item.status) || previous?.status || 'running',  // 注：提供字段「状态」
    args: isRecord(item.args) ? item.args : previous?.args ?? {},  // 注：提供字段「args」
    error: text(item.error) || previous?.error || '',  // 注：提供字段「错误」
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

function readMessage(raw: unknown): Message {  // 注：声明负责readMessage的函数
  if (!isRecord(raw) || typeof raw.id !== 'string' || (raw.role !== 'user' && raw.role !== 'assistant')) {  // 注：检查接口数据是否是可安全访问字段的对象
    throw new Error('Server 返回了无效的对话消息')  // 注：以明确的异常终止当前操作
  }  // 注：结束当前语法块、列表或调用
  const trace = isRecord(raw.trace) ? raw.trace : undefined  // 注：初始化「执行轨迹」
  return {  // 注：返回对外结果对象
    id: raw.id, role: raw.role, status: text(raw.status), content: text(raw.content), error: text(raw.error),  // 注：提供字段「标识」
    references: references(raw.references), cursor: typeof raw.event_cursor === 'number' ? raw.event_cursor : 0,  // 注：提供字段「引用列表」
    reasoning: text(trace?.reasoning),  // 注：提供字段「reasoning」
    tools: Array.isArray(trace?.tools) ? trace.tools.flatMap((item: unknown, index: number) =>  // 注：提供字段「tools」
      isRecord(item) ? [toolTrace(item, 'trace-' + index)] : []) : [],  // 注：调用 isRecord 处理当前步骤
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

export function chatApi(bookId: string) {  // 注：创建以书籍 ID 为作用域的会话接口
  const base = `/api/v1/chat/${encodeURIComponent(bookId)}/sessions`  // 注：拼接此功能的同源 API 路径前缀
  const session = (id: string) => base + '/' + encodeURIComponent(id)  // 注：编码动态 URL 片段，防止标识中的保留字符改变路径语义
  const message = (id: string, messageId: string) => session(id) + '/messages/' + encodeURIComponent(messageId)  // 注：编码动态 URL 片段，防止标识中的保留字符改变路径语义
  return {  // 注：返回对外结果对象
    async list(signal: AbortSignal): Promise<Session[]> {  // 注：将「async」传入当前表达式
      const raw = await requestJson(base, { signal })  // 注：调用同源接口并读取 JSON 响应
      if (!isRecord(raw) || !Array.isArray(raw.items)) throw new Error('Server 返回了无效的对话列表')  // 注：检查接口数据是否是可安全访问字段的对象
      return raw.items.map(readSession)  // 注：返回当前计算的结果
    },  // 注：结束当前语法块、列表或调用
    async create(): Promise<Session> {  // 注：将「async」传入当前表达式
      return readSession(await requestJson(base, jsonRequest('POST', {})))  // 注：调用同源接口并读取 JSON 响应
    },  // 注：结束当前语法块、列表或调用
    async get(id: string, signal: AbortSignal) {  // 注：实现读取操作的处理过程
      const raw = await requestJson(session(id), { signal })  // 注：调用同源接口并读取 JSON 响应
      if (!isRecord(raw) || !Array.isArray(raw.messages)) throw new Error('Server 返回了无效的对话消息')  // 注：检查接口数据是否是可安全访问字段的对象
      return { session: readSession(raw), messages: raw.messages.map(readMessage) }  // 注：返回当前计算的结果
    },  // 注：结束当前语法块、列表或调用
    rename: (id: string, title: string) => request(session(id), jsonRequest('PATCH', { title })),  // 注：提供字段「重命名」
    remove: (id: string) => request(session(id), { method: 'DELETE' }),  // 注：提供字段「移除」
    send: (id: string, content: string, refs: readonly ReadingReference[], requestId: string) =>  // 注：提供字段「发送」
      request(session(id) + '/messages', jsonRequest('POST', {  // 注：调用 request 处理当前步骤
        content, references: refs.map(referencePayload), request_id: requestId,  // 注：将「正文」传入当前表达式
      })),  // 注：结束当前语法块、列表或调用
    stop: (id: string, messageId: string) => request(message(id, messageId) + '/cancel', jsonRequest('POST', {})),  // 注：提供字段「停止」
    retry: (id: string, messageId: string) => request(message(id, messageId) + '/retry',  // 注：提供字段「重试」
      jsonRequest('POST', { request_id: crypto.randomUUID() })),  // 注：调用 jsonRequest 处理当前步骤
    eventPath: (id: string, messageId: string) => message(id, messageId) + '/events',  // 注：提供字段「事件路径」
    exportPath: (id: string) => session(id) + '/export',  // 注：提供字段「导出路径」
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用
