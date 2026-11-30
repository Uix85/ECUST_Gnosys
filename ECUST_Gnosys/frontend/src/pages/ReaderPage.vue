<!-- 职责：传递书籍、初始章节与笔记模式并按书切换工作区实例。 -->
<script setup lang="ts">
import ReaderWorkspace from '../widgets/reader-workspace/ReaderWorkspace.vue'  // 注：引入此文件依赖的模块 ../widgets/reader-workspace/ReaderWorkspace.vue

defineProps<{ bookId: string; initialChapter: number; noteMode: boolean }>()  // 注：将「defineProps」传入当前表达式
</script>

<!--
模板逐行注释。T001 对应下方 <template>，空行占用行号。
T001  进入或结束由 Vue 编译的组件模板
T002  ReaderWorkspace，动态设置 book-id、initial-chapter、note-mode
T003  进入或结束由 Vue 编译的组件模板
-->
<template>
  <ReaderWorkspace :book-id="bookId" :initial-chapter="initialChapter" :note-mode="noteMode" />
</template>
