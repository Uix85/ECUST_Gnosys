<!-- 职责：组装功能控制器，协调阅读、笔记、对话、任务和排版布局。 -->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'  // 注：引入此文件依赖的模块 vue
import { paragraphTarget, sameNote, type NoteLocator, type NotesLayer } from '../../entities/notes'  // 注：引入此文件依赖的模块 ../../entities/notes
import type { ParagraphReference } from '../../entities/source'  // 注：类型检查时引入 ../../entities/source
import { RunsPane, useRuns, type RunRequest } from '../../features/agent-runs'  // 注：引入此文件依赖的模块 ../../features/agent-runs
import { ChatPane, useChat } from '../../features/chat'  // 注：引入此文件依赖的模块 ../../features/chat
import { NotesPane, useNotes } from '../../features/notes'  // 注：引入此文件依赖的模块 ../../features/notes
import { ReadingPreferences } from '../../features/preferences'  // 注：引入此文件依赖的模块 ../../features/preferences
import { ChapterView, NavigationPane, outlineReference, useReading } from '../../features/reading'  // 注：引入此文件依赖的模块 ../../features/reading
import { HttpError, isRecord } from '../../shared/api/http'  // 注：引入此文件依赖的模块 ../../shared/api/http
import SettingsIcon from '../../shared/ui/SettingsIcon.vue'  // 注：引入此文件依赖的模块 ../../shared/ui/SettingsIcon.vue
import TextEntryDialog from '../../shared/ui/TextEntryDialog.vue'  // 注：引入此文件依赖的模块 ../../shared/ui/TextEntryDialog.vue
import { useToast } from '../../shared/ui/useToast'  // 注：引入此文件依赖的模块 ../../shared/ui/useToast
import SidebarHandle from './SidebarHandle.vue'  // 注：引入此文件依赖的模块 ./SidebarHandle.vue
import InspectorTabs from './InspectorTabs.vue'  // 注：引入此文件依赖的模块 ./InspectorTabs.vue
import { useWorkspaceLayout } from './useWorkspaceLayout'  // 注：引入此文件依赖的模块 ./useWorkspaceLayout
import { useWorkspaceNavigation } from './useWorkspaceNavigation'  // 注：引入此文件依赖的模块 ./useWorkspaceNavigation

const props = defineProps<{ bookId: string; initialChapter: number; noteMode: boolean }>()  // 注：声明组件输入，数据由使用此组件的父层传入
const toast = useToast()  // 注：初始化「提示」
const { message } = toast  // 注：从现有数据或控制器取出本处需要的字段
const reading = useReading(props.bookId, toast.show)  // 注：创建当前书的章节、目录、书签与进度控制器
const { current, outline, book, loading, error, outlineError, visiblePosition, observe, bookmark, refreshChapter } = reading  // 注：从现有数据或控制器取出本处需要的字段
const { open, openReference, followSource } = useWorkspaceNavigation(props, reading, toast.show)  // 注：从现有数据或控制器取出本处需要的字段
const notes = useNotes(props.bookId, toast.show)  // 注：创建当前书的笔记控制器
const chat = useChat(props.bookId, toast.show)  // 注：创建当前书的会话、草稿与事件流控制器
const mentions = computed(() => outline.value.map(outlineReference))  // 注：把目录节点映射成对话补全接受的引用对象
const layout = useWorkspaceLayout(props.noteMode)  // 注：按工作区模式初始化侧栏和界面布局
const { showOutline, showInspector, semantic, dragging, min, max, adjustable, widths, style } = layout  // 注：从现有数据或控制器取出本处需要的字段
const preferences = ref({ size: '18', line: '1.9' })  // 注：初始化「排版偏好」
const semanticLabel = computed(() => '段落旁注：' + (semantic.value ? '开' : '关'))  // 注：初始化「语义旁注标签」
const runs = useRuns(props.bookId, toast.show, targets => {  // 注：创建 Agent 任务控制器，并在发布时协调相关视图刷新
  const chapter = current.value?.chapter.chapter_idx  // 注：初始化「章节」
  if (targets.some(item => item.layer === 'L3' && item.target.chapter_idx === chapter)) void refreshChapter(chapter)  // 注：依据此条件决定是否执行相关操作
  const currentNote = notes.note.value  // 注：初始化「当前项笔记」
  if (currentNote && targets.some(item => sameNote(item, currentNote))) notes.refresh(currentNote)  // 注：依据此条件决定是否执行相关操作
})  // 注：结束当前语法块、列表或调用
const specType = ref('general')  // 注：初始化「specType」
const panel = ref<'note' | 'chat' | 'runs'>('chat')  // 注：初始化「面板」
const termDialog = ref<InstanceType<typeof TextEntryDialog>>()  // 注：初始化「termDialog」
const noteLabel = computed(() => {  // 注：初始化「笔记标签」
  const currentNote = notes.note.value  // 注：初始化「当前项笔记」
  if (!currentNote) return ''  // 注：条件满足时提前返回，跳过后续操作
  if (currentNote.layer === 'L1') return book.value?.title ?? ''  // 注：条件满足时提前返回，跳过后续操作
  if (currentNote.layer === 'chat') return '对话摘记'  // 注：条件满足时提前返回，跳过后续操作
  const target = currentNote.target  // 注：初始化「目标」
  const title = outline.value.find(item => item.id === 'c' + target.chapter_idx)?.title ?? ''  // 注：初始化「标题」
  return title + (target.paragraph_index === undefined ? '' : ' · 段落 ' + (target.paragraph_index + 1)) +  // 注：返回当前计算的结果
    (target.term ? ' · ' + target.term : '')  // 注：续写多行表达式或类型定义
})  // 注：结束当前语法块、列表或调用

async function openNote(locator: NoteLocator) {  // 注：请求切换当前笔记，并在成功时显示笔记面板
  if (await notes.open(locator)) {  // 注：依据此条件决定是否执行相关操作
    panel.value = 'note'  // 注：更新「面板」
    showInspector.value = true  // 注：更新「显示右栏」
    return true  // 注：返回成功标志
  }  // 注：结束当前语法块、列表或调用
  return false  // 注：返回失败或未执行标志
}  // 注：结束当前语法块、列表或调用

async function openLayer(layer: NotesLayer) {  // 注：声明负责打开笔记层级的异步函数
  if (layer === 'L1') return openNote({ layer, target: {} })  // 注：条件满足时提前返回，跳过后续操作
  if (layer === 'L2' && current.value) return openNote({ layer, target: { chapter_idx: current.value.chapter.chapter_idx } })  // 注：条件满足时提前返回，跳过后续操作
  const source = visiblePosition.value  // 注：初始化「原文来源」
  if (!source) return  // 注：条件满足时提前返回，跳过后续操作
  if (layer === 'L3') return openNote({ layer, target: paragraphTarget(source) })  // 注：条件满足时提前返回，跳过后续操作
  if (layer === 'L4') {  // 注：依据此条件决定是否执行相关操作
    const term = await termDialog.value?.ask({ label: '输入当前位置要解释的术语' })  // 注：等待「术语」的异步结果
    if (term?.trim()) return openNote({ layer, target: { ...paragraphTarget(source), term: term.trim() } })  // 注：条件满足时提前返回，跳过后续操作
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

function choosePanel(next: 'chat' | 'note' | 'runs') {  // 注：声明负责选中面板的函数
  if (next === 'chat' && panel.value !== 'chat') chat.showList()  // 注：依据此条件决定是否执行相关操作
  panel.value = next  // 注：更新「面板」
  showInspector.value = true  // 注：更新「显示右栏」
  if (next === 'note' && !notes.note.value) void openLayer('L1')  // 注：依据此条件决定是否执行相关操作
  if (next === 'runs') void runs.refresh()  // 注：依据此条件决定是否执行相关操作
}  // 注：结束当前语法块、列表或调用

async function generate(input: Omit<RunRequest, 'spec_type'>) {  // 注：提交辅助阅读任务，协调任务面板与笔记结果
  const prior = notes.note.value  // 注：初始化「prior」
  try {  // 注：执行可能失败的操作，由后面的异常分支处理
    const result = await runs.start({ ...input, spec_type: specType.value })  // 注：等待「结果」的异步结果
    if (!result) return  // 注：条件满足时提前返回，跳过后续操作
    panel.value = 'runs'  // 注：更新「面板」
    showInspector.value = true  // 注：更新「显示右栏」
    if (input.layer === 'L4' && result.normalizedTarget && prior && notes.note.value === prior &&  // 注：依据此条件决定是否执行相关操作
        sameNote(prior, { layer: 'L4', target: input.target ?? {} })) {  // 注：实现sameNote操作的处理过程
      void notes.open({ layer: 'L4', target: result.normalizedTarget }, true)  // 注：调用 notes.open 处理当前步骤
    }  // 注：结束当前语法块、列表或调用
  } catch (cause) {  // 注：处理前一步抛出的异常
    if (input.layer === 'L4' && cause instanceof HttpError && isRecord(cause.details) &&  // 注：依据此条件决定是否执行相关操作
        cause.details.action === 'confirm' && Array.isArray(cause.details.candidates)) {  // 注：将「cause」传入当前表达式
      const candidates = cause.details.candidates.filter((item: unknown): item is string => typeof item === 'string')  // 注：初始化「候选项」
      const term = candidates.length ? await termDialog.value?.ask({  // 注：初始化「术语」
        label: '确认术语', detail: cause.message, candidates, initial: candidates[0],  // 注：提供字段「标签」
      }) : undefined  // 注：续写多行表达式或类型定义
      if (term?.trim() && term.trim() !== input.target?.term) {  // 注：依据此条件决定是否执行相关操作
        const target = { ...input.target, term: term.trim() }  // 注：初始化「目标」
        if (await openNote({ layer: 'L4', target })) await generate({ ...input, target })  // 注：依据此条件决定是否执行相关操作
      }  // 注：结束当前语法块、列表或调用
      return  // 注：返回调用处并提前结束处理
    }  // 注：结束当前语法块、列表或调用
    toast.show(cause instanceof Error ? cause.message : '任务提交失败')  // 注：调用 toast.show 处理当前步骤
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

function addReferences(items: readonly ParagraphReference[]) {  // 注：声明负责addReferences的函数
  if (panel.value !== 'chat') chat.newThread()  // 注：依据此条件决定是否执行相关操作
  panel.value = 'chat'  // 注：更新「面板」
  showInspector.value = true  // 注：更新「显示右栏」
  chat.addReferences(items)  // 注：调用 chat.addReferences 处理当前步骤
}  // 注：结束当前语法块、列表或调用

async function explainConcept(items: readonly ParagraphReference[]) {  // 注：声明负责explainConcept的异步函数
  if (items.length !== 1) {  // 注：依据此条件决定是否执行相关操作
    toast.show('解释概念时请只选一个段落内的术语')  // 注：调用 toast.show 处理当前步骤
    return  // 注：返回调用处并提前结束处理
  }  // 注：结束当前语法块、列表或调用
  const target = { ...paragraphTarget(items[0]), term: items[0].quote }  // 注：初始化「目标」
  if (await openNote({ layer: 'L4', target })) await generate({ layer: 'L4', target })  // 注：依据此条件决定是否执行相关操作
}  // 注：结束当前语法块、列表或调用

async function saveExcerpt(message: { id: string; content: string }) {  // 注：把对话消息交给笔记控制器保存为摘录
  if (!await openNote({ layer: 'chat', target: { message_id: message.id } })) return  // 注：条件满足时提前返回，跳过后续操作
  notes.edit()  // 注：调用 notes.edit 处理当前步骤
  notes.update(message.content)  // 注：调用 notes.update 处理当前步骤
  await notes.save()  // 注：等待 notes.save 处理当前步骤
}  // 注：结束当前语法块、列表或调用

function generateNote(locator: NoteLocator) {  // 注：声明负责生成笔记的函数
  if (notes.dirty.value) {  // 注：依据此条件决定是否执行相关操作
    toast.show('请先保存当前笔记，再生成 AI 候选稿')  // 注：调用 toast.show 处理当前步骤
    return  // 注：返回调用处并提前结束处理
  }  // 注：结束当前语法块、列表或调用
  if (locator.layer === 'chat') return  // 注：条件满足时提前返回，跳过后续操作
  if (locator.layer === 'L3') void generate({ layer: 'L3', paragraph_ref: locator.target, mode: 'overwrite' })  // 注：依据此条件决定是否执行相关操作
  else void generate({ layer: locator.layer, target: locator.target })  // 注：进入前述条件未满足时的分支
}  // 注：结束当前语法块、列表或调用
const bookmarkRevision = ref(0)  // 注：初始化「书签修订版本」
const routeBack = () => location.pathname + location.search + location.hash  // 注：初始化「routeBack」
async function addBookmark() {  // 注：声明负责addBookmark的异步函数
  if (await bookmark()) bookmarkRevision.value++  // 注：依据此条件决定是否执行相关操作
}  // 注：结束当前语法块、列表或调用

onMounted(() => {  // 注：调用 onMounted 处理当前步骤
  void chat.init(!props.noteMode)  // 注：调用 chat.init 处理当前步骤
  if (props.noteMode) choosePanel('note')  // 注：依据此条件决定是否执行相关操作
})  // 注：结束当前语法块、列表或调用
</script>

<!--
模板逐行注释。T001 对应下方 <template>，空行占用行号。
T001  进入或结束由 Vue 编译的组件模板
T002  div（workspace），动态设置 class
T003  上一行的元素，绑定 click → followSource，动态设置 style
T004  放置 aside（function-board） 节点
T005  放置 div（function-top） 节点
T006  放置 a（icon-button rail-button） 节点
T007  button（toggle-nav），绑定 click → showOutline = !showOutline，动态设置 aria-expanded
T008  放置 svg 节点
T009  关闭 button 元素，结束该结构的内容
T010  button（toggle-panel），绑定 click → showInspector = !showInspector，动态设置 aria-expanded
T011  关闭 div 元素，结束该结构的内容
T012  放置 div（function-divider） 节点
T013  放置 div（function-nav） 节点
T014  button（add-bookmark），绑定 click → addBookmark
T015  放置 button（generate-semantic） 节点
T016  上一行的元素，绑定 click → current && generate({ layer: 'L3', chapte…，动态设置 disabled
T017  button（toggle-semantic-rail），动态设置 aria-label、title、aria-pressed
T018  上一行的元素，绑定 click → semantic = !semantic
T019  关闭 div 元素，结束该结构的内容
T020  放置 div（function-divider rail-settings-divider） 节点
T021  a（icon-button rail-button），动态设置 href
T022  关闭 aside 元素，结束该结构的内容
T023  NavigationPane，动态设置 book-id、outline、position
T024  上一行的元素，动态设置 chapter-index、chapter-count
T025  上一行的元素，绑定 navigate → (position, instant) => open(position, tru…，动态设置 error、bookmark-revision
T026  template，动态设置 width、min、max、adjustable
T027  上一行的元素，绑定 drag → dragging = $event、width → (value, persist) => layout.width('nav', v…
T028  关闭 NavigationPane 元素，结束该结构的内容
T029  ChapterView，动态设置 book-id、chapter、position
T030  上一行的元素，动态设置 navigation-id、loading、error
T031  上一行的元素，绑定 visible → observe，动态设置 anchor、bottom、instant、anchor-map
T032  上一行的元素，绑定 semantic → openNote({ layer: 'L3', target: paragraph…
T033  上一行的元素，绑定 generate → generate({ layer: 'L3', paragraph_ref: pa…
T034  上一行的元素，绑定 chat → addReferences、concept → explainConcept、navigate → (position, anchor) => open(position, true…
T035  上一行的元素，绑定 edge → (position, bottom) => open(position, true…
T036  template，绑定 change → preferences = $event
T037  关闭 ChapterView 元素，结束该结构的内容
T038  放置 aside（inspector） 节点
T039  InspectorTabs，绑定 panel → choosePanel、layer → openLayer，动态设置 panel、layer
T040  ChatPane，动态设置 hidden、model、outline
T041  上一行的元素，绑定 navigate → open($event, true)、visit → openReference、save → saveExcerpt
T042  NotesPane，双向绑定输入，动态设置 hidden、book-id、label、model
T043  上一行的元素，绑定 open → openNote、generate → generateNote、saved → $event.layer === 'L3' && refreshChapter($…
T044  RunsPane，绑定 navigate → open($event, true)，动态设置 hidden、model
T045  SidebarHandle，动态设置 width、min、max、adjustable
T046  上一行的元素，绑定 drag → dragging = $event、width → (value, persist) => layout.width('inspect…
T047  关闭 aside 元素，结束该结构的内容
T048  关闭 div 元素，结束该结构的内容
T049  div（toast），动态设置 hidden，插入当前页面或组件数据
T050  放置 TextEntryDialog（termDialog） 节点
T051  进入或结束由 Vue 编译的组件模板
-->
<template>
  <div class="workspace" :class="{ 'no-navigation': !showOutline, 'no-inspector': !showInspector, 'hide-semantic': !semantic, 'panel-resizing': dragging }"
       :style="{ ...style, '--reading-size': preferences.size + 'px', '--reading-line': preferences.line }" @click="followSource">
    <aside id="function-board" class="function-board" aria-label="阅读功能区">
      <div class="function-top">
        <a class="icon-button rail-button" href="/" aria-label="返回书库" title="返回书库"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5"/><path d="M11 18l-6-6 6-6"/></svg></a>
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
      <a class="icon-button rail-button" :href="'/settings?from=' + encodeURIComponent(routeBack())" aria-label="设置" title="设置"><SettingsIcon /></a>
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
