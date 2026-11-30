<!-- 职责：显示右栏选项卡与笔记层级入口。 -->
<script setup lang="ts">
import type { NotesLayer } from '../../entities/notes'  // 注：类型检查时引入 ../../entities/notes

defineProps<{ panel: 'chat' | 'note' | 'runs'; layer: NotesLayer }>()  // 注：将「defineProps」传入当前表达式
const emit = defineEmits<{ panel: ['chat' | 'note' | 'runs']; layer: [layer: NotesLayer] }>()  // 注：声明组件向父层报告的事件及载荷
const layers = [{ label: '全书层', id: 'L1' }, { label: '章节层', id: 'L2' }, { label: '语义层', id: 'L3' }, { label: '概念层', id: 'L4' }] as const  // 注：初始化「layers」

function pickLayer(layer: NotesLayer, event: MouseEvent) {  // 注：声明负责选取笔记层级的函数
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.blur()  // 注：依据此条件决定是否执行相关操作
  emit('layer', layer)  // 注：调用 emit 处理当前步骤
}  // 注：结束当前语法块、列表或调用
</script>

<!--
模板逐行注释。T001 对应下方 <template>，空行占用行号。
T001  进入或结束由 Vue 编译的组件模板
T002  放置 div（tabbar） 节点
T003  button，绑定 click → emit('panel', 'chat')，动态设置 aria-selected，显示「对话」
T004  放置 div（tab-dropdown） 节点
T005  button，绑定 click → emit('panel', 'note')，动态设置 aria-selected，显示「四层笔记」
T006  放置 div（layer-menu） 节点
T007  button，逐项生成，动态设置 key、data-note-layer
T008  上一行的元素，绑定 click → pickLayer(item.id, $event)，动态设置 aria-selected，插入当前页面或组件数据
T009  关闭 div 元素，结束该结构的内容
T010  关闭 div 元素，结束该结构的内容
T011  button，绑定 click → emit('panel', 'runs')，动态设置 aria-selected，显示「任务与待核稿」
T012  关闭 div 元素，结束该结构的内容
T013  进入或结束由 Vue 编译的组件模板
-->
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
