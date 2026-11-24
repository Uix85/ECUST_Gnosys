<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import type { OutlineReference, ReadingReference } from '../../entities/source'
import ReferenceChip from './ReferenceChip.vue'
import type { ChatController } from './useChat'

const props = defineProps<{ model: ChatController; outline: readonly OutlineReference[] }>()
const emit = defineEmits<{ visit: [reference: ReadingReference] }>()
const { draft, thread, key, sending, loading, answering, needsSync } = props.model
const input = ref<HTMLTextAreaElement>()
const menu = ref<HTMLElement>()
interface Mention {
  start: number
  end: number
  index: number
  candidates: readonly OutlineReference[]
}
const mention = ref<Mention>()
watch(key, () => { mention.value = undefined })
watch(thread, value => { if (value) void nextTick(() => input.value?.focus()) })
watch(() => draft.value.references.length, (value, previous) => {
  if (value > previous && thread.value) void nextTick(() => input.value?.focus())
})

function handleInput() {
  const textarea = input.value
  if (!textarea) return
  const text = textarea.value
  const cursor = textarea.selectionStart
  props.model.setText(text)
  const match = /(?:^|\s)@([^@\n]*)$/.exec(text.slice(0, cursor))
  if (!match) { mention.value = undefined; return }
  const query = match[1].toLowerCase()
  mention.value = {
    start: cursor - match[1].length - 1, end: cursor, index: 0,
    candidates: props.outline.filter(node => node.label.toLowerCase().includes(query)).slice(0, 60),
  }
}

async function pick(index: number) {
  const active = mention.value
  const reference = active?.candidates[index]
  if (!active || !reference || !input.value) return
  props.model.setText(input.value.value.slice(0, active.start) + input.value.value.slice(active.end))
  props.model.addReferences([reference])
  mention.value = undefined
  await nextTick()
  input.value?.focus()
  input.value?.setSelectionRange(active.start, active.start)
}

function keydown(event: KeyboardEvent) {
  if (event.isComposing) return
  const active = mention.value
  if (active) {
    if (event.key === 'Escape') {
      event.preventDefault()
      mention.value = undefined
      return
    }
    if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && active.candidates.length > 0) {
      event.preventDefault()
      const offset = event.key === 'ArrowUp' ? -1 : 1
      active.index = (active.index + offset + active.candidates.length) % active.candidates.length
      menu.value?.querySelector('#mention-' + active.index)?.scrollIntoView({ block: 'nearest' })
      return
    }
    if (event.key === 'Enter' && active.candidates.length > 0) {
      event.preventDefault()
      void pick(active.index)
      return
    }
  }
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    submit()
  }
}

function submit() {
  mention.value = undefined
  void props.model.send()
}
</script>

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
