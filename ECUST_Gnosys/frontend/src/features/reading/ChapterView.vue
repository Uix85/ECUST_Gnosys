<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { renderBookHtml } from '../../shared/content/bookHtml'
import { positionFromHash, type ParagraphReference, type Position, type SourceReference } from '../../entities/source'
import type { Chapter } from './readingApi'
import { readSelection, type ReadingSelection } from './selection'
import { useChapterEdges } from './useChapterEdges'

const props = defineProps<{
  bookId: string
  chapter?: Chapter
  position?: Position
  navigationId?: number
  anchor?: string
  bottom?: boolean
  instant?: boolean
  anchorMap?: Readonly<Record<string, number>>
  loading: boolean
  error: string
}>()
const emit = defineEmits<{
  visible: [position: Position]
  semantic: [source: SourceReference]
  generate: [source: SourceReference]
  chat: [references: readonly ParagraphReference[]]
  concept: [references: readonly ParagraphReference[]]
  navigate: [target: Position, anchor?: string]
  edge: [target: Position, bottom: boolean]
}>()
const scroller = ref<HTMLElement>()
const content = ref<HTMLElement>()
const highlighted = ref<number>()
const picked = shallowRef<ReadingSelection>()
const edges = useChapterEdges()
const { transform, transition } = edges
let highlightTimer: ReturnType<typeof setTimeout> | undefined
let scrollTimer: ReturnType<typeof setTimeout> | undefined
const paragraphs = computed(() => props.chapter?.paragraphs.map((paragraph, index) => ({
  ...paragraph,
  tag: /^(h[1-6]|blockquote)$/.test(paragraph.tag) ? paragraph.tag : 'p',
  rendered: renderBookHtml(paragraph.html, props.bookId),
  repeatsTitle: index === 0 && paragraph.text.replace(/\s+/g, '') === props.chapter?.title.replace(/\s+/g, ''),
})) ?? [])
const images = computed(() => props.chapter?.images.map(image => renderBookHtml(image, props.bookId, true)) ?? [])

function canExplain(text: string) {
  const normalized = text.normalize('NFKC').replace(/\s+/g, '').toLowerCase()
  if (normalized.length < 25) return false
  const sentenceEnd = /[\u4e00-\u9fff]/.test(text) ? /[。！？]/ : /[.!?]/
  if (!sentenceEnd.test(text)) return false
  const heading = /^(?:[\[［【(（]?第[一二三四五六七八九十百零两0-9]+[章节篇部分卷]|[一二三四五六七八九十]+[、．.]|[0-9]+[、．.)）])/
  return normalized.length > 60 || !heading.test(normalized)
}

function sourceAction(event: 'semantic' | 'generate', paragraph: Chapter['paragraphs'][number]) {
  const chapter = props.chapter
  if (!chapter) return
  const source = {
    chapterIndex: chapter.chapter_idx, paragraphIndex: paragraph.paragraph_index,
    fingerprint: paragraph.fingerprint, quote: paragraph.text,
  }
  if (event === 'semantic') emit('semantic', source)
  else emit('generate', source)
}

watch(() => props.navigationId, () => {
  clearTimeout(scrollTimer)
  clearTimeout(highlightTimer)
  highlighted.value = undefined
  picked.value = undefined
  edges.disarm()
  if (!scroller.value || !content.value || !props.position) return
  if (props.bottom) {
    scroller.value.scrollTo({ top: scroller.value.scrollHeight, behavior: 'instant' })
    return
  }
  const target = props.anchor
    ? content.value.querySelector<HTMLElement>('#' + CSS.escape(props.anchor))
    : content.value.querySelector<HTMLElement>(`[data-pi="${props.position.paragraphIndex}"]`)
  if ((!props.anchor && props.position.paragraphIndex === 0) || !target) {
    scroller.value.scrollTo({ top: 0, behavior: 'instant' })
    return
  }
  const top = scroller.value.scrollTop + target.getBoundingClientRect().top - scroller.value.getBoundingClientRect().top
  const immediate = props.instant || matchMedia('(prefers-reduced-motion: reduce)').matches
  if (immediate) {
    const previous = scroller.value.style.scrollBehavior
    scroller.value.style.scrollBehavior = 'auto'
    scroller.value.scrollTo({ top, behavior: 'auto' })
    scroller.value.style.scrollBehavior = previous
  } else scroller.value.scrollTo({ top, behavior: 'smooth' })
  const mark = target.closest<HTMLElement>('.source[data-pi]')
  highlighted.value = mark ? Number(mark.dataset.pi) : props.position.paragraphIndex
  highlightTimer = setTimeout(() => { highlighted.value = undefined }, 2600)
}, { flush: 'post' })

function captureSelection() {
  if (!content.value || !props.chapter) return
  picked.value = readSelection(content.value, props.chapter, window.getSelection())
}

function selectionAction(action: 'chat' | 'concept' | 'semantic') {
  const references = picked.value?.references
  if (!references?.length) return
  picked.value = undefined
  if (action === 'semantic') emit('semantic', references[0])
  else if (action === 'chat') emit('chat', references)
  else emit('concept', references)
}

function followLink(event: MouseEvent) {
  if (!(event.target instanceof Element)) return
  const href = event.target.closest('a')?.getAttribute('href')
  if (!href) return
  if (/^#source=\d+:\d+$/.test(href)) {
    event.preventDefault()
    emit('navigate', positionFromHash(href, 0))
    return
  }
  const separator = href.indexOf('#')
  if (separator < 0 || /^(https?:|\/\/|mailto:)/i.test(href)) return
  let anchor = href.slice(separator + 1)
  try { anchor = decodeURIComponent(anchor) } catch { /* Keep the original fragment. */ }
  const chapterIndex = props.anchorMap?.[anchor]
  if (chapterIndex === undefined) return
  event.preventDefault()
  emit('navigate', { chapterIndex, paragraphIndex: 0 }, anchor)
}

function observeScroll() {
  const chapterIndex = props.chapter?.chapter_idx
  if (chapterIndex === undefined) return
  if (scroller.value) edges.observe(scroller.value)
  clearTimeout(scrollTimer)
  scrollTimer = setTimeout(() => {
    if (!scroller.value || !content.value || props.chapter?.chapter_idx !== chapterIndex) return
    const top = scroller.value.getBoundingClientRect().top + 30
    const visible = Array.from(content.value.querySelectorAll<HTMLElement>('.source[data-pi]'))
      .find(node => node.getBoundingClientRect().bottom > top)
    const paragraphIndex = visible ? Number(visible.dataset.pi) : props.chapter.paragraphs[0]?.paragraph_index
    if (paragraphIndex !== undefined) emit('visible', { chapterIndex, paragraphIndex })
  }, 80)
}

function onWheel(event: WheelEvent) {
  if (props.loading || !scroller.value || !props.chapter) return
  const direction = edges.wheel(event, scroller.value)
  if (!direction) return
  const chapterIndex = props.chapter.chapter_idx + direction
  if (chapterIndex < 0 || chapterIndex >= props.chapter.total) return
  edges.disarm()
  emit('edge', { chapterIndex, paragraphIndex: 0 }, direction === -1)
}

onScopeDispose(() => {
  clearTimeout(scrollTimer)
  clearTimeout(highlightTimer)
})
</script>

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
          <section v-for="paragraph in paragraphs" :key="paragraph.paragraph_index" class="paragraph-row"
                   :class="{ 'chapter-heading-row': paragraph.repeatsTitle }">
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
          <div v-for="(image, index) in images" :key="index" v-html="image" />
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
