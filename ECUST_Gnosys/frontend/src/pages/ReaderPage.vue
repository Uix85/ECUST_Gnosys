<script setup lang="ts">
import ReaderWorkspace from '../widgets/reader-workspace/ReaderWorkspace.vue'

defineProps<{ bookId: string; initialChapter: number; prefix: string }>()
</script>

<template>
  <ReaderWorkspace :book-id="bookId" :initial-chapter="initialChapter" :prefix="prefix" />
</template>
