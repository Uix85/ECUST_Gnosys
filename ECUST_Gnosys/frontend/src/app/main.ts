import { createApp, type Component } from 'vue'
import '../shared/styles/index.css'
import { installScrollIndicators } from '../shared/ui/scrollIndicators'

const root = document.querySelector<HTMLElement>('#gnosys-app')
if (!root) throw new Error('阅读器入口不存在')

function present(component: Component, element: HTMLElement, props: Record<string, unknown>) {
  const app = createApp(component, props)
  app.onUnmount(installScrollIndicators())
  app.mount(element)
}

async function mount(element: HTMLElement) {
  const { page, prefix = '', bookId, chapterIndex, noteMode } = element.dataset
  if (page === 'library') {
    const { default: LibraryPage } = await import('../pages/LibraryPage.vue')
    const release = JSON.parse(document.querySelector('#gnosys-release')?.textContent ?? 'null')
    present(LibraryPage, element, { prefix, release })
  } else if (page === 'settings') {
    const { default: SettingsPage } = await import('../pages/SettingsPage.vue')
    present(SettingsPage, element, { prefix })
  } else if (page === 'reader') {
    const initialChapter = Number(chapterIndex)
    if (!bookId || chapterIndex === undefined || !Number.isSafeInteger(initialChapter) || initialChapter < 0) {
      throw new Error('阅读器启动参数无效')
    }
    const { default: ReaderPage } = await import('../pages/ReaderPage.vue')
    present(ReaderPage, element, { bookId, initialChapter, prefix, noteMode: noteMode === 'true' })
  } else {
    throw new Error('页面启动参数无效')
  }
}

void mount(root).catch(error => {
  root.textContent = error instanceof Error ? error.message : '页面载入失败'
})
