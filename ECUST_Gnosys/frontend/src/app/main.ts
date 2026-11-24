import { createApp } from 'vue'

const root = document.querySelector<HTMLElement>('#gnosys-app')
if (!root) throw new Error('阅读器入口不存在')

async function mount(element: HTMLElement) {
  const { page, prefix = '', bookId, chapterIndex, noteMode } = element.dataset
  if (page === 'library') {
    const { default: LibraryPage } = await import('../pages/LibraryPage.vue')
    const release = JSON.parse(document.querySelector('#gnosys-release')?.textContent ?? 'null')
    createApp(LibraryPage, { prefix, release }).mount(element)
  } else if (page === 'settings') {
    const { default: SettingsPage } = await import('../pages/SettingsPage.vue')
    createApp(SettingsPage, { prefix }).mount(element)
  } else if (page === 'reader') {
    const initialChapter = Number(chapterIndex)
    if (!bookId || chapterIndex === undefined || !Number.isSafeInteger(initialChapter) || initialChapter < 0) {
      throw new Error('阅读器启动参数无效')
    }
    const { default: ReaderPage } = await import('../pages/ReaderPage.vue')
    createApp(ReaderPage, { bookId, initialChapter, prefix, noteMode: noteMode === 'true' }).mount(element)
  } else {
    throw new Error('页面启动参数无效')
  }
}

void mount(root).catch(error => {
  root.textContent = error instanceof Error ? error.message : '页面载入失败'
})
