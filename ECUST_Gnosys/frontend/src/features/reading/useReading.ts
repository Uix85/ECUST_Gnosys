import { onScopeDispose, readonly, shallowRef } from 'vue'
import type { Position, SourceReference } from '../../entities/source'
import { readingApi, type Chapter, type OutlineNode } from './readingApi'
import { useReadingProgress } from './useReadingProgress'

interface ReadingLocation {
  readonly chapter: Chapter
  readonly position: Position
  readonly navigationId: number
  readonly anchor?: string
  readonly bottom?: boolean
  readonly instant?: boolean
}

export function useReading(bookId: string, notify: (message: string) => void) {
  const api = readingApi(bookId)
  const current = shallowRef<ReadingLocation>()
  const outline = shallowRef<OutlineNode[]>([])
  const book = shallowRef<Awaited<ReturnType<typeof api.book>>>()
  const loading = shallowRef(false)
  const error = shallowRef('')
  const outlineError = shallowRef('')
  const visiblePosition = shallowRef<SourceReference>()
  const scheduleProgress = useReadingProgress(api.saveProgress, cause => { notify(message(cause)) })
  const outlineLifetime = new AbortController()
  let request: AbortController | undefined
  let refreshRequest: AbortController | undefined
  let navigationId = 0

  async function loadOutline() {
    try {
      const items = await api.outline(outlineLifetime.signal)
      if (!outlineLifetime.signal.aborted) outline.value = items
    } catch (cause) {
      if (!outlineLifetime.signal.aborted) outlineError.value = message(cause)
    }
  }

  async function loadBook() {
    try {
      const details = await api.book(outlineLifetime.signal)
      if (!outlineLifetime.signal.aborted) book.value = details
    } catch (cause) {
      if (!outlineLifetime.signal.aborted) notify(message(cause))
    }
  }

  async function navigate(target: Position, placement: { anchor?: string; bottom?: boolean; instant?: boolean } = {}): Promise<Position | undefined> {
    request?.abort()
    refreshRequest?.abort()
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
      const paragraphIndex = placement.bottom
        ? (chapter.paragraphs.at(-1)?.paragraph_index ?? 0)
        : chapter.paragraphs.some(p => p.paragraph_index === target.paragraphIndex)
          ? target.paragraphIndex
          : (chapter.paragraphs[0]?.paragraph_index ?? 0)
      const position = { chapterIndex: chapter.chapter_idx, paragraphIndex }
      visiblePosition.value = undefined
      current.value = { chapter, position, navigationId: ++navigationId, ...placement }
      observe(position, true)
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

  async function refreshChapter(chapterIndex?: number) {
    const previous = current.value
    if (!previous || loading.value || (chapterIndex !== undefined && previous.chapter.chapter_idx !== chapterIndex)) return
    refreshRequest?.abort()
    const controller = new AbortController()
    refreshRequest = controller
    try {
      const chapter = await api.chapter(previous.chapter.chapter_idx, controller.signal)
      if (!controller.signal.aborted && current.value === previous) current.value = { ...previous, chapter }
    } catch (cause) {
      if (!controller.signal.aborted) notify(message(cause))
    }
  }

  function observe(position: Position, immediate = false) {
    const chapter = current.value?.chapter
    if (chapter?.chapter_idx !== position.chapterIndex) return
    const paragraph = chapter.paragraphs.find(item => item.paragraph_index === position.paragraphIndex)
    if (!paragraph || !paragraph.text || !paragraph.fingerprint) return
    visiblePosition.value = { ...position, fingerprint: paragraph.fingerprint, quote: paragraph.text }
    scheduleProgress(visiblePosition.value, immediate)
  }

  async function bookmark(): Promise<boolean> {
    const ref = visiblePosition.value
    if (!ref) return false
    try {
      await api.addBookmark(ref)
      notify('已添加书签')
      return true
    } catch (cause) {
      notify(message(cause))
      return false
    }
  }

  onScopeDispose(() => {
    request?.abort()
    refreshRequest?.abort()
    outlineLifetime.abort()
  })

  return {
    current: readonly(current), outline: readonly(outline), book: readonly(book), loading: readonly(loading),
    error: readonly(error), outlineError: readonly(outlineError), visiblePosition: readonly(visiblePosition),
    loadBook, loadOutline, navigate, observe, bookmark, refreshChapter, verifyReference: api.checkReference,
  }
}

function message(cause: unknown): string {
  return cause instanceof Error ? cause.message : '章节读取失败'
}

export type ReadingController = ReturnType<typeof useReading>
