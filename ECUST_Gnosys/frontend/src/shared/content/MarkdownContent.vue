<!-- 职责：在组件内展示净化后的 Markdown 并拦截内部来源链接。 -->
<script setup lang="ts">
import { ref, watch } from 'vue'  // 注：引入此文件依赖的模块 vue

const props = defineProps<{ text: string }>()  // 注：声明组件输入，数据由使用此组件的父层传入
const html = ref('')  // 注：初始化「HTML」
const fallback = ref('')  // 注：初始化「fallback」
watch(() => props.text, async (text, _, onCleanup) => {  // 注：调用 watch 处理当前步骤
  let canceled = false  // 注：初始化「canceled」
  onCleanup(() => { canceled = true })  // 注：调用 onCleanup 处理当前步骤
  if (!text) {  // 注：依据此条件决定是否执行相关操作
    html.value = ''  // 注：更新「HTML」
    fallback.value = ''  // 注：更新「fallback」
    return  // 注：返回调用处并提前结束处理
  }  // 注：结束当前语法块、列表或调用
  try {  // 注：执行可能失败的操作，由后面的异常分支处理
    const { renderMarkdown } = await import('./markdown')  // 注：从现有数据或控制器取出本处需要的字段
    const rendered = await renderMarkdown(text)  // 注：等待「rendered」的异步结果
    if (canceled) return  // 注：条件满足时提前返回，跳过后续操作
    html.value = rendered  // 注：更新「HTML」
    fallback.value = ''  // 注：更新「fallback」
  } catch {  // 注：处理前一步抛出的异常
    if (canceled) return  // 注：条件满足时提前返回，跳过后续操作
    html.value = ''  // 注：更新「HTML」
    fallback.value = text  // 注：更新「fallback」
  }  // 注：结束当前语法块、列表或调用
}, { immediate: true })  // 注：续写多行表达式或类型定义
</script>

<!--
模板逐行注释。T001 对应下方 <template>，空行占用行号。
T001  进入或结束由 Vue 编译的组件模板
T002  div（markdown），按条件切换，插入当前页面或组件数据
T003  div（markdown），按条件切换，将传入的 HTML 写入节点
T004  进入或结束由 Vue 编译的组件模板
-->
<template>
  <div v-if="fallback" class="markdown" style="white-space: pre-wrap">{{ fallback }}</div>
  <div v-else class="markdown" v-html="html" />
</template>
