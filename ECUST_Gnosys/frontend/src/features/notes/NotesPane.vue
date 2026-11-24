<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, shallowRef, watch } from 'vue'
import type { NoteLocator } from '../../entities/notes'
import { downloadMarkdown } from '../../shared/content/download'
import MarkdownContent from '../../shared/content/MarkdownContent.vue'
import { notesApi } from './notesApi'
import type { NotesController } from './useNotes'

const props = defineProps<{
  bookId: string
  label: string
  model: NotesController
  specType: string
}>()
const emit = defineEmits<{
  open: [locator: NoteLocator]
  generate: [locator: NoteLocator]
  saved: [locator: NoteLocator]
  'update:specType': [value: string]
}>()
const { note, draft, editing, saving, status, listVersion } = props.model
const api = notesApi(props.bookId)
const editor = ref<HTMLTextAreaElement>()
const listOpen = ref(false)
const listError = ref('')
const listLoading = ref(false)
const entries = shallowRef<Awaited<ReturnType<typeof api.list>>>()
let listRead: AbortController | undefined

function splitParagraph(text: string) {
  const short: string[] = []
  const body: string[] = []
  let inShort = false
  for (const line of text.split(/\r?\n/)) {
    if (/^##\s*简短解释\s*$/.test(line.trim())) {
      inShort = true
      continue
    }
    if (inShort && /^##\s+/.test(line.trim())) inShort = false
    if (inShort) short.push(line)
    else body.push(line)
  }
  return { short: short.join('\n').trim(), body: body.join('\n').trim() }
}

const preview = computed(() => {
  const text = editing.value ? (note.value?.content ?? '') : draft.value
  return note.value?.layer === 'L3' ? splitParagraph(text).body : text
})

function labelFor(entry: NonNullable<typeof entries.value>['notes'][number]) {
  const parts = entry.layer === 'L3' ? splitParagraph(entry.content) : undefined
  const value = entry.target.term || parts?.short || parts?.body || entry.content || entry.key
  return (entry.layer === 'chat' ? '对话摘记' : entry.layer) + ' · ' + (value.split(/\r?\n/).find(Boolean) || entry.key).slice(0, 45)
}

async function loadList() {
  listRead?.abort()
  const controller = new AbortController()
  listRead = controller
  listError.value = ''
  listLoading.value = true
  try {
    const result = await api.list(controller.signal)
    if (!controller.signal.aborted) entries.value = result
  } catch (cause) {
    if (!controller.signal.aborted) listError.value = cause instanceof Error ? cause.message : '读取笔记列表失败'
  } finally {
    if (listRead === controller) listLoading.value = false
  }
}

function toggleList() {
  listOpen.value = !listOpen.value
  if (listOpen.value && !entries.value) void loadList()
}

watch(listVersion, () => {
  entries.value = undefined
  if (listOpen.value) void loadList()
})
onScopeDispose(() => listRead?.abort())

async function edit() {
  props.model.edit()
  await nextTick()
  editor.value?.focus()
}

async function save() {
  const saved = await props.model.save()
  if (saved) emit('saved', saved)
}
</script>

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
