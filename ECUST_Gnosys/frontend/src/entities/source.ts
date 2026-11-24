export interface Position {
  readonly chapterIndex: number
  readonly paragraphIndex: number
}

export interface SourceReference extends Position {
  readonly fingerprint: string
  readonly quote: string
}

export interface ParagraphReference extends SourceReference {
  readonly kind: 'selection'
  readonly label: string
  readonly valid?: boolean
}

export interface OutlineReference extends Position {
  readonly kind: 'node'
  readonly nodeId: string
  readonly fingerprint: string
  readonly label: string
  readonly valid?: boolean
}

export type ReadingReference = ParagraphReference | OutlineReference

export function referencePayload(ref: ReadingReference) {
  if (ref.kind === 'selection') return sourcePayload(ref)
  return { node_id: ref.nodeId, fingerprint: ref.fingerprint }
}

export function sourcePayload(ref: SourceReference) {
  return {
    chapter_idx: ref.chapterIndex,
    paragraph_index: ref.paragraphIndex,
    fingerprint: ref.fingerprint,
    quote: ref.quote,
  }
}

export function positionFromHash(hash: string, fallbackChapter: number): Position {
  const match = /^#source=(\d+):(\d+)$/.exec(hash)
  if (match) {
    const chapterIndex = Number(match[1])
    const paragraphIndex = Number(match[2])
    if (Number.isSafeInteger(chapterIndex) && Number.isSafeInteger(paragraphIndex)) {
      return { chapterIndex, paragraphIndex }
    }
  }
  return { chapterIndex: fallbackChapter, paragraphIndex: 0 }
}

export function positionHash({ chapterIndex, paragraphIndex }: Position): string {
  return `#source=${chapterIndex}:${paragraphIndex}`
}
