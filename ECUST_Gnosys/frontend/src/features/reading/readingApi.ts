import { isRecord, requestJson } from '../../shared/api/http'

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
      !index(raw.chapter_idx) || !index(raw.paragraph_index) || !index(raw.depth)) {
    throw new Error('Server 返回了无效的目录数据')
  }
  return {
    id: raw.id,
    parent_id: typeof raw.parent_id === 'string' ? raw.parent_id : null,
    title: raw.title,
    chapter_idx: raw.chapter_idx,
    paragraph_index: raw.paragraph_index,
    depth: raw.depth,
  }
}

export function readingApi(bookId: string) {
  const base = `/api/v1/workspace/${encodeURIComponent(bookId)}`

  return {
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
      if (!isRecord(raw) || !Array.isArray(raw.items)) throw new Error('Server 返回了无效的目录数据')
      return raw.items.map(outlineNode)
    },
  }
}
