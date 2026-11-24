<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref } from 'vue'
import SettingsIcon from '../../shared/ui/SettingsIcon.vue'
import { deleteBook, importBook, listBooks, type BookSummary } from './libraryApi'

defineProps<{ prefix: string; release?: { version: string; changelog: { version: string; date: string; changes: string[] }[] } }>()
const lifetime = new AbortController()
const books = ref<BookSummary[]>([])
const loaded = ref(false)
const search = ref('')
const status = ref('')
const importing = ref(false)
const deleting = ref(new Set<string>())
const input = ref<HTMLInputElement>()
const dialog = ref<HTMLDialogElement>()
const visible = computed(() => books.value.filter(book =>
  (book.title + ' ' + book.author).toLowerCase().includes(search.value.toLowerCase())))

onMounted(async () => {
  try {
    books.value = await listBooks(lifetime.signal)
    loaded.value = true
  } catch (cause) {
    if (!lifetime.signal.aborted) status.value = cause instanceof Error ? cause.message : '书库读取失败'
  }
})
onScopeDispose(() => lifetime.abort())

async function upload() {
  const file = input.value?.files?.[0]
  if (!file || importing.value) return
  importing.value = true
  status.value = '正在导入，请稍候…'
  try {
    await importBook(file)
    location.reload()
  } catch (cause) {
    status.value = cause instanceof Error ? cause.message : '导入失败'
  } finally {
    importing.value = false
    if (input.value) input.value.value = ''
  }
}

async function remove(book: BookSummary) {
  if (deleting.value.has(book.id) || !window.confirm(`删除《${book.title}》及其本地笔记？`)) return
  deleting.value.add(book.id)
  try {
    await deleteBook(book.id)
    books.value = books.value.filter(item => item.id !== book.id)
  } catch (cause) {
    status.value = cause instanceof Error ? cause.message : '删除失败'
  } finally {
    deleting.value.delete(book.id)
  }
}

function showRelease(event: MouseEvent) {
  const selected = window.getSelection()
  const button = event.currentTarget
  if (selected && !selected.isCollapsed && button instanceof Node && button.contains(selected.anchorNode)) return
  dialog.value?.showModal()
}
</script>

<template>
  <header class="appbar">
    <a class="brand" :href="prefix + '/'" aria-label="Gnosys 书库"><svg class="brand-mark" viewBox="0 0 36 36" aria-hidden="true"><path class="page-back" d="M31 9.2c-4.2-2.2-8.4-1.5-13 2v15.4c4.6-3.5 8.8-4.2 13-2z"/><path class="page-front" d="M5 9.2c4.2-2.2 8.4-1.5 13 2v15.4c-4.6-3.5-8.8-4.2-13-2z"/><path class="book-spine" d="M18 11.2v15.4"/></svg><span class="brand-text">Gnosys</span></a>
    <span class="bar-divider"></span><span class="brand-tagline">阅读 · 理解 · 对话</span>
    <div class="bar-actions"><a class="icon-button" :href="prefix + '/settings?from=' + encodeURIComponent(prefix + '/')" aria-label="设置" title="设置"><SettingsIcon /></a></div>
  </header>
  <main class="library-shell">
    <div class="library-top"><div><h1>我的书库</h1></div><button id="import-book" class="primary" :disabled="importing" @click="input?.click()">＋ 导入书籍</button></div>
    <div class="library-tools"><label class="sr-only" for="library-search">搜索书籍、作者…</label><input id="library-search" v-model="search" type="search" placeholder="搜索书籍、作者…"><span id="book-count" class="muted">{{ visible.length }} 本书</span></div>
    <input id="book-file" ref="input" accept=".epub,.txt" type="file" hidden @change="upload">
    <div id="upload-status" role="status" class="muted">{{ status }}</div>
    <div id="book-grid" class="book-grid">
      <article v-for="book in visible" :key="book.id" class="book-card"><div class="book-card-body">
        <h2>{{ book.title }}</h2><p>{{ book.author || '作者未标注' }}</p>
        <div class="book-actions">
          <a :href="prefix + '/read/' + encodeURIComponent(book.id)">继续阅读</a>
          <button class="delete-book danger" :data-book="book.id" :disabled="deleting.has(book.id)" @click="remove(book)">删除</button>
        </div>
      </div></article>
    </div>
    <div id="library-empty" class="library-empty" :hidden="!loaded || books.length !== 0"><h2>在这里开始一本书</h2><p>导入 EPUB 或 TXT，阅读进度和笔记会保存在本机。</p></div>
    <p id="no-results" class="library-empty" :hidden="visible.length !== 0 || books.length === 0">没有匹配的书籍</p>
  </main>
  <template v-if="release">
    <button id="app-version" class="app-version" type="button" title="查看更新日志" aria-haspopup="dialog" aria-controls="changelog-dialog" @click="showRelease">{{ release.version }}</button>
    <dialog id="changelog-dialog" ref="dialog" class="changelog-dialog" aria-labelledby="changelog-title" @click.self="dialog?.close()">
      <header class="changelog-head"><h2 id="changelog-title">更新日志</h2><button id="changelog-close" class="changelog-close" type="button" aria-label="关闭更新日志" @click="dialog?.close()">×</button></header>
      <div class="changelog-list"><section v-for="entry in release.changelog" :key="entry.version + entry.date" class="changelog-entry">
        <div class="changelog-version">{{ entry.version }} <time>{{ entry.date }}</time></div>
        <ul><li v-for="change in entry.changes" :key="change">{{ change }}</li></ul>
      </section></div>
    </dialog>
  </template>
</template>
