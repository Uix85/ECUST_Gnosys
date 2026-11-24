import { referencePayload, sourcePayload, type OutlineReference, type Position, type ReadingReference, type SourceReference } from '../../entities/source'
import { isRecord, jsonRequest, request, requestJson } from '../../shared/api/http'

export interface Paragraph {
  readonly paragraph_index: number
  readonly fingerprint: string
  readonly text: string
  readonly html: string
  readonly tag: string
  readonly note?: Readonly<{ short: string }>
}

export interface Chapter {
  readonly chapter_idx: number
  readonly title: string
  readonly total: number
  readonly paragraphs: readonly Paragraph[]
  readonly images: readonly string[]
}

export interface OutlineNode {
  readonly id: string
  readonly parent_id: string | null
  readonly title: string
  readonly chapter_idx: number
  readonly paragraph_index: number
  readonly depth: number
  readonly end: number
  readonly path: readonly string[]
  readonly fingerprint: string
}

export interface SearchHit extends Position {
  readonly excerpt: string
  readonly matchStart: number | null
  readonly matchLength: number
}

export interface Bookmark {
  readonly id: string
  readonly label: string
  readonly reference: SourceReference
  readonly valid: boolean
}

function index(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function paragraph(raw: unknown): Paragraph {
  if (!isRecord(raw) ||
      !index(raw.paragraph_index) || typeof raw.fingerprint !== 'string' ||
      typeof raw.text !== 'string' || typeof raw.html !== 'string' || typeof raw.tag !== 'string') {
    throw new Error('Server 返回了无效的段落数据')
  }
  return {
    paragraph_index: raw.paragraph_index,
    fingerprint: raw.fingerprint,
    text: raw.text,
    html: raw.html,
    tag: raw.tag,
    note: isRecord(raw.note) && typeof raw.note.short === 'string' ? { short: raw.note.short } : undefined,
  }
}

function outlineNode(raw: unknown): OutlineNode {
  if (!isRecord(raw) ||
      typeof raw.id !== 'string' || typeof raw.title !== 'string' ||
      !index(raw.chapter_idx) || !index(raw.paragraph_index) || !index(raw.depth) || !index(raw.end) ||
      !Array.isArray(raw.path) || !raw.path.every((item: unknown) => typeof item === 'string') || typeof raw.fingerprint !== 'string') {
    throw new Error('Server 返回了无效的目录数据')
  }
  return {
    id: raw.id,
    parent_id: typeof raw.parent_id === 'string' ? raw.parent_id : null,
    title: raw.title,
    chapter_idx: raw.chapter_idx,
    paragraph_index: raw.paragraph_index,
    depth: raw.depth,
    end: raw.end,
    path: raw.path,
    fingerprint: raw.fingerprint,
  }
}

function position(raw: unknown): Position {
  if (!isRecord(raw) || !index(raw.chapter_idx) || !index(raw.paragraph_index)) {
    throw new Error('Server 返回了无效的章段位置')
  }
  return { chapterIndex: raw.chapter_idx, paragraphIndex: raw.paragraph_index }
}

function reference(raw: unknown): SourceReference {
  if (!isRecord(raw) || typeof raw.fingerprint !== 'string' || typeof raw.quote !== 'string') {
    throw new Error('Server 返回了无效的原文引用')
  }
  return { ...position(raw), fingerprint: raw.fingerprint, quote: raw.quote }
}

function items(raw: unknown): unknown[] {
  if (!isRecord(raw) || !Array.isArray(raw.items)) throw new Error('Server 返回了无效的列表')
  return raw.items
}

export function readingApi(bookId: string) {
  const base = `/api/v1/workspace/${encodeURIComponent(bookId)}`

  return {
    async book(signal: AbortSignal): Promise<{ title: string; anchorMap: Readonly<Record<string, number>> }> {
      const raw = await requestJson(`/api/v1/books/${encodeURIComponent(bookId)}`, { signal })
      if (!isRecord(raw) || typeof raw.title !== 'string') throw new Error('Server 返回了无效的书籍信息')
      const anchorMap = isRecord(raw.anchor_map)
        ? Object.fromEntries(Object.entries(raw.anchor_map).filter((entry): entry is [string, number] => index(entry[1])))
        : {}
      return { title: raw.title, anchorMap }
    },
    async chapter(chapterIndex: number, signal: AbortSignal): Promise<Chapter> {
      const raw = await requestJson(`${base}/chapter/${chapterIndex}`, { signal })
      if (!isRecord(raw) || raw.chapter_idx !== chapterIndex ||
          !index(raw.chapter_idx) || !index(raw.total) || typeof raw.title !== 'string' ||
          !Array.isArray(raw.paragraphs) || !Array.isArray(raw.images) ||
          !raw.images.every((item: unknown) => typeof item === 'string')) {
        throw new Error('Server 返回了无效的章节数据')
      }
      return {
        chapter_idx: raw.chapter_idx,
        total: raw.total,
        title: raw.title,
        paragraphs: raw.paragraphs.map(paragraph),
        images: raw.images,
      }
    },
    async outline(signal: AbortSignal): Promise<OutlineNode[]> {
      const raw = await requestJson(`${base}/outline`, { signal })
      return items(raw).map(outlineNode)
    },
    async search(query: string, signal: AbortSignal): Promise<{ hits: SearchHit[]; truncated: boolean }> {
      const raw = await requestJson(`${base}/search?${new URLSearchParams({ q: query })}`, { signal })
      const hits = items(raw).map(item => {
        if (!isRecord(item) || typeof item.excerpt !== 'string') throw new Error('Server 返回了无效的搜索结果')
        return {
          ...position(item),
          excerpt: item.excerpt,
          matchStart: index(item.match_start) ? item.match_start : null,
          matchLength: index(item.match_length) ? item.match_length : 0,
        }
      })
      return { hits, truncated: isRecord(raw) && raw.truncated === true }
    },
    async bookmarks(signal: AbortSignal): Promise<Bookmark[]> {
      const raw = await requestJson(`${base}/bookmarks`, { signal })
      return items(raw).map(item => {
        if (!isRecord(item) || typeof item.id !== 'string' || typeof item.label !== 'string') {
          throw new Error('Server 返回了无效的书签')
        }
        return {
          id: item.id, label: item.label, valid: item.valid === true, reference: reference(item.reference),
        }
      })
    },
    async checkReference(ref: SourceReference | ReadingReference): Promise<Position> {
      const payload = 'kind' in ref ? referencePayload(ref) : sourcePayload(ref)
      const raw = await requestJson(`${base}/reference/check`, jsonRequest('POST', { references: [payload] }))
      return position(items(raw)[0])
    },
    async addBookmark(ref: SourceReference): Promise<void> {
      await request(`${base}/bookmarks`, jsonRequest('POST', {
        reference: sourcePayload(ref), label: ref.quote.slice(0, 50),
      }))
    },
    async deleteBookmark(id: string): Promise<void> {
      await request(`${base}/bookmarks/${encodeURIComponent(id)}`, { method: 'DELETE' })
    },
    async saveProgress(ref: SourceReference): Promise<void> {
      // The Server resolves the text from this fingerprint and position.
      const { quote, ...location } = sourcePayload(ref)
      await request(`${base}/state`, { ...jsonRequest('PUT', location), keepalive: true })
    },
  }
}

export function outlineReference(node: OutlineNode): OutlineReference {
  return {
    kind: 'node', nodeId: node.id, chapterIndex: node.chapter_idx, paragraphIndex: node.paragraph_index,
    fingerprint: node.fingerprint, label: node.path.join(' - '),
  }
}
