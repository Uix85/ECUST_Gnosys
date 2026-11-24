import type { GenerateLayer, NoteLocator, NoteTarget } from '../../entities/notes'
import type { Position } from '../../entities/source'
import { isRecord, jsonRequest, request, requestJson } from '../../shared/api/http'

export interface RunRequest {
  layer: GenerateLayer
  spec_type: string
  chapter_idx?: number
  paragraph_ref?: NoteTarget
  target?: NoteTarget
  mode?: 'fill_missing' | 'overwrite'
}

export interface Run {
  id: string
  status: string
  error: string
  layer: GenerateLayer
  target?: NoteTarget
  coverage?: number
  counts: Readonly<Record<string, unknown>>
  candidate: string
  published: NoteLocator[]
}

export interface PendingRecord {
  id: string
  runId: string
  layer: GenerateLayer
  state: string
  content: string
  locator: NoteLocator
  paragraph?: Position
}

const text = (value: unknown): string => typeof value === 'string' ? value : ''
const number = (value: unknown): number | undefined => typeof value === 'number' && Number.isSafeInteger(value) ? value : undefined
const layer = (value: unknown): GenerateLayer =>
  value === 'L1' || value === 'L2' || value === 'L4' ? value : 'L3'

function target(raw: unknown): NoteTarget | undefined {
  if (!isRecord(raw)) return
  return {
    chapter_idx: number(raw.chapter_idx), paragraph_index: number(raw.paragraph_index),
    fingerprint: typeof raw.fingerprint === 'string' ? raw.fingerprint : undefined,
    term: typeof raw.term === 'string' ? raw.term : undefined,
  }
}

function run(raw: unknown): Run {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.status !== 'string') {
    throw new Error('Server 返回了无效的任务记录')
  }
  const noteLayer = layer(raw.layer)
  const where = target(raw.target)
  const published: NoteLocator[] = noteLayer === 'L3'
    ? (Array.isArray(raw.tasks) ? raw.tasks.flatMap((item: unknown) => {
      const position = target(item)
      return isRecord(item) && item.status === 'published' && position ? [{ layer: 'L3' as const, target: position }] : []
    }) : [])
    : raw.status === 'completed' && where ? [{ layer: noteLayer, target: where }] : []
  return {
    id: raw.id, status: raw.status, error: text(raw.error), layer: noteLayer, target: where,
    coverage: Array.isArray(raw.coverage) ? raw.coverage.length : undefined,
    counts: isRecord(raw.counts) ? raw.counts : {},
    candidate: isRecord(raw.candidate) ? text(raw.candidate.content) : '',
    published,
  }
}

function pending(raw: unknown): PendingRecord[] {
  if (!isRecord(raw)) throw new Error('Server 返回了无效的待核稿列表')
  const drafts = Array.isArray(raw.drafts) ? raw.drafts.flatMap((item: unknown) => {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.run_id !== 'string') return []
    const noteLayer = layer(item.layer)
    return [{
      id: item.id, runId: item.run_id, layer: noteLayer, state: text(item.state),
      content: isRecord(item.result) ? text(item.result.content) : '',
      locator: { layer: noteLayer, target: target(item.target) ?? {} },
    }]
  }) : []
  const paragraphs = Array.isArray(raw.items) ? raw.items.flatMap((item: unknown) => {
    if (!isRecord(item) || typeof item.task_id !== 'string' || typeof item.run_id !== 'string') return []
    const where = target(item)
    if (where?.chapter_idx === undefined || where.paragraph_index === undefined) return []
    return [{
      id: item.task_id, runId: item.run_id, layer: 'L3' as const, state: text(item.state),
      content: text(item.detail) || text(item.short), locator: { layer: 'L3' as const, target: where },
      paragraph: { chapterIndex: where.chapter_idx, paragraphIndex: where.paragraph_index },
    }]
  }) : []
  return [...drafts, ...paragraphs]
}

export function runsApi(bookId: string) {
  const base = `/api/v1/agent/${encodeURIComponent(bookId)}/runs`
  const path = (id: string) => base + '/' + encodeURIComponent(id)
  async function requested(endpoint: string, body: object) {
    const raw = await requestJson(endpoint, jsonRequest('POST', body))
    if (!isRecord(raw)) throw new Error('Server 返回了无效的任务响应')
    return { id: typeof raw.id === 'string' ? raw.id : undefined, normalizedTarget: target(raw.target) }
  }
  return {
    start: (input: RunRequest) => requested(base, input),
    retry: (id: string) => requested(path(id) + '/retry', {}),
    cancel: (id: string) => request(path(id) + '/cancel', jsonRequest('POST', {})),
    adopt: (record: PendingRecord) => request(path(record.runId) + '/adopt', jsonRequest('POST',
      record.layer === 'L3' ? { task_id: record.id } : { draft_id: record.id })),
    eventPath: (id: string) => path(id) + '/events',
    async get(id: string, signal: AbortSignal): Promise<Run> {
      return run(await requestJson(path(id), { signal }))
    },
    async list(signal: AbortSignal) {
      const [raw, rawPending] = await Promise.all([requestJson(base, { signal }), requestJson(base + '/pending', { signal })])
      if (!isRecord(raw) || !Array.isArray(raw.items)) throw new Error('Server 返回了无效的任务列表')
      return { runs: raw.items.map(run), pending: pending(rawPending) }
    },
  }
}
