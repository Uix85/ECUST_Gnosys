import { referencePayload, type ReadingReference } from '../../entities/source'
import { isRecord, jsonRequest, request, requestJson } from '../../shared/api/http'

export interface Session {
  id: string
  title: string
  updatedAt: string
}

export interface ToolTrace {
  id: string
  tool: string
  args: Readonly<Record<string, unknown>>
  status: string
  error: string
}

export interface Message {
  id: string
  role: 'user' | 'assistant'
  status: string
  content: string
  error: string
  references: ReadingReference[]
  cursor: number
  reasoning: string
  tools: ToolTrace[]
}

const text = (value: unknown): string => typeof value === 'string' ? value : ''

function readSession(raw: unknown): Session {
  if (!isRecord(raw) || typeof raw.id !== 'string') throw new Error('Server 返回了无效的对话')
  return { id: raw.id, title: text(raw.title) || '新对话', updatedAt: text(raw.updated_at) }
}

function references(raw: unknown): ReadingReference[] {
  if (!Array.isArray(raw)) return []
  const result: ReadingReference[] = []
  for (const item of raw as unknown[]) {
    if (!isRecord(item) || typeof item.chapter_idx !== 'number' || typeof item.paragraph_index !== 'number') continue
    const common = {
      chapterIndex: item.chapter_idx, paragraphIndex: item.paragraph_index, fingerprint: text(item.fingerprint),
      label: text(item.label) || text(item.quote) || '原文', valid: item.valid !== false,
    }
    if (typeof item.node_id === 'string') result.push({ kind: 'node', nodeId: item.node_id, ...common })
    else result.push({ kind: 'selection', quote: text(item.quote), ...common })
  }
  return result
}

export function toolTrace(item: Readonly<Record<string, unknown>>, fallback: string, previous?: ToolTrace): ToolTrace {
  return {
    id: typeof item.id === 'string' || typeof item.id === 'number' ? String(item.id) : fallback,
    tool: text(item.tool) || previous?.tool || '',
    status: text(item.status) || previous?.status || 'running',
    args: isRecord(item.args) ? item.args : previous?.args ?? {},
    error: text(item.error) || previous?.error || '',
  }
}

function readMessage(raw: unknown): Message {
  if (!isRecord(raw) || typeof raw.id !== 'string' || (raw.role !== 'user' && raw.role !== 'assistant')) {
    throw new Error('Server 返回了无效的对话消息')
  }
  const trace = isRecord(raw.trace) ? raw.trace : undefined
  return {
    id: raw.id, role: raw.role, status: text(raw.status), content: text(raw.content), error: text(raw.error),
    references: references(raw.references), cursor: typeof raw.event_cursor === 'number' ? raw.event_cursor : 0,
    reasoning: text(trace?.reasoning),
    tools: Array.isArray(trace?.tools) ? trace.tools.flatMap((item: unknown, index: number) =>
      isRecord(item) ? [toolTrace(item, 'trace-' + index)] : []) : [],
  }
}

export function chatApi(bookId: string) {
  const base = `/api/v1/chat/${encodeURIComponent(bookId)}/sessions`
  const session = (id: string) => base + '/' + encodeURIComponent(id)
  const message = (id: string, messageId: string) => session(id) + '/messages/' + encodeURIComponent(messageId)
  return {
    async list(signal: AbortSignal): Promise<Session[]> {
      const raw = await requestJson(base, { signal })
      if (!isRecord(raw) || !Array.isArray(raw.items)) throw new Error('Server 返回了无效的对话列表')
      return raw.items.map(readSession)
    },
    async create(): Promise<Session> {
      return readSession(await requestJson(base, jsonRequest('POST', {})))
    },
    async get(id: string, signal: AbortSignal) {
      const raw = await requestJson(session(id), { signal })
      if (!isRecord(raw) || !Array.isArray(raw.messages)) throw new Error('Server 返回了无效的对话消息')
      return { session: readSession(raw), messages: raw.messages.map(readMessage) }
    },
    rename: (id: string, title: string) => request(session(id), jsonRequest('PATCH', { title })),
    remove: (id: string) => request(session(id), { method: 'DELETE' }),
    send: (id: string, content: string, refs: readonly ReadingReference[], requestId: string) =>
      request(session(id) + '/messages', jsonRequest('POST', {
        content, references: refs.map(referencePayload), request_id: requestId,
      })),
    stop: (id: string, messageId: string) => request(message(id, messageId) + '/cancel', jsonRequest('POST', {})),
    retry: (id: string, messageId: string) => request(message(id, messageId) + '/retry',
      jsonRequest('POST', { request_id: crypto.randomUUID() })),
    eventPath: (id: string, messageId: string) => message(id, messageId) + '/events',
    exportPath: (id: string) => session(id) + '/export',
  }
}
