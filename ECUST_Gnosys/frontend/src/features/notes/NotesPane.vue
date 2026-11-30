<!-- 职责：显示笔记层级、预览和编辑器，提供保存、放弃和生成操作。 -->
<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, shallowRef, watch } from 'vue'  // 注：引入此文件依赖的模块 vue
import type { NoteLocator } from '../../entities/notes'  // 注：类型检查时引入 ../../entities/notes
import { downloadMarkdown } from '../../shared/content/download'  // 注：引入此文件依赖的模块 ../../shared/content/download
import MarkdownContent from '../../shared/content/MarkdownContent.vue'  // 注：引入此文件依赖的模块 ../../shared/content/MarkdownContent.vue
import { notesApi } from './notesApi'  // 注：引入此文件依赖的模块 ./notesApi
import type { NotesController } from './useNotes'  // 注：类型检查时引入 ./useNotes

const props = defineProps<{  // 注：声明组件输入，数据由使用此组件的父层传入
  bookId: string  // 注：提供字段「书籍标识」
  label: string  // 注：提供字段「标签」
  model: NotesController  // 注：提供字段「模型」
  specType: string  // 注：提供字段「specType」
}>()  // 注：续写多行表达式或类型定义
const emit = defineEmits<{  // 注：声明组件向父层报告的事件及载荷
  open: [locator: NoteLocator]  // 注：提供字段「打开」
  generate: [locator: NoteLocator]  // 注：提供字段「生成」
  saved: [locator: NoteLocator]  // 注：提供字段「保存结果」
  'update:specType': [value: string]  // 注：续写多行表达式或类型定义
}>()  // 注：续写多行表达式或类型定义
const { note, draft, editing, saving, status, listVersion } = props.model  // 注：从现有数据或控制器取出本处需要的字段
const api = notesApi(props.bookId)  // 注：初始化「功能接口」
const editor = ref<HTMLTextAreaElement>()  // 注：初始化「编辑器」
const listOpen = ref(false)  // 注：初始化「列表打开」
const listError = ref('')  // 注：初始化「列表错误」
const listLoading = ref(false)  // 注：初始化「列表加载状态」
const entries = shallowRef<Awaited<ReturnType<typeof api.list>>>()  // 注：以浅响应式引用保存状态，替换整体时通知视图
let listRead: AbortController | undefined  // 注：预留「listRead」供后续流程更新

function splitParagraph(text: string) {  // 注：声明负责splitParagraph的函数
  const short: string[] = []  // 注：初始化「short」
  const body: string[] = []  // 注：初始化「请求体」
  let inShort = false  // 注：初始化「inShort」
  for (const line of text.split(/\r?\n/)) {  // 注：依次处理集合中的条目
    if (/^##\s*简短解释\s*$/.test(line.trim())) {  // 注：依据此条件决定是否执行相关操作
      inShort = true  // 注：更新「inShort」
      continue  // 注：跳过当前条目，继续检查后续条目
    }  // 注：结束当前语法块、列表或调用
    if (inShort && /^##\s+/.test(line.trim())) inShort = false  // 注：依据此条件决定是否执行相关操作
    if (inShort) short.push(line)  // 注：依据此条件决定是否执行相关操作
    else body.push(line)  // 注：进入前述条件未满足时的分支
  }  // 注：结束当前语法块、列表或调用
  return { short: short.join('\n').trim(), body: body.join('\n').trim() }  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

const preview = computed(() => {  // 注：初始化「preview」
  const text = editing.value ? (note.value?.content ?? '') : draft.value  // 注：初始化「文本」
  return note.value?.layer === 'L3' ? splitParagraph(text).body : text  // 注：返回当前计算的结果
})  // 注：结束当前语法块、列表或调用

function labelFor(entry: NonNullable<typeof entries.value>['notes'][number]) {  // 注：声明负责labelFor的函数
  const parts = entry.layer === 'L3' ? splitParagraph(entry.content) : undefined  // 注：初始化「parts」
  const value = entry.target.term || parts?.short || parts?.body || entry.content || entry.key  // 注：初始化「值」
  return (entry.layer === 'chat' ? '对话摘记' : entry.layer) + ' · ' + (value.split(/\r?\n/).find(Boolean) || entry.key).slice(0, 45)  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

async function loadList() {  // 注：声明负责loadList的异步函数
  listRead?.abort()  // 注：调用 listRead?.abort 处理当前步骤
  const controller = new AbortController()  // 注：创建本次请求独立的取消信号
  listRead = controller  // 注：更新「listRead」
  listError.value = ''  // 注：更新「列表错误」
  listLoading.value = true  // 注：更新「列表加载状态」
  try {  // 注：执行可能失败的操作，由后面的异常分支处理
    const result = await api.list(controller.signal)  // 注：等待「结果」的异步结果
    if (!controller.signal.aborted) entries.value = result  // 注：检查请求是否仍有效，过滤已取消操作
  } catch (cause) {  // 注：处理前一步抛出的异常
    if (!controller.signal.aborted) listError.value = cause instanceof Error ? cause.message : '读取笔记列表失败'  // 注：检查请求是否仍有效，过滤已取消操作
  } finally {  // 注：在成功和失败后都执行清理
    if (listRead === controller) listLoading.value = false  // 注：依据此条件决定是否执行相关操作
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

function toggleList() {  // 注：声明负责切换列表的函数
  listOpen.value = !listOpen.value  // 注：更新「列表打开」
  if (listOpen.value && !entries.value) void loadList()  // 注：依据此条件决定是否执行相关操作
}  // 注：结束当前语法块、列表或调用

watch(listVersion, () => {  // 注：调用 watch 处理当前步骤
  entries.value = undefined  // 注：更新「条目列表」
  if (listOpen.value) void loadList()  // 注：依据此条件决定是否执行相关操作
})  // 注：结束当前语法块、列表或调用
onScopeDispose(() => listRead?.abort())  // 注：登记组件作用域销毁时的资源清理

async function edit() {  // 注：声明负责进入编辑模式的异步函数
  props.model.edit()  // 注：调用 props.model.edit 处理当前步骤
  await nextTick()  // 注：等待 Vue 应用当前响应式更新后再访问 DOM
  editor.value?.focus()  // 注：调用 editor.value?.focus 处理当前步骤
}  // 注：结束当前语法块、列表或调用

async function save() {  // 注：声明负责保存的异步函数
  const saved = await props.model.save()  // 注：等待「保存结果」的异步结果
  if (saved) emit('saved', saved)  // 注：依据此条件决定是否执行相关操作
}  // 注：结束当前语法块、列表或调用
</script>

<!--
模板逐行注释。T001 对应下方 <template>，空行占用行号。
T001  进入或结束由 Vue 编译的组件模板
T002  放置 section（note-panel） 节点
T003  放置 div（note-controls） 节点
T004  label（agent-spec），绑定 change → emit('update:specType', ($event.target as…，动态设置 value，显示「规范」
T005  button（generate-note），绑定 click → note && emit('generate', note)，动态设置 disabled，显示「AI 生成」
T006  button（note-list-toggle），绑定 click → toggleList，显示「笔记列表」
T007  关闭 div 元素，结束该结构的内容
T008  div（note-list），动态设置 hidden、aria-busy
T009  p，按条件切换，插入当前页面或组件数据
T010  p（muted），按条件切换，显示「正在载入笔记…」
T011  template，按条件切换
T012  button，逐项生成，绑定 click → emit('open', item)，动态设置 key，插入当前页面或组件数据
T013  details，逐项生成，动态设置 key、text，插入当前页面或组件数据
T014  p（muted），按条件切换，显示「尚无笔记」
T015  进入或结束由 Vue 编译的组件模板
T016  关闭 div 元素，结束该结构的内容
T017  放置 div（note-controls note-actions） 节点
T018  div（note-target），动态设置 title，插入当前页面或组件数据
T019  button（edit-note），绑定 click → edit，动态设置 hidden、disabled，显示「编辑」
T020  button（save-note），绑定 click → save，动态设置 hidden、disabled，显示「保存」
T021  button（cancel-note），绑定 click → model.cancel，动态设置 hidden，显示「取消」
T022  button（export-note），绑定 click → downloadMarkdown(draft, (note?.key || '笔记…，显示「导出 Markdown」
T023  span（note-save-state），插入当前页面或组件数据
T024  关闭 div 元素，结束该结构的内容
T025  label（sr-only），显示「笔记 Markdown」
T026  textarea（note-editor），绑定 input → model.update(($event.target as HTMLTextAr…，动态设置 hidden、value
T027  MarkdownContent（note-preview），动态设置 hidden、text
T028  关闭 section 元素，结束该结构的内容
T029  进入或结束由 Vue 编译的组件模板
-->
<template>
  <section id="note-panel" class="panel" role="tabpanel" aria-label="四层阅读笔记">
    <div class="note-controls">
      <label>规范 <select id="agent-spec" :value="specType" @change="emit('update:specType', ($event.target as HTMLSelectElement).value)"><option value="general">通用规范</option><option value="hegel_helin">黑格尔贺麟译本</option></select></label>
      <button id="generate-note" class="primary" :disabled="!note || note.layer === 'chat'" @click="note && emit('generate', note)">AI 生成</button>
      <button id="note-list-toggle" @click="toggleList">笔记列表</button>
    </div>
    <div id="note-list" :hidden="!listOpen" :aria-busy="listLoading">
      <p v-if="listError" role="alert">载入失败：{{ listError }}</p>
      <p v-else-if="listLoading" class="muted">正在载入笔记…</p>
      <template v-else-if="entries">
        <button v-for="item in entries.notes" :key="item.key" @click="emit('open', item)">{{ labelFor(item) }}</button>
        <details v-for="item in entries.concepts" :key="item.term"><summary>原有概念 · {{ item.term }}</summary><MarkdownContent :text="item.content" /></details>
        <p v-if="!entries.notes.length && !entries.concepts.length" class="muted">尚无笔记</p>
      </template>
    </div>
    <div class="note-controls note-actions">
      <div id="note-target" class="note-target" :title="label">{{ label }}</div>
      <button id="edit-note" :hidden="editing" :disabled="!note" @click="edit">编辑</button>
      <button id="save-note" class="primary" :hidden="!editing" :disabled="saving" @click="save">保存</button>
      <button id="cancel-note" :hidden="!editing" @click="model.cancel">取消</button>
      <button id="export-note" @click="downloadMarkdown(draft, (note?.key || '笔记') + '.md')">导出 Markdown</button>
      <span id="note-save-state" role="status">{{ status }}</span>
    </div>
    <label class="sr-only" for="note-editor">笔记 Markdown</label>
    <textarea id="note-editor" ref="editor" :hidden="!editing" spellcheck="false" :value="draft" @input="model.update(($event.target as HTMLTextAreaElement).value)" />
    <MarkdownContent id="note-preview" class="note-preview" :hidden="editing" :text="preview" />
  </section>
</template>
