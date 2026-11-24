<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, watch } from 'vue'
import type { Position } from '../../entities/source'
import { readingApi, type Bookmark, type OutlineNode, type SearchHit } from './readingApi'

const props = defineProps<{
  bookId: string
  outline: readonly OutlineNode[]
  position?: Position
  chapterIndex?: number
  chapterCount: number
  error: string
  bookmarkRevision: number
}>()
const emit = defineEmits<{ navigate: [target: Position, instant?: boolean] }>()
const api = readingApi(props.bookId)
const overrides = ref(new Map<string, boolean>())
const childParents = computed(() => new Set(props.outline.map(item => item.parent_id)))
const active = computed(() => new Set(props.outline.filter(node => props.position &&
  node.chapter_idx === props.position.chapterIndex &&
  node.paragraph_index <= props.position.paragraphIndex && props.position.paragraphIndex < node.end
).map(node => node.id)))
watch(active, (current, previous) => {
  for (const id of current) if (!previous.has(id)) overrides.value.delete(id)
})

const tabs = [{ id: 'outline', label: '目录' }, { id: 'search', label: '搜索' }, { id: 'bookmarks', label: '书签' }] as const
type Tab = (typeof tabs)[number]['id']
const selectedTab = ref<Tab>('outline')
const input = ref<HTMLInputElement>()
const query = ref('')
const hits = ref<SearchHit[]>([])
const bookmarks = ref<Bookmark[]>([])
const truncated = ref(false)
const searched = ref(false)
const loadedBookmarks = ref(false)
const loading = ref(false)
const failure = ref('')
let read: AbortController | undefined
let disposed = false
onScopeDispose(() => {
  disposed = true
  read?.abort()
})

function expanded(node: OutlineNode) {
  return overrides.value.get(node.id) ?? active.value.has(node.id)
}
const visibleNodes = computed(() => {
  const open = new Set<string>()
  return props.outline.filter(node => {
    if (node.parent_id && !open.has(node.parent_id)) return false
    if (expanded(node)) open.add(node.id)
    return true
  })
})

function step(offset: number) {
  const chapterIndex = (props.chapterIndex ?? 0) + offset
  if (chapterIndex >= 0 && chapterIndex < props.chapterCount) emit('navigate', { chapterIndex, paragraphIndex: 0 })
}

function report(cause: unknown) {
  failure.value = cause instanceof Error ? cause.message : '导航操作失败'
}

async function fetchForTab<T>(action: (signal: AbortSignal) => Promise<T>, apply: (result: T) => void) {
  read?.abort()
  const controller = new AbortController()
  read = controller
  loading.value = true
  failure.value = ''
  try {
    const result = await action(controller.signal)
    if (!controller.signal.aborted) apply(result)
  } catch (cause) {
    if (!controller.signal.aborted) report(cause)
  } finally {
    if (read === controller) loading.value = false
  }
}

function loadBookmarks() {
  return fetchForTab(api.bookmarks, items => {
    bookmarks.value = items
    loadedBookmarks.value = true
  })
}

watch(() => props.bookmarkRevision, () => {
  if (selectedTab.value === 'bookmarks') void loadBookmarks()
})

async function choose(tab: Tab) {
  read?.abort()
  read = undefined
  failure.value = ''
  loading.value = false
  selectedTab.value = tab
  if (tab === 'bookmarks') await loadBookmarks()
  if (tab === 'search') {
    hits.value = []
    searched.value = false
    truncated.value = false
    await nextTick()
    input.value?.focus()
  }
}

async function search() {
  const term = query.value.trim()
  if (!term) return
  await fetchForTab(signal => api.search(term, signal), result => {
    hits.value = result.hits
    truncated.value = result.truncated
    searched.value = true
  })
}

async function visitBookmark(item: Bookmark) {
  failure.value = ''
  try {
    const target = await api.checkReference(item.reference)
    if (!disposed && selectedTab.value === 'bookmarks') emit('navigate', target)
  } catch (cause) {
    if (!disposed && selectedTab.value === 'bookmarks') report(cause)
  }
}

async function removeBookmark(item: Bookmark) {
  failure.value = ''
  try {
    await api.deleteBookmark(item.id)
    if (!disposed && selectedTab.value === 'bookmarks') await loadBookmarks()
  } catch (cause) {
    if (!disposed && selectedTab.value === 'bookmarks') report(cause)
  }
}
</script>

<template>
  <aside id="navigation" class="navigation" aria-label="书籍导航">
    <div class="tabbar" role="tablist" aria-label="导航方式">
      <button v-for="tab in tabs" :key="tab.id" role="tab" :data-nav="tab.id" :aria-selected="selectedTab === tab.id" @click="choose(tab.id)">{{ tab.label }}</button>
    </div>
    <form id="search-form" :hidden="selectedTab !== 'search'" @submit.prevent="search">
      <label class="sr-only" for="search-input">书内全文搜索</label>
      <input id="search-input" ref="input" v-model="query" type="search" placeholder="搜索书内文字…" maxlength="200">
      <button :disabled="loading">搜索</button>
    </form>
    <div id="nav-results" class="nav-results" role="tabpanel" :aria-busy="loading">
      <p v-if="failure" role="alert">{{ failure }}</p>
      <template v-if="selectedTab === 'outline'">
        <p v-if="error" role="alert">{{ error }}</p>
        <div v-for="node in visibleNodes" :key="node.id" class="toc-row" :class="{ active: active.has(node.id) }"
             :data-depth="node.depth" :data-id="node.id"
             :style="{ paddingLeft: Math.min(node.depth, 5) * 12 + 'px', '--toc-title-size': 13.5 - Math.min(node.depth, 4) * 0.5 + 'px', '--toc-fold-size': 15.5 - Math.min(node.depth, 4) * 0.5 + 'px' }">
          <button v-if="childParents.has(node.id)" class="toc-fold" type="button" :aria-expanded="expanded(node)"
                  :aria-label="'折叠或展开 ' + node.title" @click="overrides.set(node.id, !expanded(node))">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="expanded(node) ? 'M6 9l6 6 6-6' : 'M9 6l6 6-6 6'" /></svg>
          </button>
          <span v-else class="toc-fold" />
          <button type="button" :title="node.path.join(' - ')" @click="emit('navigate', { chapterIndex: node.chapter_idx, paragraphIndex: node.paragraph_index })">{{ node.title }}</button>
        </div>
      </template>
      <template v-else-if="selectedTab === 'search'">
        <div v-for="(hit, index) in hits" :key="index" class="search-result">
          <button class="search-hit" type="button" @click="emit('navigate', hit, true)">
            <span v-if="hit.matchStart !== null && hit.matchLength > 0" class="search-excerpt">{{ hit.excerpt.slice(0, hit.matchStart) }}<mark>{{ hit.excerpt.slice(hit.matchStart, hit.matchStart + hit.matchLength) }}</mark>{{ hit.excerpt.slice(hit.matchStart + hit.matchLength) }}</span>
            <span v-else class="search-excerpt">{{ hit.excerpt }}</span>
          </button>
        </div>
        <p v-if="searched && !hits.length" class="muted">没有找到匹配文字</p>
        <p v-if="truncated" class="muted">结果较多，请缩小搜索范围</p>
      </template>
      <template v-else>
        <p v-if="loadedBookmarks && !bookmarks.length" class="muted">在阅读位置点击“添加书签”。</p>
        <div v-for="item in bookmarks" :key="item.id" class="bookmark-row">
          <button type="button" @click="visitBookmark(item)">{{ item.valid ? item.label : '引用失效 · ' + item.label }}</button>
          <button type="button" @click="removeBookmark(item)">删除</button>
        </div>
      </template>
    </div>
    <footer class="nav-footer">
      <div class="chapter-pager">
        <button id="previous" class="pager-button" aria-label="上一章" :disabled="chapterIndex === undefined || chapterIndex === 0" @click="step(-1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-9 7 9 7z" fill="currentColor" stroke="none" /></svg>
        </button>
        <span id="chapter-counter">{{ chapterIndex === undefined ? '' : (chapterIndex + 1) + ' / ' + chapterCount + ' 章' }}</span>
        <button id="next" class="pager-button" aria-label="下一章" :disabled="chapterIndex === undefined || chapterIndex + 1 >= chapterCount" @click="step(1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l9 7-9 7z" fill="currentColor" stroke="none" /></svg>
        </button>
      </div>
    </footer>
    <slot name="resize" />
  </aside>
</template>
