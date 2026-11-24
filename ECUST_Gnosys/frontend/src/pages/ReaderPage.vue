<script setup lang="ts">
import ReaderWorkspace from '../widgets/reader-workspace/ReaderWorkspace.vue'

defineProps<{ bookId: string; initialChapter: number; noteMode: boolean }>()
</script>

<template>
  <ReaderWorkspace :book-id="bookId" :initial-chapter="initialChapter" :note-mode="noteMode" />
</template>
