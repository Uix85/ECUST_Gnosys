<!-- 职责：显示书库、导入和删除操作以及版本更新日志。 -->
<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref } from 'vue'  // 注：引入此文件依赖的模块 vue
import SettingsIcon from '../../shared/ui/SettingsIcon.vue'  // 注：引入此文件依赖的模块 ../../shared/ui/SettingsIcon.vue
import { deleteBook, importBook, listBooks, type BookSummary } from './libraryApi'  // 注：引入此文件依赖的模块 ./libraryApi

defineProps<{ release?: { version: string; changelog: { version: string; date: string; changes: string[] }[] } }>()  // 注：将「defineProps」传入当前表达式
const lifetime = new AbortController()  // 注：初始化「lifetime」
const books = ref<BookSummary[]>([])  // 注：初始化「books」
const loaded = ref(false)  // 注：初始化「loaded」
const search = ref('')  // 注：初始化「搜索」
const status = ref('')  // 注：初始化「状态」
const importing = ref(false)  // 注：初始化「importing」
const deleting = ref(new Set<string>())  // 注：初始化「deleting」
const input = ref<HTMLInputElement>()  // 注：初始化「输入项」
const dialog = ref<HTMLDialogElement>()  // 注：初始化「dialog」
const visible = computed(() => books.value.filter(book =>  // 注：初始化「可见项」
  (book.title + ' ' + book.author).toLowerCase().includes(search.value.toLowerCase())))  // 注：续写多行表达式或类型定义

onMounted(async () => {  // 注：调用 onMounted 处理当前步骤
  try {  // 注：执行可能失败的操作，由后面的异常分支处理
    books.value = await listBooks(lifetime.signal)  // 注：更新「books」
    loaded.value = true  // 注：更新「loaded」
  } catch (cause) {  // 注：处理前一步抛出的异常
    if (!lifetime.signal.aborted) status.value = cause instanceof Error ? cause.message : '书库读取失败'  // 注：依据此条件决定是否执行相关操作
  }  // 注：结束当前语法块、列表或调用
})  // 注：结束当前语法块、列表或调用
onScopeDispose(() => lifetime.abort())  // 注：登记组件作用域销毁时的资源清理

async function upload() {  // 注：声明负责upload的异步函数
  const file = input.value?.files?.[0]  // 注：初始化「file」
  if (!file || importing.value) return  // 注：条件满足时提前返回，跳过后续操作
  importing.value = true  // 注：更新「importing」
  status.value = '正在导入，请稍候…'  // 注：更新「状态」
  try {  // 注：执行可能失败的操作，由后面的异常分支处理
    await importBook(file)  // 注：等待 importBook 处理当前步骤
    location.reload()  // 注：调用 location.reload 处理当前步骤
  } catch (cause) {  // 注：处理前一步抛出的异常
    status.value = cause instanceof Error ? cause.message : '导入失败'  // 注：更新「状态」
  } finally {  // 注：在成功和失败后都执行清理
    importing.value = false  // 注：更新「importing」
    if (input.value) input.value.value = ''  // 注：依据此条件决定是否执行相关操作
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

async function remove(book: BookSummary) {  // 注：声明负责移除的异步函数
  if (deleting.value.has(book.id) || !window.confirm(`删除《${book.title}》及其本地笔记？`)) return  // 注：条件满足时提前返回，跳过后续操作
  deleting.value.add(book.id)  // 注：调用 deleting.value.add 处理当前步骤
  try {  // 注：执行可能失败的操作，由后面的异常分支处理
    await deleteBook(book.id)  // 注：等待 deleteBook 处理当前步骤
    books.value = books.value.filter(item => item.id !== book.id)  // 注：更新「books」
  } catch (cause) {  // 注：处理前一步抛出的异常
    status.value = cause instanceof Error ? cause.message : '删除失败'  // 注：更新「状态」
  } finally {  // 注：在成功和失败后都执行清理
    deleting.value.delete(book.id)  // 注：调用 deleting.value.delete 处理当前步骤
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

function showRelease(event: MouseEvent) {  // 注：声明负责显示版本信息的函数
  const selected = window.getSelection()  // 注：初始化「selected」
  const button = event.currentTarget  // 注：初始化「button」
  if (selected && !selected.isCollapsed && button instanceof Node && button.contains(selected.anchorNode)) return  // 注：条件满足时提前返回，跳过后续操作
  dialog.value?.showModal()  // 注：调用 dialog.value?.showModal 处理当前步骤
}  // 注：结束当前语法块、列表或调用
</script>

<!--
模板逐行注释。T001 对应下方 <template>，空行占用行号。
T001  进入或结束由 Vue 编译的组件模板
T002  放置 header（appbar） 节点
T003  a（brand），显示「Gnosys」
T004  span（bar-divider），显示「阅读 · 理解 · 对话」
T005  放置 div（bar-actions） 节点
T006  关闭 header 元素，结束该结构的内容
T007  放置 main（library-shell） 节点
T008  div（library-top），绑定 click → input?.click()，动态设置 disabled，显示「我的书库」
T009  div（library-tools），双向绑定输入，显示「搜索书籍、作者…」，插入当前页面或组件数据
T010  input（book-file），绑定 change → upload
T011  div（upload-status），插入当前页面或组件数据
T012  放置 div（book-grid） 节点
T013  article（book-card），逐项生成，动态设置 key
T014  h2，插入当前页面或组件数据
T015  放置 div（book-actions） 节点
T016  a，动态设置 href，显示「继续阅读」
T017  button（delete-book danger），绑定 click → remove(book)，动态设置 data-book、disabled，显示「删除」
T018  关闭 div 元素，结束该结构的内容
T019  关闭 div 元素，结束该结构的内容
T020  关闭 div 元素，结束该结构的内容
T021  div（library-empty），动态设置 hidden，显示「在这里开始一本书」
T022  p（no-results），动态设置 hidden，显示「没有匹配的书籍」
T023  关闭 main 元素，结束该结构的内容
T024  template，按条件切换
T025  button（app-version），绑定 click → showRelease，插入当前页面或组件数据
T026  dialog（changelog-dialog），绑定 click.self → dialog?.close()
T027  header（changelog-head），绑定 click → dialog?.close()，显示「更新日志」
T028  div（changelog-list），逐项生成，动态设置 key
T029  div（changelog-version），插入当前页面或组件数据
T030  ul，逐项生成，动态设置 key，插入当前页面或组件数据
T031  关闭 section 元素，结束该结构的内容
T032  关闭 dialog 元素，结束该结构的内容
T033  进入或结束由 Vue 编译的组件模板
T034  进入或结束由 Vue 编译的组件模板
-->
<template>
  <header class="appbar">
    <a class="brand" href="/" aria-label="Gnosys 书库"><svg class="brand-mark" viewBox="0 0 36 36" aria-hidden="true"><path class="page-back" d="M31 9.2c-4.2-2.2-8.4-1.5-13 2v15.4c4.6-3.5 8.8-4.2 13-2z"/><path class="page-front" d="M5 9.2c4.2-2.2 8.4-1.5 13 2v15.4c-4.6-3.5-8.8-4.2-13-2z"/><path class="book-spine" d="M18 11.2v15.4"/></svg><span class="brand-text">Gnosys</span></a>
    <span class="bar-divider"></span><span class="brand-tagline">阅读 · 理解 · 对话</span>
    <div class="bar-actions"><a class="icon-button" href="/settings" aria-label="设置" title="设置"><SettingsIcon /></a></div>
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
          <a :href="'/read/' + encodeURIComponent(book.id)">继续阅读</a>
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
