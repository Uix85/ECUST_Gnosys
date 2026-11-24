<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{ text: string }>()
const html = ref('')
const fallback = ref('')
watch(() => props.text, async (text, _, onCleanup) => {
  let canceled = false
  onCleanup(() => { canceled = true })
  if (!text) {
    html.value = ''
    fallback.value = ''
    return
  }
  try {
    const { renderMarkdown } = await import('./markdown')
    const rendered = await renderMarkdown(text)
    if (canceled) return
    html.value = rendered
    fallback.value = ''
  } catch {
    if (canceled) return
    html.value = ''
    fallback.value = text
  }
}, { immediate: true })
</script>

<template>
  <div v-if="fallback" class="markdown" style="white-space: pre-wrap">{{ fallback }}</div>
  <div v-else class="markdown" v-html="html" />
</template>
