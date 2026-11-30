<!-- 职责：显示章节正文和旁注，处理滚动定位、选区以及边缘翻章。 -->
<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'  // 注：引入响应式 API 和生命周期钩子
import { renderBookHtml } from '../../shared/content/bookHtml'  // 注：引入电子书正文净化入口
import { positionFromHash, type ParagraphReference, type Position, type SourceReference } from '../../entities/source'  // 注：引入此文件依赖的模块 ../../entities/source
import type { Chapter } from './readingApi'  // 注：类型检查时引入 ./readingApi
import { readSelection, type ReadingSelection } from './selection'  // 注：引入此文件依赖的模块 ./selection
import { useChapterEdges } from './useChapterEdges'  // 注：引入此文件依赖的模块 ./useChapterEdges

const props = defineProps<{  // 注：声明组件输入，数据由使用此组件的父层传入
  bookId: string  // 注：提供字段「书籍标识」
  chapter?: Chapter  // 注：声明可缺省字段「章节」
  position?: Position  // 注：声明可缺省字段「阅读位置」
  navigationId?: number  // 注：声明可缺省字段「导航标识」
  anchor?: string  // 注：声明可缺省字段「锚点」
  bottom?: boolean  // 注：声明可缺省字段「章末」
  instant?: boolean  // 注：声明可缺省字段「立即」
  anchorMap?: Readonly<Record<string, number>>  // 注：声明可缺省字段「anchorMap」
  loading: boolean  // 注：提供字段「加载状态」
  error: string  // 注：提供字段「错误」
}>()  // 注：续写多行表达式或类型定义
const emit = defineEmits<{  // 注：声明组件向父层报告的事件及载荷
  visible: [position: Position]  // 注：提供字段「可见项」
  semantic: [source: SourceReference]  // 注：提供字段「语义旁注」
  generate: [source: SourceReference]  // 注：提供字段「生成」
  chat: [references: readonly ParagraphReference[]]  // 注：提供字段「对话」
  concept: [references: readonly ParagraphReference[]]  // 注：提供字段「concept」
  navigate: [target: Position, anchor?: string]  // 注：提供字段「navigate」
  edge: [target: Position, bottom: boolean]  // 注：提供字段「edge」
}>()  // 注：续写多行表达式或类型定义
const scroller = ref<HTMLElement>()  // 注：初始化「滚动容器」
const content = ref<HTMLElement>()  // 注：初始化「正文」
const highlighted = ref<number>()  // 注：初始化「highlighted」
const picked = shallowRef<ReadingSelection>()  // 注：以浅响应式引用保存状态，替换整体时通知视图
const edges = useChapterEdges()  // 注：初始化「edges」
const { transform, transition } = edges  // 注：从现有数据或控制器取出本处需要的字段
let highlightTimer: ReturnType<typeof setTimeout> | undefined  // 注：预留「高亮定时器」供后续流程更新
let scrollTimer: ReturnType<typeof setTimeout> | undefined  // 注：预留「滚动定时器」供后续流程更新
const recentHtml = new Map<string, { entries: Map<string, string>; characters: number }>()  // 注：缓存最多三个章节的净化结果
const chapterContent = computed(() => {  // 注：从当前章节生成展示数据，旁注变更时可复用未变的原文
  const { chapter, bookId } = props
  if (!chapter) return { paragraphs: [], images: [] }
  const chapterKey = JSON.stringify([bookId, chapter.chapter_idx])
  const cache = recentHtml.get(chapterKey) ?? { entries: new Map<string, string>(), characters: 0 }
  recentHtml.delete(chapterKey)
  recentHtml.set(chapterKey, cache)
  const oldest = recentHtml.keys().next().value
  if (oldest !== undefined && recentHtml.size > 3) recentHtml.delete(oldest)

  function prepare(html: string, standalone = false): string {
    const key = (standalone ? 'i' : 'p') + html  // 注：原文或图片模式变化时使用新的键
    const existing = cache.entries.get(key)
    if (existing !== undefined) return existing
    const rendered = renderBookHtml(html, bookId, standalone)
    const size = key.length + rendered.length
    if (cache.entries.size < 600 && cache.characters + size <= 240_000) {  // 注：同时限制条目数及字符串总长度
      cache.entries.set(key, rendered)
      cache.characters += size
    }
    return rendered
  }

  const title = chapter.title.replace(/\s+/g, '')
  return {
    paragraphs: chapter.paragraphs.map((paragraph, index) => ({
      ...paragraph,
      tag: /^(h[1-6]|blockquote)$/.test(paragraph.tag) ? paragraph.tag : 'p',
      rendered: prepare(paragraph.html),
      repeatsTitle: index === 0 && paragraph.text.replace(/\s+/g, '') === title,
    })),
    images: chapter.images.map(image => prepare(image, true)),
  }
})

function canExplain(text: string) {  // 注：声明负责canExplain的函数
  const normalized = text.normalize('NFKC').replace(/\s+/g, '').toLowerCase()  // 注：初始化「normalized」
  if (normalized.length < 25) return false  // 注：条件满足时提前返回，跳过后续操作
  const sentenceEnd = /[\u4e00-\u9fff]/.test(text) ? /[。！？]/ : /[.!?]/  // 注：初始化「sentenceEnd」
  if (!sentenceEnd.test(text)) return false  // 注：条件满足时提前返回，跳过后续操作
  const heading = /^(?:[\[［【(（]?第[一二三四五六七八九十百零两0-9]+[章节篇部分卷]|[一二三四五六七八九十]+[、．.]|[0-9]+[、．.)）])/  // 注：初始化「标题」
  return normalized.length > 60 || !heading.test(normalized)  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

function sourceAction(event: 'semantic' | 'generate', paragraph: Chapter['paragraphs'][number]) {  // 注：以当前章节和段落构造来源并报告旁注操作
  const chapter = props.chapter  // 注：初始化「章节」
  if (!chapter) return  // 注：条件满足时提前返回，跳过后续操作
  const source = {  // 注：初始化「原文来源」
    chapterIndex: chapter.chapter_idx, paragraphIndex: paragraph.paragraph_index,  // 注：提供字段「章节索引」
    fingerprint: paragraph.fingerprint, quote: paragraph.text,  // 注：提供字段「段落指纹」
  }  // 注：结束当前语法块、列表或调用
  if (event === 'semantic') emit('semantic', source)  // 注：依据此条件决定是否执行相关操作
  else emit('generate', source)  // 注：进入前述条件未满足时的分支
}  // 注：结束当前语法块、列表或调用

watch(() => props.navigationId, () => {  // 注：调用 watch 处理当前步骤
  clearTimeout(scrollTimer)  // 注：取消尚未触发的定时任务
  clearTimeout(highlightTimer)  // 注：取消尚未触发的定时任务
  highlighted.value = undefined  // 注：更新「highlighted」
  picked.value = undefined  // 注：更新「picked」
  edges.disarm()  // 注：调用 edges.disarm 处理当前步骤
  if (!scroller.value || !content.value || !props.position) return  // 注：条件满足时提前返回，跳过后续操作
  if (props.bottom) {  // 注：依据此条件决定是否执行相关操作
    scroller.value.scrollTo({ top: scroller.value.scrollHeight, behavior: 'instant' })  // 注：调用 scroller.value.scrollTo 处理当前步骤
    return  // 注：返回调用处并提前结束处理
  }  // 注：结束当前语法块、列表或调用
  const target = props.anchor  // 注：初始化「目标」
    ? content.value.querySelector<HTMLElement>('#' + CSS.escape(props.anchor))  // 注：继续计算当前条件表达式的一个分支
    : content.value.querySelector<HTMLElement>(`[data-pi="${props.position.paragraphIndex}"]`)  // 注：继续计算当前条件表达式的一个分支
  if ((!props.anchor && props.position.paragraphIndex === 0) || !target) {  // 注：依据此条件决定是否执行相关操作
    scroller.value.scrollTo({ top: 0, behavior: 'instant' })  // 注：调用 scroller.value.scrollTo 处理当前步骤
    return  // 注：返回调用处并提前结束处理
  }  // 注：结束当前语法块、列表或调用
  const top = scroller.value.scrollTop + target.getBoundingClientRect().top - scroller.value.getBoundingClientRect().top  // 注：把目标节点的屏幕坐标换算为正文容器内的滚动位置
  const immediate = props.instant || matchMedia('(prefers-reduced-motion: reduce)').matches  // 注：根据导航选项和减少动效偏好决定是否立即滚动
  if (immediate) {  // 注：依据此条件决定是否执行相关操作
    const previous = scroller.value.style.scrollBehavior  // 注：初始化「上一项」
    scroller.value.style.scrollBehavior = 'auto'  // 注：更新「scroller.value.style.scrollBehavior」
    scroller.value.scrollTo({ top, behavior: 'auto' })  // 注：调用 scroller.value.scrollTo 处理当前步骤
    scroller.value.style.scrollBehavior = previous  // 注：更新「scroller.value.style.scrollBehavior」
  } else scroller.value.scrollTo({ top, behavior: 'smooth' })  // 注：进入前述条件未满足时的分支
  const mark = target.closest<HTMLElement>('.source[data-pi]')  // 注：初始化「mark」
  highlighted.value = mark ? Number(mark.dataset.pi) : props.position.paragraphIndex  // 注：更新「highlighted」
  highlightTimer = setTimeout(() => { highlighted.value = undefined }, 2600)  // 注：延后执行回调，使连续事件可合并或重试有间隔
}, { flush: 'post' })  // 注：续写多行表达式或类型定义

function captureSelection() {  // 注：声明负责captureSelection的函数
  if (!content.value || !props.chapter) return  // 注：条件满足时提前返回，跳过后续操作
  picked.value = readSelection(content.value, props.chapter, window.getSelection())  // 注：更新「picked」
}  // 注：结束当前语法块、列表或调用

function selectionAction(action: 'chat' | 'concept' | 'semantic') {  // 注：声明负责selectionAction的函数
  const references = picked.value?.references  // 注：初始化「引用列表」
  if (!references?.length) return  // 注：条件满足时提前返回，跳过后续操作
  picked.value = undefined  // 注：更新「picked」
  if (action === 'semantic') emit('semantic', references[0])  // 注：依据此条件决定是否执行相关操作
  else if (action === 'chat') emit('chat', references)  // 注：进入前述条件未满足时的分支
  else emit('concept', references)  // 注：进入前述条件未满足时的分支
}  // 注：结束当前语法块、列表或调用

function followLink(event: MouseEvent) {  // 注：声明负责followLink的函数
  if (!(event.target instanceof Element)) return  // 注：条件满足时提前返回，跳过后续操作
  const href = event.target.closest('a')?.getAttribute('href')  // 注：初始化「href」
  if (!href) return  // 注：条件满足时提前返回，跳过后续操作
  if (/^#source=\d+:\d+$/.test(href)) {  // 注：依据此条件决定是否执行相关操作
    event.preventDefault()  // 注：由组件接管该操作并取消浏览器默认行为
    emit('navigate', positionFromHash(href, 0))  // 注：调用 emit 处理当前步骤
    return  // 注：返回调用处并提前结束处理
  }  // 注：结束当前语法块、列表或调用
  const separator = href.indexOf('#')  // 注：初始化「separator」
  if (separator < 0 || /^(https?:|\/\/|mailto:)/i.test(href)) return  // 注：条件满足时提前返回，跳过后续操作
  let anchor = href.slice(separator + 1)  // 注：初始化「锚点」
  try { anchor = decodeURIComponent(anchor) } catch { /* Keep the original fragment. */ }  // 注：将「try」传入当前表达式
  const chapterIndex = props.anchorMap?.[anchor]  // 注：初始化「章节索引」
  if (chapterIndex === undefined) return  // 注：条件满足时提前返回，跳过后续操作
  event.preventDefault()  // 注：由组件接管该操作并取消浏览器默认行为
  emit('navigate', { chapterIndex, paragraphIndex: 0 }, anchor)  // 注：调用 emit 处理当前步骤
}  // 注：结束当前语法块、列表或调用

function observeScroll() {  // 注：声明负责观察滚动的函数
  const chapterIndex = props.chapter?.chapter_idx  // 注：初始化「章节索引」
  if (chapterIndex === undefined) return  // 注：条件满足时提前返回，跳过后续操作
  if (scroller.value) edges.observe(scroller.value)  // 注：依据此条件决定是否执行相关操作
  clearTimeout(scrollTimer)  // 注：取消尚未触发的定时任务
  scrollTimer = setTimeout(() => {  // 注：延后执行回调，使连续事件可合并或重试有间隔
    if (!scroller.value || !content.value || props.chapter?.chapter_idx !== chapterIndex) return  // 注：条件满足时提前返回，跳过后续操作
    const top = scroller.value.getBoundingClientRect().top + 30  // 注：把目标节点的屏幕坐标换算为正文容器内的滚动位置
    const visible = Array.from(content.value.querySelectorAll<HTMLElement>('.source[data-pi]'))  // 注：初始化「可见项」
      .find(node => node.getBoundingClientRect().bottom > top)  // 注：调用 .find 处理当前步骤
    const paragraphIndex = visible ? Number(visible.dataset.pi) : props.chapter.paragraphs[0]?.paragraph_index  // 注：初始化「段落索引」
    if (paragraphIndex !== undefined) emit('visible', { chapterIndex, paragraphIndex })  // 注：依据此条件决定是否执行相关操作
  }, 80)  // 注：续写多行表达式或类型定义
}  // 注：结束当前语法块、列表或调用

function onWheel(event: WheelEvent) {  // 注：声明负责onWheel的函数
  if (props.loading || !scroller.value || !props.chapter) return  // 注：条件满足时提前返回，跳过后续操作
  const direction = edges.wheel(event, scroller.value)  // 注：初始化「方向」
  if (!direction) return  // 注：条件满足时提前返回，跳过后续操作
  const chapterIndex = props.chapter.chapter_idx + direction  // 注：初始化「章节索引」
  if (chapterIndex < 0 || chapterIndex >= props.chapter.total) return  // 注：条件满足时提前返回，跳过后续操作
  edges.disarm()  // 注：调用 edges.disarm 处理当前步骤
  emit('edge', { chapterIndex, paragraphIndex: 0 }, direction === -1)  // 注：调用 emit 处理当前步骤
}  // 注：结束当前语法块、列表或调用

onScopeDispose(() => {  // 注：登记组件作用域销毁时的资源清理
  clearTimeout(scrollTimer)  // 注：取消尚未触发的定时任务
  clearTimeout(highlightTimer)  // 注：取消尚未触发的定时任务
})  // 注：结束当前语法块、列表或调用
</script>

<!--
模板逐行注释。T001 对应下方 <template>，空行占用行号。
T001  进入或结束由 Vue 编译的组件模板
T002  放置 main（reading） 节点
T003  放置 header（reading-header） 节点
T004  div（reading-heading），插入当前页面或组件数据
T005  放置 slot 节点
T006  关闭 header 元素，结束该结构的内容
T007  div（reader-scroll），绑定 scroll.passive → observeScroll、wheel.passive → onWheel
T008  article（chapter-view），动态设置 style
T009  div（chapter-content），绑定 mouseup → captureSelection、keyup → captureSelection、click → followLink，动态设置 aria-busy
T010  p，按条件切换，插入当前页面或组件数据
T011  p（muted），按条件切换，显示「正在载入正文…」
T012  section（paragraph-row），逐项生成，动态设置 key
T013  上一行的元素，按段落和高亮状态复用未变化的行，动态设置 class
T014  div（source），动态设置 id、class、data-pi
T015  component，动态设置 is，净化后的 HTML 相同时保留现有正文节点
T016  关闭 div 元素，结束该结构的内容
T017  放置 aside（semantic-note） 节点
T018  template，按条件切换
T019  div（short），插入当前页面或组件数据
T020  button，绑定 click → sourceAction('semantic', paragraph)，显示「详细 / 逐句」
T021  进入或结束由 Vue 编译的组件模板
T022  button，按条件切换，绑定 click → sourceAction('generate', paragraph)，显示「生成段落解释」
T023  关闭 aside 元素，结束该结构的内容
T024  关闭 section 元素，结束该结构的内容
T025  div，逐项显示净化后的独立图片，动态设置 key
T026  关闭 div 元素，结束该结构的内容
T027  div（chapter-end），按条件切换，显示「本章结束」
T028  关闭 article 元素，结束该结构的内容
T029  关闭 div 元素，结束该结构的内容
T030  关闭 main 元素，结束该结构的内容
T031  div（selection-actions），动态设置 hidden
T032  上一行的元素，动态设置 style
T033  button（selection-chat），绑定 click → selectionAction('chat')，显示「加入对话」
T034  button（selection-concept），绑定 click → selectionAction('concept')，显示「解释概念」
T035  button（selection-semantic），绑定 click → selectionAction('semantic')，显示「语义笔记」
T036  关闭 div 元素，结束该结构的内容
T037  进入或结束由 Vue 编译的组件模板
-->
<template>
  <main id="reading" class="reading" aria-label="阅读正文">
    <header class="reading-header">
      <div class="reading-heading"><h1 id="chapter-title">{{ chapter?.title ?? '正在加载…' }}</h1></div>
      <slot name="preferences" />
    </header>
    <div id="reader-scroll" ref="scroller" tabindex="0" @scroll.passive="observeScroll" @wheel.passive="onWheel">
      <article id="chapter-view" :style="{ transform, transition }">
        <div id="chapter-content" ref="content" :aria-busy="loading" @mouseup="captureSelection" @keyup="captureSelection" @click="followLink">
          <p v-if="error" role="alert">{{ error }}</p>
          <p v-else-if="loading && !chapter" class="muted">正在载入正文…</p>
          <section v-for="paragraph in chapterContent.paragraphs" :key="paragraph.paragraph_index" class="paragraph-row"
                   v-memo="[bookId, chapter?.chapter_idx, paragraph, highlighted === paragraph.paragraph_index]" :class="{ 'chapter-heading-row': paragraph.repeatsTitle }">
            <div :id="'paragraph-' + paragraph.paragraph_index" class="source" :class="{ located: highlighted === paragraph.paragraph_index }" :data-pi="paragraph.paragraph_index" tabindex="-1">
              <component :is="paragraph.tag" v-html="paragraph.rendered" />
            </div>
            <aside class="semantic-note" aria-label="段落解释">
              <template v-if="paragraph.note && chapter">
                <div class="short">{{ paragraph.note.short || '查看解释' }}</div>
                <button type="button" @click="sourceAction('semantic', paragraph)">详细 / 逐句</button>
              </template>
              <button v-else-if="canExplain(paragraph.text)" type="button" @click="sourceAction('generate', paragraph)">生成段落解释</button>
            </aside>
          </section>
          <div v-for="(image, index) in chapterContent.images" :key="index" v-html="image" />
        </div>
        <div v-if="chapter" class="chapter-end">本章结束</div>
      </article>
    </div>
  </main>
  <div id="selection-actions" class="selection-actions" :hidden="!picked"
       :style="picked ? { top: picked.top + 'px', left: picked.left + 'px' } : undefined" @mousedown.prevent>
    <button id="selection-chat" @click="selectionAction('chat')">加入对话</button>
    <button id="selection-concept" @click="selectionAction('concept')">解释概念</button>
    <button id="selection-semantic" @click="selectionAction('semantic')">语义笔记</button>
  </div>
</template>
