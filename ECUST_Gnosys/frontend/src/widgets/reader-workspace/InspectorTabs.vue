<script setup lang="ts">
import type { NotesLayer } from '../../entities/notes'

defineProps<{ panel: 'chat' | 'note' | 'runs'; layer: NotesLayer }>()
const emit = defineEmits<{ panel: ['chat' | 'note' | 'runs']; layer: [layer: NotesLayer] }>()
const layers = [{ label: '全书层', id: 'L1' }, { label: '章节层', id: 'L2' }, { label: '语义层', id: 'L3' }, { label: '概念层', id: 'L4' }] as const

function pickLayer(layer: NotesLayer, event: MouseEvent) {
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.blur()
  emit('layer', layer)
}
</script>

<template>
  <div class="tabbar" role="tablist" aria-label="辅助阅读面板">
    <button role="tab" data-panel="chat" :aria-selected="panel === 'chat'" @click="emit('panel', 'chat')">对话</button>
    <div class="tab-dropdown">
      <button role="tab" data-panel="note" :aria-selected="panel === 'note'" @click="emit('panel', 'note')">四层笔记</button>
      <div class="layer-menu" role="menu" aria-label="笔记层级">
        <button v-for="item in layers" :key="item.id" type="button" role="menuitem" :data-note-layer="item.id"
                :aria-selected="item.id === layer" @click="pickLayer(item.id, $event)">{{ item.label }}</button>
      </div>
    </div>
    <button role="tab" data-panel="runs" :aria-selected="panel === 'runs'" @click="emit('panel', 'runs')">任务与待核稿</button>
  </div>
</template>
