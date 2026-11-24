<script setup lang="ts">
import { LibraryView } from '../features/library'

defineProps<{ release?: { version: string; changelog: { version: string; date: string; changes: string[] }[] } }>()
</script>

<template><LibraryView :release="release" /></template>
