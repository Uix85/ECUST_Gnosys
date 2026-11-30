<!-- 职责：把鼠标拖拽与键盘操作转换成侧栏宽度事件。 -->
<script setup lang="ts">
import { onScopeDispose } from 'vue'  // 注：引入此文件依赖的模块 vue
import type { Sidebar } from './useWorkspaceLayout'  // 注：类型检查时引入 ./useWorkspaceLayout

const props = defineProps<{ side: Sidebar; width: number; min: number; max: number; adjustable: boolean }>()  // 注：声明组件输入，数据由使用此组件的父层传入
const emit = defineEmits<{ width: [value: number, persist: boolean]; drag: [value: boolean] }>()  // 注：声明组件向父层报告的事件及载荷
let drag: { id: number; x: number; width: number; last: number; element: HTMLElement } | undefined  // 注：预留「拖动」供后续流程更新
const direction = () => props.side === 'nav' ? 1 : -1  // 注：初始化「方向」

function start(event: PointerEvent) {  // 注：声明负责开始的函数
  if (event.button !== 0 || !props.adjustable || !(event.currentTarget instanceof HTMLElement)) return  // 注：条件满足时提前返回，跳过后续操作
  event.preventDefault()  // 注：由组件接管该操作并取消浏览器默认行为
  const element = event.currentTarget  // 注：初始化「element」
  element.setPointerCapture(event.pointerId)  // 注：调用 element.setPointerCapture 处理当前步骤
  drag = { id: event.pointerId, x: event.clientX, width: props.width, last: props.width, element }  // 注：更新「拖动」
  emit('drag', true)  // 注：调用 emit 处理当前步骤
}  // 注：结束当前语法块、列表或调用

function move(event: PointerEvent) {  // 注：声明负责move的函数
  if (!drag || drag.id !== event.pointerId) return  // 注：条件满足时提前返回，跳过后续操作
  drag.last = drag.width + (event.clientX - drag.x) * direction()  // 注：更新「drag.last」
  if (drag.last < props.min) {  // 注：依据此条件决定是否执行相关操作
    emit('width', drag.last, false)  // 注：调用 emit 处理当前步骤
    finish(false)  // 注：调用 finish 处理当前步骤
  } else emit('width', drag.last, false)  // 注：进入前述条件未满足时的分支
}  // 注：结束当前语法块、列表或调用

function finish(persist: boolean) {  // 注：声明负责finish的函数
  const current = drag  // 注：初始化「当前项」
  if (!current) return  // 注：条件满足时提前返回，跳过后续操作
  drag = undefined  // 注：更新「拖动」
  if (current.element.hasPointerCapture(current.id)) current.element.releasePointerCapture(current.id)  // 注：依据此条件决定是否执行相关操作
  if (persist) emit('width', current.last, true)  // 注：依据此条件决定是否执行相关操作
  emit('drag', false)  // 注：调用 emit 处理当前步骤
}  // 注：结束当前语法块、列表或调用

function keyboard(event: KeyboardEvent) {  // 注：声明负责键盘的函数
  if (!props.adjustable || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return  // 注：条件满足时提前返回，跳过后续操作
  event.preventDefault()  // 注：由组件接管该操作并取消浏览器默认行为
  emit('width', props.width + 16 * direction() * (event.key === 'ArrowRight' ? 1 : -1), true)  // 注：调用 emit 处理当前步骤
}  // 注：结束当前语法块、列表或调用

onScopeDispose(() => finish(false))  // 注：登记组件作用域销毁时的资源清理
</script>

<!--
模板逐行注释。T001 对应下方 <template>，空行占用行号。
T001  进入或结束由 Vue 编译的组件模板
T002  div（resize-handle），动态设置 id
T003  上一行的元素，动态设置 hidden、aria-controls
T004  上一行的元素，动态设置 aria-label
T005  上一行的元素，动态设置 aria-valuemin、aria-valuemax、aria-valuenow
T006  继续声明元素属性
T007  上一行的元素，绑定 pointerdown → start、pointermove → move、pointerup → finish(true)、pointercancel → finish(true)
T008  上一行的元素，绑定 lostpointercapture → finish(false)、keydown → keyboard
T009  进入或结束由 Vue 编译的组件模板
-->
<template>
  <div :id="side === 'nav' ? 'nav-resize' : 'panel-resize'" class="resize-handle" role="separator"
       :hidden="!adjustable" aria-orientation="vertical" :aria-controls="side === 'nav' ? 'navigation' : 'inspector'"
       :aria-label="side === 'nav' ? '调整目录宽度' : '调整对话与笔记面板宽度'"
       :aria-valuemin="min" :aria-valuemax="max" :aria-valuenow="width"
       title="拖动调整宽度；拖到最窄处自动收起" tabindex="0"
       @pointerdown="start" @pointermove="move" @pointerup="finish(true)" @pointercancel="finish(true)"
       @lostpointercapture="finish(false)" @keydown="keyboard" />
</template>
