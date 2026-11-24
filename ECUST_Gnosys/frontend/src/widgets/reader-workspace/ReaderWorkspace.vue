<script setup lang="ts">
import { onMounted, onScopeDispose, ref } from 'vue'
import { positionFromHash, positionHash, type Position } from '../../entities/source'
import { ChapterView, OutlinePane, useReading } from '../../features/reading'
import SettingsIcon from '../../shared/ui/SettingsIcon.vue'

const props = defineProps<{ bookId: string; initialChapter: number; prefix: string }>()
const { current, outline, loading, error, outlineError, loadOutline, navigate } = useReading(props.bookId)
const narrow = window.matchMedia('(max-width: 800px)')
const showOutline = ref(!narrow.matches)
const updateLayout = () => { showOutline.value = !narrow.matches }
narrow.addEventListener('change', updateLayout)
const routeBack = () => location.pathname + location.search + location.hash

async function open(target: Position, updateUrl: boolean) {
  const position = await navigate(target)
  if (!position) return
  if (updateUrl) history.replaceState({}, '', `${props.prefix}/read/${encodeURIComponent(props.bookId)}/${position.chapterIndex}${positionHash(position)}`)
  document.title = `${current.value?.chapter.title ?? '阅读器'} · Gnosys`
}

function restore() {
  const chapter = current.value?.position.chapterIndex ?? props.initialChapter
  void open(positionFromHash(location.hash, chapter), false)
}

onMounted(() => {
  window.addEventListener('hashchange', restore)
  void loadOutline()
  restore()
})
onScopeDispose(() => {
  narrow.removeEventListener('change', updateLayout)
  window.removeEventListener('hashchange', restore)
})
</script>

<template>
  <div class="workspace" :class="{ 'no-navigation': !showOutline }">
    <aside class="function-board" aria-label="阅读功能区">
      <div class="function-top">
        <a class="icon-button rail-button" :href="prefix + '/'" aria-label="返回书库" title="返回书库"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5"/><path d="M11 18l-6-6 6-6"/></svg></a>
        <button class="icon-button rail-button" aria-controls="navigation" :aria-expanded="showOutline" aria-label="左侧栏" title="左侧栏" @click="showOutline = !showOutline">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>
        </button>
      </div>
      <div class="function-divider rail-settings-divider"></div>
      <a class="icon-button rail-button" :href="prefix + '/settings?from=' + encodeURIComponent(routeBack())" aria-label="设置" title="设置"><SettingsIcon /></a>
    </aside>
    <OutlinePane :outline="outline" :position="current?.position" :chapter-count="current?.chapter.total ?? 0"
                 :error="outlineError" @navigate="open($event, true)" />
    <ChapterView :book-id="bookId" :chapter="current?.chapter" :position="current?.position"
                 :navigation-id="current?.navigationId" :loading="loading" :error="error" />
  </div>
</template>
