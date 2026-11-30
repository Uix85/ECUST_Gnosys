<!-- 职责：显示对话消息、引用、执行轨迹和重试操作。 -->
<script setup lang="ts">
import { ref, watch } from 'vue'  // 注：引入此文件依赖的模块 vue
import type { Position, ReadingReference } from '../../entities/source'  // 注：类型检查时引入 ../../entities/source
import { positionFromHash } from '../../entities/source'  // 注：引入此文件依赖的模块 ../../entities/source
import MarkdownContent from '../../shared/content/MarkdownContent.vue'  // 注：引入此文件依赖的模块 ../../shared/content/MarkdownContent.vue
import ReferenceChip from './ReferenceChip.vue'  // 注：引入此文件依赖的模块 ./ReferenceChip.vue
import type { ChatController } from './useChat'  // 注：类型检查时引入 ./useChat

const props = defineProps<{ model: ChatController }>()  // 注：声明组件输入，数据由使用此组件的父层传入
const emit = defineEmits<{  // 注：声明组件向父层报告的事件及载荷
  navigate: [position: Position]  // 注：提供字段「navigate」
  visit: [reference: ReadingReference]  // 注：提供字段「访问」
  save: [message: { id: string; content: string }]  // 注：提供字段「保存」
}>()  // 注：续写多行表达式或类型定义
const { messages, loading, key } = props.model  // 注：从现有数据或控制器取出本处需要的字段
const container = ref<HTMLElement>()  // 注：初始化「container」
const stick = ref(true)  // 注：初始化「stick」
const active = (status: string) => status === 'queued' || status === 'running'  // 注：初始化「当前活动项」
const toolStates: Record<string, string> = { running: '进行中', ok: '完成', error: '失败', blocked: '已拦截' }  // 注：初始化「toolStates」

watch(key, () => { stick.value = true })  // 注：调用 watch 处理当前步骤
watch(messages, () => {  // 注：调用 watch 处理当前步骤
  const box = container.value  // 注：初始化「box」
  if (box && stick.value) box.scrollTop = box.scrollHeight  // 注：依据此条件决定是否执行相关操作
}, { flush: 'post' })  // 注：续写多行表达式或类型定义

function observeScroll() {  // 注：声明负责观察滚动的函数
  const box = container.value  // 注：初始化「box」
  if (box) stick.value = box.scrollHeight - box.scrollTop - box.clientHeight < 200  // 注：依据此条件决定是否执行相关操作
}  // 注：结束当前语法块、列表或调用

function followLink(event: MouseEvent) {  // 注：声明负责followLink的函数
  if (!(event.target instanceof Element)) return  // 注：条件满足时提前返回，跳过后续操作
  const href = event.target.closest('a')?.getAttribute('href')  // 注：初始化「href」
  if (!href || !/^#source=\d+:\d+$/.test(href)) return  // 注：条件满足时提前返回，跳过后续操作
  event.preventDefault()  // 注：由组件接管该操作并取消浏览器默认行为
  emit('navigate', positionFromHash(href, 0))  // 注：调用 emit 处理当前步骤
}  // 注：结束当前语法块、列表或调用

function argsSummary(args: Readonly<Record<string, unknown>>) {  // 注：声明负责argsSummary的函数
  return Object.entries(args).map(([key, value]) => {  // 注：返回当前计算的结果
    const text = (typeof value === 'string' ? value : JSON.stringify(value) ?? '').replace(/\s+/g, ' ').trim()  // 注：初始化「文本」
    return text ? key + '=' + (text.length > 90 ? text.slice(0, 87) + '…' : text) : ''  // 注：返回当前计算的结果
  }).filter(Boolean).join(', ')  // 注：续写多行表达式或类型定义
}  // 注：结束当前语法块、列表或调用

function traceLabel(reasoning: string, toolCount: number) {  // 注：声明负责执行轨迹标签的函数
  if (toolCount) return (reasoning.trim() ? '思考过程与工具调用' : '工具调用') + '（' + toolCount + ' 次）'  // 注：条件满足时提前返回，跳过后续操作
  return '思考过程'  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

function copy(content: string) {  // 注：声明负责copy的函数
  void navigator.clipboard.writeText(content).catch(() => {})  // 注：调用 navigator.clipboard.writeText 处理当前步骤
}  // 注：结束当前语法块、列表或调用
</script>

<!--
模板逐行注释。T001 对应下方 <template>，空行占用行号。
T001  进入或结束由 Vue 编译的组件模板
T002  div（messages），绑定 scroll.passive → observeScroll、click → followLink
T003  p（muted），按条件切换，显示「正在载入对话…」
T004  div（empty-state），按条件切换，显示「G」
T005  section（message），逐项生成，动态设置 id、key、class
T006  div（message-role），插入当前页面或组件数据
T007  details（chat-trace），按条件切换，动态设置 open
T008  summary（chat-trace-summary），插入当前页面或组件数据
T009  放置 div（chat-trace-body） 节点
T010  pre（chat-trace-reasoning），按条件切换，插入当前页面或组件数据
T011  ol（chat-trace-tools），按条件切换
T012  li（chat-trace-tool），逐项生成，动态设置 key、class、data-tool-id
T013  span（chat-trace-tool-name），插入当前页面或组件数据
T014  span（chat-trace-tool-args），按条件切换，插入当前页面或组件数据
T015  span（chat-trace-tool-status），插入当前页面或组件数据
T016  span（chat-trace-tool-error），按条件切换，插入当前页面或组件数据
T017  关闭 li 元素，结束该结构的内容
T018  关闭 ol 元素，结束该结构的内容
T019  关闭 div 元素，结束该结构的内容
T020  关闭 details 元素，结束该结构的内容
T021  MarkdownContent（message-content），动态设置 text
T022  放置 div（reference-chips） 节点
T023  ReferenceChip，逐项生成，绑定 visit → emit('visit', $event)，动态设置 key、reference
T024  关闭 div 元素，结束该结构的内容
T025  p（message-error），按条件切换，插入当前页面或组件数据
T026  div（message-actions），按条件切换
T027  template，按条件切换
T028  button，绑定 click → copy(message.content)，显示「复制」
T029  button，绑定 click → emit('save', { id: message.id, content: m…，显示「保存为笔记」
T030  进入或结束由 Vue 编译的组件模板
T031  button，按条件切换，绑定 click → model.retry(message.id)，显示「重试」
T032  关闭 div 元素，结束该结构的内容
T033  关闭 section 元素，结束该结构的内容
T034  关闭 div 元素，结束该结构的内容
T035  进入或结束由 Vue 编译的组件模板
-->
<template>
  <div id="messages" ref="container" class="messages" @scroll.passive="observeScroll" @click="followLink">
    <p v-if="loading && !messages.length" class="muted">正在载入对话…</p>
    <div v-else-if="!messages.length" class="empty-state"><span class="empty-mark">G</span><h2>从原文开始思考</h2><p>划选原文，或用 @ 引用章、节、子节。对话随书保存。</p></div>
    <section v-for="message in messages" :id="'message-' + message.id" :key="message.id" class="message" :class="message.role">
      <div class="message-role">{{ message.role === 'user' ? '读者' : 'Gnosys Agent · ' + message.status }}</div>
      <details v-if="message.role === 'assistant' && (message.reasoning || message.tools.length)" class="chat-trace" :open="active(message.status)">
        <summary class="chat-trace-summary">{{ traceLabel(message.reasoning, message.tools.length) }}</summary>
        <div class="chat-trace-body">
          <pre v-if="message.reasoning" class="chat-trace-reasoning">{{ message.reasoning }}</pre>
          <ol v-if="message.tools.length" class="chat-trace-tools">
            <li v-for="tool in message.tools" :key="tool.id" class="chat-trace-tool" :class="tool.status" :data-tool-id="tool.id">
              <span class="chat-trace-tool-name">{{ tool.tool || '工具' }}</span>
              <span v-if="argsSummary(tool.args)" class="chat-trace-tool-args">{{ argsSummary(tool.args) }}</span>
              <span class="chat-trace-tool-status">{{ toolStates[tool.status] }}</span>
              <span v-if="tool.error" class="chat-trace-tool-error">{{ tool.error }}</span>
            </li>
          </ol>
        </div>
      </details>
      <MarkdownContent class="message-content" :text="message.content" />
      <div class="reference-chips">
        <ReferenceChip v-for="(reference, index) in message.references" :key="index" :reference="reference" @visit="emit('visit', $event)" />
      </div>
      <p v-if="message.error" class="message-error">{{ message.error }}</p>
      <div v-if="message.role === 'assistant' && !active(message.status)" class="message-actions">
        <template v-if="message.content.trim()">
          <button @click="copy(message.content)">复制</button>
          <button @click="emit('save', { id: message.id, content: message.content })">保存为笔记</button>
        </template>
        <button v-if="['failed', 'canceled', 'interrupted'].includes(message.status)" @click="model.retry(message.id)">重试</button>
      </div>
    </section>
  </div>
</template>
