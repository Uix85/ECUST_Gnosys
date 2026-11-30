<!-- 职责：显示单个引用及失效状态，发出访问或删除事件。 -->
<script setup lang="ts">
import { computed } from 'vue'  // 注：引入此文件依赖的模块 vue
import type { ReadingReference } from '../../entities/source'  // 注：类型检查时引入 ../../entities/source

const props = defineProps<{ reference: ReadingReference; removable?: boolean }>()  // 注：声明组件输入，数据由使用此组件的父层传入
const emit = defineEmits<{ visit: [reference: ReadingReference]; remove: [] }>()  // 注：声明组件向父层报告的事件及载荷
const label = computed(() => (props.reference.valid === false ? '已失效 · ' : '') + props.reference.label)  // 注：初始化「标签」
</script>

<!--
模板逐行注释。T001 对应下方 <template>，空行占用行号。
T001  进入或结束由 Vue 编译的组件模板
T002  span（reference-chip），动态设置 class、title
T003  button，绑定 click → emit('visit', reference)，插入当前页面或组件数据
T004  button（reference-remove），按条件切换，绑定 click → emit('remove')，动态设置 aria-label，显示「×」
T005  关闭 span 元素，结束该结构的内容
T006  进入或结束由 Vue 编译的组件模板
-->
<template>
  <span class="reference-chip" :class="{ invalid: reference.valid === false }" :title="label">
    <button type="button" @click="emit('visit', reference)">{{ label }}</button>
    <button v-if="removable" class="reference-remove" type="button" :aria-label="'移除引用 ' + label" @click="emit('remove')">×</button>
  </span>
</template>
