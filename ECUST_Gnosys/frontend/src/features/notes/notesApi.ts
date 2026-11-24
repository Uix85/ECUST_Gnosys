import type { NoteLocator, NoteTarget, NotesLayer } from '../../entities/notes'
import { isRecord, jsonRequest, requestJson } from '../../shared/api/http'

export interface NoteSnapshot extends NoteLocator {
  readonly key: string
  readonly content: string
  readonly revision: number
  readonly legacyVersion: string
}

function snapshot(raw: unknown): NoteSnapshot {
  if (!isRecord(raw) || typeof raw.key !== 'string' || typeof raw.content !== 'string' ||
      typeof raw.revision !== 'number' || !isRecord(raw.target) ||
      typeof raw.layer !== 'string' || !['L1', 'L2', 'L3', 'L4', 'chat'].includes(raw.layer)) {
    throw new Error('Server 返回了无效的笔记数据')
  }
  const target: NoteTarget = {
    chapter_idx: typeof raw.target.chapter_idx === 'number' ? raw.target.chapter_idx : undefined,
    paragraph_index: typeof raw.target.paragraph_index === 'number' ? raw.target.paragraph_index : undefined,
    fingerprint: typeof raw.target.fingerprint === 'string' ? raw.target.fingerprint : undefined,
    term: typeof raw.target.term === 'string' ? raw.target.term : undefined,
    message_id: typeof raw.target.message_id === 'string' ? raw.target.message_id : undefined,
  }
  return {
    key: raw.key, target, layer: raw.layer as NotesLayer, content: raw.content, revision: raw.revision,
    legacyVersion: typeof raw.legacy_version === 'string' ? raw.legacy_version : '',
  }
}

export function notesApi(bookId: string) {
  const id = encodeURIComponent(bookId)
  const base = `/api/v1/workspace/${id}`
  return {
    async read(locator: NoteLocator, signal: AbortSignal): Promise<NoteSnapshot> {
      return snapshot(await requestJson(base + '/note/read', jsonRequest('POST', locator, signal)))
    },
    async save(note: NoteSnapshot, content: string): Promise<NoteSnapshot> {
      return snapshot(await requestJson(base + '/note', jsonRequest('PUT', {
        layer: note.layer, target: note.target, content,
        baseline: { revision: note.revision, content: note.content, legacy_version: note.legacyVersion },
      })))
    },
    async list(signal: AbortSignal) {
      const [saved, original] = await Promise.all([
        requestJson(base + '/notes?summary=1', { signal }),
        requestJson('/api/v1/layer/concept_list/' + id, { signal }),
      ])
      if (!isRecord(saved) || !Array.isArray(saved.items)) throw new Error('Server 返回了无效的笔记列表')
      const concepts = isRecord(original) && Array.isArray(original.items)
        ? original.items.flatMap((item: unknown) => isRecord(item) && typeof item.term === 'string' && typeof item.content === 'string'
          ? [{ term: item.term, content: item.content }]
          : [])
        : []
      return { notes: saved.items.map(snapshot), concepts }
    },
  }
}
