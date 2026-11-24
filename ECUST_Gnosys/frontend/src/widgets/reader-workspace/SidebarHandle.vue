<script setup lang="ts">
import { onScopeDispose } from 'vue'
import type { Sidebar } from './useWorkspaceLayout'

const props = defineProps<{ side: Sidebar; width: number; min: number; max: number; adjustable: boolean }>()
const emit = defineEmits<{ width: [value: number, persist: boolean]; drag: [value: boolean] }>()
let drag: { id: number; x: number; width: number; last: number; element: HTMLElement } | undefined
const direction = () => props.side === 'nav' ? 1 : -1

function start(event: PointerEvent) {
  if (event.button !== 0 || !props.adjustable || !(event.currentTarget instanceof HTMLElement)) return
  event.preventDefault()
  const element = event.currentTarget
  element.setPointerCapture(event.pointerId)
  drag = { id: event.pointerId, x: event.clientX, width: props.width, last: props.width, element }
  emit('drag', true)
}

function move(event: PointerEvent) {
  if (!drag || drag.id !== event.pointerId) return
  drag.last = drag.width + (event.clientX - drag.x) * direction()
  if (drag.last < props.min) {
    emit('width', drag.last, false)
    finish(false)
  } else emit('width', drag.last, false)
}

function finish(persist: boolean) {
  const current = drag
  if (!current) return
  drag = undefined
  if (current.element.hasPointerCapture(current.id)) current.element.releasePointerCapture(current.id)
  if (persist) emit('width', current.last, true)
  emit('drag', false)
}

function keyboard(event: KeyboardEvent) {
  if (!props.adjustable || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
  event.preventDefault()
  emit('width', props.width + 16 * direction() * (event.key === 'ArrowRight' ? 1 : -1), true)
}

onScopeDispose(() => finish(false))
</script>

<template>
  <div :id="side === 'nav' ? 'nav-resize' : 'panel-resize'" class="resize-handle" role="separator"
       :hidden="!adjustable" aria-orientation="vertical" :aria-controls="side === 'nav' ? 'navigation' : 'inspector'"
       :aria-label="side === 'nav' ? '调整目录宽度' : '调整对话与笔记面板宽度'"
       :aria-valuemin="min" :aria-valuemax="max" :aria-valuenow="width"
       title="拖动调整宽度；拖到最窄处自动收起" tabindex="0"
       @pointerdown="start" @pointermove="move" @pointerup="finish(true)" @pointercancel="finish(true)"
       @lostpointercapture="finish(false)" @keydown="keyboard" />
</template>
