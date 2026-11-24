<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { renderBookHtml } from '../../shared/content/bookHtml'
import type { Position } from '../../entities/source'
import type { Chapter } from './readingApi'

const props = defineProps<{
  bookId: string
  chapter?: Chapter
  position?: Position
  navigationId?: number
  loading: boolean
  error: string
}>()
const scroller = ref<HTMLElement>()
const content = ref<HTMLElement>()
const paragraphs = computed(() => props.chapter?.paragraphs.map((paragraph, index) => ({
  ...paragraph,
  tag: /^(h[1-6]|blockquote)$/.test(paragraph.tag) ? paragraph.tag : 'p',
  rendered: renderBookHtml(paragraph.html, props.bookId),
  repeatsTitle: index === 0 && paragraph.text.replace(/\s+/g, '') === props.chapter?.title.replace(/\s+/g, ''),
})) ?? [])
const images = computed(() => props.chapter?.images.map(image => renderBookHtml(image, props.bookId)) ?? [])

watch(() => props.navigationId, () => {
  if (!scroller.value || !content.value || !props.position) return
  const target = content.value.querySelector<HTMLElement>(`[data-pi="${props.position.paragraphIndex}"]`)
  if (props.position.paragraphIndex === 0 || !target) {
    scroller.value.scrollTo({ top: 0, behavior: 'instant' })
    return
  }
  const top = scroller.value.scrollTop + target.getBoundingClientRect().top - scroller.value.getBoundingClientRect().top
  scroller.value.scrollTo({ top: top - 24, behavior: 'instant' })
}, { flush: 'post' })
</script>

<template>
  <main id="reading" class="reading" aria-label="阅读正文">
    <header class="reading-header">
      <div class="reading-heading"><h1 id="chapter-title">{{ chapter?.title ?? '正在加载…' }}</h1></div>
      <slot name="preferences" />
    </header>
    <div id="reader-scroll" ref="scroller" tabindex="0">
      <article id="chapter-view">
        <div id="chapter-content" ref="content" :aria-busy="loading">
          <p v-if="error" role="alert">{{ error }}</p>
          <p v-else-if="loading && !chapter" class="muted">正在载入正文…</p>
          <section v-for="paragraph in paragraphs" :key="paragraph.paragraph_index" class="paragraph-row"
                   :class="{ 'chapter-heading-row': paragraph.repeatsTitle }">
            <div :id="'paragraph-' + paragraph.paragraph_index" class="source" :data-pi="paragraph.paragraph_index" tabindex="-1">
              <component :is="paragraph.tag" v-html="paragraph.rendered" />
            </div>
            <aside class="semantic-note" aria-label="段落解释">
              <div v-if="paragraph.note?.short" class="short">{{ paragraph.note.short }}</div>
            </aside>
          </section>
          <div v-for="(image, index) in images" :key="index" class="chapter-image" v-html="image" />
        </div>
        <div v-if="chapter" class="chapter-end">本章结束</div>
      </article>
    </div>
  </main>
</template>
