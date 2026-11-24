<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'
import { renderBookHtml } from '../../shared/content/bookHtml'
import type { Position, SourceReference } from '../../entities/source'
import type { Chapter } from './readingApi'

const props = defineProps<{
  bookId: string
  chapter?: Chapter
  position?: Position
  navigationId?: number
  loading: boolean
  error: string
}>()
const emit = defineEmits<{
  visible: [position: Position]
  semantic: [source: SourceReference]
  generate: [source: SourceReference]
}>()
const scroller = ref<HTMLElement>()
const content = ref<HTMLElement>()
const highlighted = ref<number>()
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
  if (!scroller.value || !content.value || !props.position) return
  const target = content.value.querySelector<HTMLElement>(`[data-pi="${props.position.paragraphIndex}"]`)
  if (props.position.paragraphIndex === 0 || !target) {
    scroller.value.scrollTo({ top: 0, behavior: 'instant' })
    return
  }
  const top = scroller.value.scrollTop + target.getBoundingClientRect().top - scroller.value.getBoundingClientRect().top
  scroller.value.scrollTo({ top, behavior: 'smooth' })
  highlighted.value = props.position.paragraphIndex
  highlightTimer = setTimeout(() => { highlighted.value = undefined }, 2600)
}, { flush: 'post' })

function observeScroll() {
  const chapterIndex = props.chapter?.chapter_idx
  if (chapterIndex === undefined) return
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
    <div id="reader-scroll" ref="scroller" tabindex="0" @scroll.passive="observeScroll">
      <article id="chapter-view">
        <div id="chapter-content" ref="content" :aria-busy="loading">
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
</template>
