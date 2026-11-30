<!-- 职责：管理问题输入、引用标签、目录补全和发送键盘操作。 -->
<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'  // 注：引入此文件依赖的模块 vue
import type { OutlineReference, ReadingReference } from '../../entities/source'  // 注：类型检查时引入 ../../entities/source
import ReferenceChip from './ReferenceChip.vue'  // 注：引入此文件依赖的模块 ./ReferenceChip.vue
import type { ChatController } from './useChat'  // 注：类型检查时引入 ./useChat

const props = defineProps<{ model: ChatController; outline: readonly OutlineReference[] }>()  // 注：声明组件输入，数据由使用此组件的父层传入
const emit = defineEmits<{ visit: [reference: ReadingReference] }>()  // 注：声明组件向父层报告的事件及载荷
const { draft, thread, key, sending, loading, answering, needsSync } = props.model  // 注：从现有数据或控制器取出本处需要的字段
const input = ref<HTMLTextAreaElement>()  // 注：初始化「输入项」
const menu = ref<HTMLElement>()  // 注：初始化「菜单」
interface Mention {  // 注：定义 Mention 的类型约束
  start: number  // 注：提供字段「开始」
  end: number  // 注：提供字段「结束」
  index: number  // 注：提供字段「索引」
  candidates: readonly OutlineReference[]  // 注：提供字段「候选项」
}  // 注：结束当前语法块、列表或调用
const mention = ref<Mention>()  // 注：初始化「引用补全」
watch(key, () => { mention.value = undefined })  // 注：调用 watch 处理当前步骤
watch(thread, value => { if (value) void nextTick(() => input.value?.focus()) })  // 注：调用 watch 处理当前步骤
watch(() => draft.value.references.length, (value, previous) => {  // 注：调用 watch 处理当前步骤
  if (value > previous && thread.value) void nextTick(() => input.value?.focus())  // 注：依据此条件决定是否执行相关操作
})  // 注：结束当前语法块、列表或调用

function handleInput() {  // 注：同步输入内容，并按光标之前的 @ 文本生成目录候选
  const textarea = input.value  // 注：初始化「textarea」
  if (!textarea) return  // 注：条件满足时提前返回，跳过后续操作
  const text = textarea.value  // 注：初始化「文本」
  const cursor = textarea.selectionStart  // 注：初始化「游标」
  props.model.setText(text)  // 注：调用 props.model.setText 处理当前步骤
  const match = /(?:^|\s)@([^@\n]*)$/.exec(text.slice(0, cursor))  // 注：初始化「匹配」
  if (!match) { mention.value = undefined; return }  // 注：依据此条件决定是否执行相关操作
  const query = match[1].toLowerCase()  // 注：初始化「查询」
  mention.value = {  // 注：更新「引用补全」
    start: cursor - match[1].length - 1, end: cursor, index: 0,  // 注：提供字段「开始」
    candidates: props.outline.filter(node => node.label.toLowerCase().includes(query)).slice(0, 60),  // 注：提供字段「候选项」
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

async function pick(index: number) {  // 注：用选中的目录节点替换临时 @ 文本并恢复输入光标
  const active = mention.value  // 注：初始化「当前活动项」
  const reference = active?.candidates[index]  // 注：初始化「引用」
  if (!active || !reference || !input.value) return  // 注：条件满足时提前返回，跳过后续操作
  props.model.setText(input.value.value.slice(0, active.start) + input.value.value.slice(active.end))  // 注：调用 props.model.setText 处理当前步骤
  props.model.addReferences([reference])  // 注：调用 props.model.addReferences 处理当前步骤
  mention.value = undefined  // 注：更新「引用补全」
  await nextTick()  // 注：等待 Vue 应用当前响应式更新后再访问 DOM
  input.value?.focus()  // 注：调用 input.value?.focus 处理当前步骤
  input.value?.setSelectionRange(active.start, active.start)  // 注：调用 input.value?.setSelectionRange 处理当前步骤
}  // 注：结束当前语法块、列表或调用

function keydown(event: KeyboardEvent) {  // 注：处理补全选项的键盘操作以及发送和换行快捷键
  if (event.isComposing) return  // 注：条件满足时提前返回，跳过后续操作
  const active = mention.value  // 注：初始化「当前活动项」
  if (active) {  // 注：依据此条件决定是否执行相关操作
    if (event.key === 'Escape') {  // 注：依据此条件决定是否执行相关操作
      event.preventDefault()  // 注：由组件接管该操作并取消浏览器默认行为
      mention.value = undefined  // 注：更新「引用补全」
      return  // 注：返回调用处并提前结束处理
    }  // 注：结束当前语法块、列表或调用
    if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && active.candidates.length > 0) {  // 注：依据此条件决定是否执行相关操作
      event.preventDefault()  // 注：由组件接管该操作并取消浏览器默认行为
      const offset = event.key === 'ArrowUp' ? -1 : 1  // 注：初始化「offset」
      active.index = (active.index + offset + active.candidates.length) % active.candidates.length  // 注：更新「active.index」
      menu.value?.querySelector('#mention-' + active.index)?.scrollIntoView({ block: 'nearest' })  // 注：调用 menu.value?.querySelector 处理当前步骤
      return  // 注：返回调用处并提前结束处理
    }  // 注：结束当前语法块、列表或调用
    if (event.key === 'Enter' && active.candidates.length > 0) {  // 注：依据此条件决定是否执行相关操作
      event.preventDefault()  // 注：由组件接管该操作并取消浏览器默认行为
      void pick(active.index)  // 注：调用 pick 处理当前步骤
      return  // 注：返回调用处并提前结束处理
    }  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用
  if (event.key === 'Enter' && !event.shiftKey) {  // 注：依据此条件决定是否执行相关操作
    event.preventDefault()  // 注：由组件接管该操作并取消浏览器默认行为
    submit()  // 注：调用 submit 处理当前步骤
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

function submit() {  // 注：声明负责提交的函数
  mention.value = undefined  // 注：更新「引用补全」
  void props.model.send()  // 注：调用 props.model.send 处理当前步骤
}  // 注：结束当前语法块、列表或调用
</script>

<!--
模板逐行注释。T001 对应下方 <template>，空行占用行号。
T001  进入或结束由 Vue 编译的组件模板
T002  放置 div（composer） 节点
T003  放置 div（reference-chips） 节点
T004  ReferenceChip，逐项生成，动态设置 key、reference
T005  上一行的元素，绑定 visit → emit('visit', $event)、remove → model.removeReference(index)
T006  关闭 div 元素，结束该结构的内容
T007  div（mention-list），动态设置 hidden
T008  template，按条件切换
T009  p（muted），按条件切换，显示「没有匹配目录」
T010  div，逐项生成，动态设置 id、key
T011  上一行的元素，绑定 click → pick(index)，动态设置 aria-selected，插入当前页面或组件数据
T012  进入或结束由 Vue 编译的组件模板
T013  关闭 div 元素，结束该结构的内容
T014  label（sr-only），显示「向阅读 Agent 提问」
T015  textarea（chat-input），动态设置 value
T016  上一行的元素，动态设置 aria-expanded
T017  上一行的元素，动态设置 aria-activedescendant
T018  上一行的元素，绑定 input → handleInput、keydown → keydown
T019  放置 div（composer-footer） 节点
T020  button（export-chat），绑定 click → model.exportThread，显示「导出对话」
T021  span（muted），显示「Enter 发送 · Shift+Enter 换行」
T022  button（stop-chat），绑定 click → model.stop，动态设置 hidden，显示「停止」
T023  button（send-chat），绑定 click → submit，动态设置 disabled，显示「发送」
T024  关闭 div 元素，结束该结构的内容
T025  关闭 div 元素，结束该结构的内容
T026  进入或结束由 Vue 编译的组件模板
-->
<template>
  <div class="composer">
    <div id="reference-chips" class="reference-chips">
      <ReferenceChip v-for="(reference, index) in draft.references" :key="index" :reference="reference" removable
                     @visit="emit('visit', $event)" @remove="model.removeReference(index)" />
    </div>
    <div id="mention-list" ref="menu" role="listbox" aria-label="章节自动补全" :hidden="!mention">
      <template v-if="mention">
        <p v-if="!mention.candidates.length" class="muted">没有匹配目录</p>
        <div v-for="(node, index) in mention.candidates" :id="'mention-' + index" :key="node.nodeId"
             role="option" :aria-selected="mention.index === index" @mousedown.prevent @click="pick(index)">{{ node.label }}</div>
      </template>
    </div>
    <label class="sr-only" for="chat-input">向阅读 Agent 提问</label>
    <textarea id="chat-input" ref="input" rows="3" :value="draft.text" placeholder="向这本书提问，输入 @ 引用章节…"
              aria-controls="mention-list" aria-autocomplete="list" :aria-expanded="!!mention"
              :aria-activedescendant="mention?.candidates.length ? 'mention-' + mention.index : undefined"
              @input="handleInput" @keydown="keydown" />
    <div class="composer-footer">
      <button id="export-chat" @click="model.exportThread">导出对话</button>
      <span class="muted">Enter 发送 · Shift+Enter 换行</span>
      <button id="stop-chat" :hidden="!answering" @click="model.stop">停止</button>
      <button id="send-chat" class="primary" :disabled="!!answering || sending || loading || needsSync" @click="submit">发送</button>
    </div>
  </div>
</template>
