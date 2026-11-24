<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { paragraphTarget, sameNote, type NoteLocator, type NotesLayer } from '../../entities/notes'
import type { ParagraphReference } from '../../entities/source'
import { RunsPane, useRuns, type RunRequest } from '../../features/agent-runs'
import { ChatPane, useChat } from '../../features/chat'
import { NotesPane, useNotes } from '../../features/notes'
import { ReadingPreferences } from '../../features/preferences'
import { ChapterView, NavigationPane, outlineReference, useReading } from '../../features/reading'
import { HttpError, isRecord } from '../../shared/api/http'
import SettingsIcon from '../../shared/ui/SettingsIcon.vue'
import TextEntryDialog from '../../shared/ui/TextEntryDialog.vue'
import { useToast } from '../../shared/ui/useToast'
import SidebarHandle from './SidebarHandle.vue'
import InspectorTabs from './InspectorTabs.vue'
import { useWorkspaceLayout } from './useWorkspaceLayout'
import { useWorkspaceNavigation } from './useWorkspaceNavigation'

const props = defineProps<{ bookId: string; initialChapter: number; prefix: string; noteMode: boolean }>()
const toast = useToast()
const { message } = toast
const reading = useReading(props.bookId, toast.show)
const { current, outline, book, loading, error, outlineError, visiblePosition, observe, bookmark, refreshChapter } = reading
const { open, openReference, followSource } = useWorkspaceNavigation(props, reading, toast.show)
const notes = useNotes(props.bookId, toast.show)
const chat = useChat(props.bookId, toast.show)
const mentions = computed(() => outline.value.map(outlineReference))
const layout = useWorkspaceLayout(props.noteMode)
const { showOutline, showInspector, semantic, dragging, min, max, adjustable, widths, style } = layout
const preferences = ref({ size: '18', line: '1.9' })
const semanticLabel = computed(() => '段落旁注：' + (semantic.value ? '开' : '关'))
const runs = useRuns(props.bookId, toast.show, targets => {
  const chapter = current.value?.chapter.chapter_idx
  if (targets.some(item => item.layer === 'L3' && item.target.chapter_idx === chapter)) void refreshChapter(chapter)
  const currentNote = notes.note.value
  if (currentNote && targets.some(item => sameNote(item, currentNote))) notes.refresh(currentNote)
})
const specType = ref('general')
const panel = ref<'note' | 'chat' | 'runs'>('chat')
const termDialog = ref<InstanceType<typeof TextEntryDialog>>()
const noteLabel = computed(() => {
  const currentNote = notes.note.value
  if (!currentNote) return ''
  if (currentNote.layer === 'L1') return book.value?.title ?? ''
  if (currentNote.layer === 'chat') return '对话摘记'
  const target = currentNote.target
  const title = outline.value.find(item => item.id === 'c' + target.chapter_idx)?.title ?? ''
  return title + (target.paragraph_index === undefined ? '' : ' · 段落 ' + (target.paragraph_index + 1)) +
    (target.term ? ' · ' + target.term : '')
})

async function openNote(locator: NoteLocator) {
  if (await notes.open(locator)) {
    panel.value = 'note'
    showInspector.value = true
    return true
  }
  return false
}

async function openLayer(layer: NotesLayer) {
  if (layer === 'L1') return openNote({ layer, target: {} })
  if (layer === 'L2' && current.value) return openNote({ layer, target: { chapter_idx: current.value.chapter.chapter_idx } })
  const source = visiblePosition.value
  if (!source) return
  if (layer === 'L3') return openNote({ layer, target: paragraphTarget(source) })
  if (layer === 'L4') {
    const term = await termDialog.value?.ask({ label: '输入当前位置要解释的术语' })
    if (term?.trim()) return openNote({ layer, target: { ...paragraphTarget(source), term: term.trim() } })
  }
}

function choosePanel(next: 'chat' | 'note' | 'runs') {
  if (next === 'chat' && panel.value !== 'chat') chat.showList()
  panel.value = next
  showInspector.value = true
  if (next === 'note' && !notes.note.value) void openLayer('L1')
  if (next === 'runs') void runs.refresh()
}

async function generate(input: Omit<RunRequest, 'spec_type'>) {
  const prior = notes.note.value
  try {
    const result = await runs.start({ ...input, spec_type: specType.value })
    if (!result) return
    panel.value = 'runs'
    showInspector.value = true
    if (input.layer === 'L4' && result.normalizedTarget && prior && notes.note.value === prior &&
        sameNote(prior, { layer: 'L4', target: input.target ?? {} })) {
      void notes.open({ layer: 'L4', target: result.normalizedTarget }, true)
    }
  } catch (cause) {
    if (input.layer === 'L4' && cause instanceof HttpError && isRecord(cause.details) &&
        cause.details.action === 'confirm' && Array.isArray(cause.details.candidates)) {
      const candidates = cause.details.candidates.filter((item: unknown): item is string => typeof item === 'string')
      const term = candidates.length ? await termDialog.value?.ask({
        label: '确认术语', detail: cause.message, candidates, initial: candidates[0],
      }) : undefined
      if (term?.trim() && term.trim() !== input.target?.term) {
        const target = { ...input.target, term: term.trim() }
        if (await openNote({ layer: 'L4', target })) await generate({ ...input, target })
      }
      return
    }
    toast.show(cause instanceof Error ? cause.message : '任务提交失败')
  }
}

function addReferences(items: readonly ParagraphReference[]) {
  if (panel.value !== 'chat') chat.newThread()
  panel.value = 'chat'
  showInspector.value = true
  chat.addReferences(items)
}

async function explainConcept(items: readonly ParagraphReference[]) {
  if (items.length !== 1) {
    toast.show('解释概念时请只选一个段落内的术语')
    return
  }
  const target = { ...paragraphTarget(items[0]), term: items[0].quote }
  if (await openNote({ layer: 'L4', target })) await generate({ layer: 'L4', target })
}

async function saveExcerpt(message: { id: string; content: string }) {
  if (!await openNote({ layer: 'chat', target: { message_id: message.id } })) return
  notes.edit()
  notes.update(message.content)
  await notes.save()
}

function generateNote(locator: NoteLocator) {
  if (notes.dirty.value) {
    toast.show('请先保存当前笔记，再生成 AI 候选稿')
    return
  }
  if (locator.layer === 'chat') return
  if (locator.layer === 'L3') void generate({ layer: 'L3', paragraph_ref: locator.target, mode: 'overwrite' })
  else void generate({ layer: locator.layer, target: locator.target })
}
const bookmarkRevision = ref(0)
const routeBack = () => location.pathname + location.search + location.hash
async function addBookmark() {
  if (await bookmark()) bookmarkRevision.value++
}

onMounted(() => {
  void chat.init(!props.noteMode)
  if (props.noteMode) choosePanel('note')
})
</script>

<template>
  <div class="workspace" :class="{ 'no-navigation': !showOutline, 'no-inspector': !showInspector, 'hide-semantic': !semantic, 'panel-resizing': dragging }"
       :style="{ ...style, '--reading-size': preferences.size + 'px', '--reading-line': preferences.line }" @click="followSource">
    <aside id="function-board" class="function-board" aria-label="阅读功能区">
      <div class="function-top">
        <a class="icon-button rail-button" :href="prefix + '/'" aria-label="返回书库" title="返回书库"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5"/><path d="M11 18l-6-6 6-6"/></svg></a>
        <button id="toggle-nav" class="icon-button rail-button" aria-controls="navigation" :aria-expanded="showOutline" aria-label="左侧栏" title="左侧栏" @click="showOutline = !showOutline">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>
        </button>
        <button id="toggle-panel" class="icon-button rail-button" aria-controls="inspector" :aria-expanded="showInspector" aria-label="右侧栏" title="右侧栏" @click="showInspector = !showInspector"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/></svg></button>
      </div>
      <div class="function-divider"></div>
      <div class="function-nav">
        <button id="add-bookmark" class="icon-button rail-button" aria-label="添加书签" title="添加书签" @click="addBookmark"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg></button>
        <button id="generate-semantic" class="icon-button rail-button" aria-label="生成语义层" title="生成语义层"
                :disabled="!current" @click="current && generate({ layer: 'L3', chapter_idx: current.chapter.chapter_idx, mode: 'fill_missing' })"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7L12 3z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/></svg></button>
        <button id="toggle-semantic-rail" class="icon-button rail-button" :aria-label="semanticLabel" :title="semanticLabel" :aria-pressed="semantic"
                @click="semantic = !semantic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 8h8M8 12h6"/></svg></button>
      </div>
      <div class="function-divider rail-settings-divider"></div>
      <a class="icon-button rail-button" :href="prefix + '/settings?from=' + encodeURIComponent(routeBack())" aria-label="设置" title="设置"><SettingsIcon /></a>
    </aside>
    <NavigationPane :book-id="bookId" :outline="outline" :position="visiblePosition ?? current?.position"
                    :chapter-index="current?.chapter.chapter_idx" :chapter-count="current?.chapter.total ?? 0"
                    :error="outlineError" :bookmark-revision="bookmarkRevision" @navigate="(position, instant) => open(position, true, { instant })">
      <template #resize><SidebarHandle side="nav" :width="widths.nav" :min="min" :max="max" :adjustable="adjustable"
                                      @drag="dragging = $event" @width="(value, persist) => layout.width('nav', value, persist)" /></template>
    </NavigationPane>
    <ChapterView :book-id="bookId" :chapter="current?.chapter" :position="current?.position"
                 :navigation-id="current?.navigationId" :loading="loading" :error="error"
                 :anchor="current?.anchor" :bottom="current?.bottom" :instant="current?.instant" :anchor-map="book?.anchorMap" @visible="observe"
                 @semantic="openNote({ layer: 'L3', target: paragraphTarget($event) })"
                 @generate="generate({ layer: 'L3', paragraph_ref: paragraphTarget($event) })"
                 @chat="addReferences" @concept="explainConcept" @navigate="(position, anchor) => open(position, true, { anchor })"
                 @edge="(position, bottom) => open(position, true, { bottom })">
      <template #preferences><ReadingPreferences @change="preferences = $event" /></template>
    </ChapterView>
    <aside id="inspector" class="inspector" aria-label="Agent 与阅读笔记">
      <InspectorTabs :panel="panel" :layer="notes.note.value?.layer ?? 'L1'" @panel="choosePanel" @layer="openLayer" />
      <ChatPane :hidden="panel !== 'chat'" :model="chat" :outline="mentions"
                @navigate="open($event, true)" @visit="openReference" @save="saveExcerpt" />
      <NotesPane :hidden="panel !== 'note'" :book-id="bookId" :label="noteLabel" :model="notes" v-model:spec-type="specType"
                 @open="openNote" @generate="generateNote" @saved="$event.layer === 'L3' && refreshChapter($event.target.chapter_idx)" />
      <RunsPane :hidden="panel !== 'runs'" :model="runs" @navigate="open($event, true)" />
      <SidebarHandle side="inspector" :width="widths.inspector" :min="min" :max="max" :adjustable="adjustable"
                     @drag="dragging = $event" @width="(value, persist) => layout.width('inspector', value, persist)" />
    </aside>
  </div>
  <div id="toast" role="status" :hidden="!message">{{ message }}</div>
  <TextEntryDialog ref="termDialog" />
</template>
