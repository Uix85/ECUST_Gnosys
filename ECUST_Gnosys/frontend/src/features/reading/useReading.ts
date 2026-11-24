import { onScopeDispose, readonly, shallowRef } from 'vue'
import type { Position } from '../../entities/source'
import { readingApi, type Chapter, type OutlineNode } from './readingApi'

interface ReadingLocation {
  readonly chapter: Chapter
  readonly position: Position
  readonly navigationId: number
}

export function useReading(bookId: string) {
  const api = readingApi(bookId)
  const current = shallowRef<ReadingLocation>()
  const outline = shallowRef<OutlineNode[]>([])
  const loading = shallowRef(false)
  const error = shallowRef('')
  const outlineError = shallowRef('')
  const outlineLifetime = new AbortController()
  let request: AbortController | undefined
  let navigationId = 0

  async function loadOutline() {
    try {
      const items = await api.outline(outlineLifetime.signal)
      if (!outlineLifetime.signal.aborted) outline.value = items
    } catch (cause) {
      if (!outlineLifetime.signal.aborted) outlineError.value = message(cause)
    }
  }

  async function navigate(target: Position): Promise<Position | undefined> {
    request?.abort()
    const controller = new AbortController()
    request = controller
    error.value = ''
    const previous = current.value?.chapter
    loading.value = previous?.chapter_idx !== target.chapterIndex
    try {
      const chapter = previous?.chapter_idx === target.chapterIndex
        ? previous
        : await api.chapter(target.chapterIndex, controller.signal)
      if (request !== controller || controller.signal.aborted) return
      const paragraphIndex = chapter.paragraphs.some(p => p.paragraph_index === target.paragraphIndex)
        ? target.paragraphIndex
        : (chapter.paragraphs[0]?.paragraph_index ?? 0)
      const position = { chapterIndex: chapter.chapter_idx, paragraphIndex }
      current.value = { chapter, position, navigationId: ++navigationId }
      return position
    } catch (cause) {
      if (request === controller && !controller.signal.aborted) error.value = message(cause)
    } finally {
      if (request === controller) {
        request = undefined
        loading.value = false
      }
    }
  }

  onScopeDispose(() => {
    request?.abort()
    outlineLifetime.abort()
  })

  return {
    current: readonly(current), outline: readonly(outline), loading: readonly(loading),
    error: readonly(error), outlineError: readonly(outlineError), loadOutline, navigate,
  }
}

function message(cause: unknown): string {
  return cause instanceof Error ? cause.message : '章节读取失败'
}
