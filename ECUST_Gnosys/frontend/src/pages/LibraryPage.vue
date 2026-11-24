<script setup lang="ts">
import { LibraryView } from '../features/library'

defineProps<{ prefix: string; release?: { version: string; changelog: { version: string; date: string; changes: string[] }[] } }>()
</script>

<template><LibraryView :prefix="prefix" :release="release" /></template>
