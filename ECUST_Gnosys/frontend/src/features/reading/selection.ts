import type { ParagraphReference } from '../../entities/source'
import type { Chapter } from './readingApi'

export interface ReadingSelection {
  readonly references: readonly ParagraphReference[]
  readonly top: number
  readonly left: number
}

export function readSelection(root: HTMLElement, chapter: Chapter, selection: Selection | null): ReadingSelection | undefined {
  if (!selection?.rangeCount || selection.isCollapsed) return
  const range = selection.getRangeAt(0)
  if (!range.intersectsNode(root)) return
  const byIndex = new Map(chapter.paragraphs.map(paragraph => [paragraph.paragraph_index, paragraph]))
  const references: ParagraphReference[] = []
  for (const source of root.querySelectorAll<HTMLElement>('.source[data-pi]')) {
    if (!range.intersectsNode(source)) continue
    const paragraph = byIndex.get(Number(source.dataset.pi))
    if (!paragraph) continue
    const local = document.createRange()
    local.selectNodeContents(source)
    if (source.contains(range.startContainer)) local.setStart(range.startContainer, range.startOffset)
    if (source.contains(range.endContainer)) local.setEnd(range.endContainer, range.endOffset)
    const quote = local.toString()
    if (!quote.trim() || !paragraph.text.includes(quote)) continue
    references.push({
      kind: 'selection', chapterIndex: chapter.chapter_idx, paragraphIndex: paragraph.paragraph_index,
      fingerprint: paragraph.fingerprint, quote, label: quote.slice(0, 60),
    })
  }
  if (!references.length) return
  const bounds = range.getBoundingClientRect()
  return {
    references,
    top: Math.max(8, Math.min(innerHeight - 50, Math.max(70, bounds.bottom + 8))),
    left: Math.max(8, Math.min(innerWidth - 300, bounds.left)),
  }
}
