<!-- 职责：将页面参数传给书库功能视图。 -->
<script setup lang="ts">
import { LibraryView } from '../features/library'  // 注：引入此文件依赖的模块 ../features/library

defineProps<{ release?: { version: string; changelog: { version: string; date: string; changes: string[] }[] } }>()  // 注：将「defineProps」传入当前表达式
</script>

<template><LibraryView :release="release" /></template>
