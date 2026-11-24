import { onMounted, onScopeDispose, watch } from 'vue'
import { positionFromHash, positionHash, type Position, type ReadingReference } from '../../entities/source'
import type { ReadingController } from '../../features/reading'

interface RouteOptions {
  readonly bookId: string
  readonly initialChapter: number
  readonly prefix: string
  readonly noteMode: boolean
}

export function useWorkspaceNavigation(options: RouteOptions, reading: ReadingController, notify: (message: string) => void) {
  let intent = 0

  async function open(target: Position, updateUrl: boolean, placement?: { anchor?: string; bottom?: boolean; instant?: boolean }) {
    const generation = ++intent
    const position = await reading.navigate(target, placement)
    if (!position || intent !== generation) return
    if (updateUrl && !options.noteMode) {
      const path = `${options.prefix}/read/${encodeURIComponent(options.bookId)}/${position.chapterIndex}`
      history.replaceState({}, '', path + positionHash(position))
    }
  }

  async function openReference(reference: ReadingReference) {
    const generation = ++intent
    try {
      const target = await reading.verifyReference(reference)
      if (intent === generation) await open(target, true)
    } catch (cause) {
      if (intent === generation) notify(cause instanceof Error ? cause.message : '原文引用无法定位')
    }
  }

  function restore() {
    const chapter = reading.current.value?.position.chapterIndex ?? options.initialChapter
    void open(positionFromHash(location.hash, chapter), false)
  }

  function followSource(event: MouseEvent) {
    if (event.defaultPrevented || !(event.target instanceof Element)) return
    const href = event.target.closest('a')?.getAttribute('href')
    if (!href || !/^#source=\d+:\d+$/.test(href)) return
    event.preventDefault()
    void open(positionFromHash(href, 0), true)
  }

  watch(reading.book, book => {
    if (book) document.title = book.title + ' · Gnosys'
  })
  onMounted(() => {
    window.addEventListener('hashchange', restore)
    void reading.loadBook()
    void reading.loadOutline()
    restore()
  })
  onScopeDispose(() => {
    intent++
    window.removeEventListener('hashchange', restore)
  })
  return { open, openReference, followSource }
}
