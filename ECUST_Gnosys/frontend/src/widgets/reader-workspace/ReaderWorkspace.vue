<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref } from 'vue'
import { paragraphTarget, sameNote, type NoteLocator, type NotesLayer } from '../../entities/notes'
import { positionFromHash, positionHash, type Position } from '../../entities/source'
import { RunsPane, useRuns, type RunRequest } from '../../features/agent-runs'
import { NotesPane, useNotes } from '../../features/notes'
import { ChapterView, NavigationPane, useReading } from '../../features/reading'
import SettingsIcon from '../../shared/ui/SettingsIcon.vue'
import { useToast } from '../../shared/ui/useToast'

const props = defineProps<{ bookId: string; initialChapter: number; prefix: string; noteMode: boolean }>()
const toast = useToast()
const { message } = toast
const { current, outline, book, loading, error, outlineError, visiblePosition,
  loadBook, loadOutline, navigate, observe, bookmark, refreshChapter } = useReading(props.bookId, toast.show)
const notes = useNotes(props.bookId, toast.show)
const runs = useRuns(props.bookId, toast.show, targets => {
  const chapter = current.value?.chapter.chapter_idx
  if (targets.some(item => item.layer === 'L3' && item.target.chapter_idx === chapter)) void refreshChapter(chapter)
  const currentNote = notes.note.value
  if (currentNote && targets.some(item => sameNote(item, currentNote))) notes.refresh(currentNote)
})
const specType = ref('general')
const panel = ref<'note' | 'chat' | 'runs'>('chat')
const layers = [{ label: '全书层', id: 'L1' }, { label: '章节层', id: 'L2' }, { label: '语义层', id: 'L3' }, { label: '概念层', id: 'L4' }] as const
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
  if (await notes.open(locator)) panel.value = 'note'
}

function openLayer(layer: NotesLayer) {
  if (layer === 'L1') return openNote({ layer, target: {} })
  if (layer === 'L2' && current.value) return openNote({ layer, target: { chapter_idx: current.value.chapter.chapter_idx } })
  const source = visiblePosition.value
  if (!source) return
  if (layer === 'L3') return openNote({ layer, target: paragraphTarget(source) })
  if (layer === 'L4') {
    const term = window.prompt('输入当前位置要解释的术语')
    if (term?.trim()) return openNote({ layer, target: { ...paragraphTarget(source), term: term.trim() } })
  }
}

function chooseNotes() {
  panel.value = 'note'
  if (!notes.note.value) void openLayer('L1')
}

function chooseRuns() {
  panel.value = 'runs'
  showInspector.value = true
  void runs.refresh()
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
    toast.show(cause instanceof Error ? cause.message : '任务提交失败')
  }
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
const narrow = window.matchMedia('(max-width: 800px)')
const showOutline = ref(!narrow.matches)
const showInspector = ref(!narrow.matches || props.noteMode)
const updateLayout = () => {
  showOutline.value = !narrow.matches
  showInspector.value = !narrow.matches
}
narrow.addEventListener('change', updateLayout)
const routeBack = () => location.pathname + location.search + location.hash
async function addBookmark() {
  if (await bookmark()) bookmarkRevision.value++
}

async function open(target: Position, updateUrl: boolean) {
  const position = await navigate(target)
  if (!position) return
  if (updateUrl && !props.noteMode) history.replaceState({}, '', `${props.prefix}/read/${encodeURIComponent(props.bookId)}/${position.chapterIndex}${positionHash(position)}`)
  document.title = `${current.value?.chapter.title ?? '阅读器'} · Gnosys`
}

function restore() {
  const chapter = current.value?.position.chapterIndex ?? props.initialChapter
  void open(positionFromHash(location.hash, chapter), false)
}

onMounted(() => {
  window.addEventListener('hashchange', restore)
  void loadBook()
  void loadOutline()
  restore()
  if (props.noteMode) chooseNotes()
})
onScopeDispose(() => {
  narrow.removeEventListener('change', updateLayout)
  window.removeEventListener('hashchange', restore)
})
</script>

<template>
  <div class="workspace" :class="{ 'no-navigation': !showOutline, 'no-inspector': !showInspector }">
    <aside class="function-board" aria-label="阅读功能区">
      <div class="function-top">
        <a class="icon-button rail-button" :href="prefix + '/'" aria-label="返回书库" title="返回书库"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5"/><path d="M11 18l-6-6 6-6"/></svg></a>
        <button class="icon-button rail-button" aria-controls="navigation" :aria-expanded="showOutline" aria-label="左侧栏" title="左侧栏" @click="showOutline = !showOutline">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>
        </button>
        <button id="toggle-panel" class="icon-button rail-button" aria-controls="inspector" :aria-expanded="showInspector" aria-label="右侧栏" title="右侧栏" @click="showInspector = !showInspector"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/></svg></button>
      </div>
      <div class="function-divider"></div>
      <div class="function-nav">
        <button id="add-bookmark" class="icon-button rail-button" aria-label="添加书签" title="添加书签" @click="addBookmark"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg></button>
        <button id="generate-semantic" class="icon-button rail-button" aria-label="生成语义层" title="生成语义层"
                :disabled="!current" @click="current && generate({ layer: 'L3', chapter_idx: current.chapter.chapter_idx, mode: 'fill_missing' })"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7L12 3z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/></svg></button>
      </div>
      <div class="function-divider rail-settings-divider"></div>
      <a class="icon-button rail-button" :href="prefix + '/settings?from=' + encodeURIComponent(routeBack())" aria-label="设置" title="设置"><SettingsIcon /></a>
    </aside>
    <NavigationPane :book-id="bookId" :outline="outline" :position="visiblePosition ?? current?.position"
                    :chapter-index="current?.chapter.chapter_idx" :chapter-count="current?.chapter.total ?? 0"
                    :error="outlineError" :bookmark-revision="bookmarkRevision" @navigate="open($event, true)" />
    <ChapterView :book-id="bookId" :chapter="current?.chapter" :position="current?.position"
                 :navigation-id="current?.navigationId" :loading="loading" :error="error" @visible="observe"
                 @semantic="showInspector = true; openNote({ layer: 'L3', target: paragraphTarget($event) })"
                 @generate="generate({ layer: 'L3', paragraph_ref: paragraphTarget($event) })" />
    <aside id="inspector" class="inspector" aria-label="Agent 与阅读笔记">
      <div class="tabbar" role="tablist" aria-label="辅助阅读面板">
        <button role="tab" data-panel="chat" :aria-selected="panel === 'chat'" @click="panel = 'chat'">对话</button>
        <div class="tab-dropdown">
          <button role="tab" data-panel="note" :aria-selected="panel === 'note'" @click="chooseNotes">四层笔记</button>
          <div class="layer-menu" role="menu" aria-label="笔记层级">
            <button v-for="layer in layers" :key="layer.id" type="button" role="menuitem" :data-note-layer="layer.id"
                    :aria-selected="(notes.note.value?.layer ?? 'L1') === layer.id" @click="openLayer(layer.id)">{{ layer.label }}</button>
          </div>
        </div>
        <button role="tab" data-panel="runs" :aria-selected="panel === 'runs'" @click="chooseRuns">任务与待核稿</button>
      </div>
      <NotesPane :hidden="panel !== 'note'" :book-id="bookId" :label="noteLabel" :model="notes" v-model:spec-type="specType"
                 @open="openNote" @generate="generateNote" @saved="$event.layer === 'L3' && refreshChapter($event.target.chapter_idx)" />
      <RunsPane :hidden="panel !== 'runs'" :model="runs" @navigate="open($event, true)" />
    </aside>
  </div>
  <div id="toast" role="status" :hidden="!message">{{ message }}</div>
</template>
