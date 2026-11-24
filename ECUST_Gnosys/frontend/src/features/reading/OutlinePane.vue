<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Position } from '../../entities/source'
import type { OutlineNode } from './readingApi'

const props = defineProps<{
  outline: readonly OutlineNode[]
  position?: Position
  chapterCount: number
  error: string
}>()
const emit = defineEmits<{ navigate: [target: Position] }>()
const overrides = ref(new Map<string, boolean>())
const childParents = computed(() => new Set(props.outline.map(item => item.parent_id)))

function expanded(node: OutlineNode) {
  return overrides.value.get(node.id) ?? node.chapter_idx === props.position?.chapterIndex
}

const visibleNodes = computed(() => {
  const visible = new Set<string>()
  for (const item of props.outline) {
    if (!item.parent_id || visible.has(item.parent_id)) {
      if (expanded(item)) visible.add(item.id)
    }
  }
  return props.outline.filter(node => !node.parent_id || visible.has(node.parent_id))
})

function step(offset: number) {
  const chapterIndex = (props.position?.chapterIndex ?? 0) + offset
  if (chapterIndex >= 0 && chapterIndex < props.chapterCount) emit('navigate', { chapterIndex, paragraphIndex: 0 })
}
</script>

<template>
  <aside id="navigation" class="navigation" aria-label="书籍导航">
    <div class="tabbar" role="tablist" aria-label="导航方式"><button role="tab" aria-selected="true">目录</button></div>
    <div id="nav-results" class="nav-results" role="tabpanel">
      <p v-if="error" role="alert">{{ error }}</p>
      <div v-for="node in visibleNodes" :key="node.id" class="toc-row"
           :class="{ active: node.chapter_idx === position?.chapterIndex && node.paragraph_index === position?.paragraphIndex }"
           :data-depth="node.depth" :data-id="node.id" :style="{ paddingLeft: node.depth * 12 + 'px' }">
        <button type="button" @click="emit('navigate', { chapterIndex: node.chapter_idx, paragraphIndex: node.paragraph_index })">
          {{ node.title }}
        </button>
        <button v-if="childParents.has(node.id)" class="toc-fold" type="button" :aria-expanded="expanded(node)"
                :aria-label="expanded(node) ? '折叠' : '展开'" @click="overrides.set(node.id, !expanded(node))">
          {{ expanded(node) ? '−' : '+' }}
        </button>
      </div>
    </div>
    <footer class="nav-footer">
      <div class="chapter-pager">
        <button id="previous" class="pager-button" aria-label="上一章" :disabled="!position || position.chapterIndex === 0" @click="step(-1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-9 7 9 7z" fill="currentColor" stroke="none" /></svg>
        </button>
        <span id="chapter-counter">{{ position ? `${position.chapterIndex + 1} / ${chapterCount} 章` : '' }}</span>
        <button id="next" class="pager-button" aria-label="下一章" :disabled="!position || position.chapterIndex + 1 >= chapterCount" @click="step(1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l9 7-9 7z" fill="currentColor" stroke="none" /></svg>
        </button>
      </div>
    </footer>
  </aside>
</template>
