<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Position, ReadingReference } from '../../entities/source'
import { positionFromHash } from '../../entities/source'
import MarkdownContent from '../../shared/content/MarkdownContent.vue'
import ReferenceChip from './ReferenceChip.vue'
import type { ChatController } from './useChat'

const props = defineProps<{ model: ChatController }>()
const emit = defineEmits<{
  navigate: [position: Position]
  visit: [reference: ReadingReference]
  save: [message: { id: string; content: string }]
}>()
const { messages, loading, key } = props.model
const container = ref<HTMLElement>()
const stick = ref(true)
const active = (status: string) => status === 'queued' || status === 'running'
const toolStates: Record<string, string> = { running: '进行中', ok: '完成', error: '失败', blocked: '已拦截' }

watch(key, () => { stick.value = true })
watch(messages, () => {
  const box = container.value
  if (box && stick.value) box.scrollTop = box.scrollHeight
}, { flush: 'post' })

function observeScroll() {
  const box = container.value
  if (box) stick.value = box.scrollHeight - box.scrollTop - box.clientHeight < 200
}

function followLink(event: MouseEvent) {
  if (!(event.target instanceof Element)) return
  const href = event.target.closest('a')?.getAttribute('href')
  if (!href || !/^#source=\d+:\d+$/.test(href)) return
  event.preventDefault()
  emit('navigate', positionFromHash(href, 0))
}

function argsSummary(args: Readonly<Record<string, unknown>>) {
  return Object.entries(args).map(([key, value]) => {
    const text = (typeof value === 'string' ? value : JSON.stringify(value) ?? '').replace(/\s+/g, ' ').trim()
    return text ? key + '=' + (text.length > 90 ? text.slice(0, 87) + '…' : text) : ''
  }).filter(Boolean).join(', ')
}

function traceLabel(reasoning: string, toolCount: number) {
  if (toolCount) return (reasoning.trim() ? '思考过程与工具调用' : '工具调用') + '（' + toolCount + ' 次）'
  return '思考过程'
}

function copy(content: string) {
  void navigator.clipboard.writeText(content).catch(() => {})
}
</script>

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
