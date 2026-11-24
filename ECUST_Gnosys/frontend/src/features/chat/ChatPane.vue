<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, watch } from 'vue'
import type { OutlineReference, Position, ReadingReference } from '../../entities/source'
import TextEntryDialog from '../../shared/ui/TextEntryDialog.vue'
import ChatComposer from './ChatComposer.vue'
import ChatMessages from './ChatMessages.vue'
import type { Session } from './chatApi'
import type { ChatController } from './useChat'

const props = defineProps<{ model: ChatController; outline: readonly OutlineReference[] }>()
const emit = defineEmits<{
  navigate: [position: Position]
  visit: [reference: ReadingReference]
  save: [message: { id: string; content: string }]
}>()
const { current, loadedList, sessions, thread, key, sending, status, needsSync } = props.model
const newMessage = ref('')
const menu = ref<{ session: Session; x: number; y: number }>()
const menuElement = ref<HTMLElement>()
const title = ref<HTMLElement>()
const renameDialog = ref<InstanceType<typeof TextEntryDialog>>()
const editingTitle = ref(false)
const heading = computed(() => current.value?.title ?? '新对话')

function sessionTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const now = new Date()
  if (date.toDateString() === now.toDateString()) {
    return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0')
  }
  return (date.getFullYear() === now.getFullYear() ? '' : date.getFullYear() + '年') +
    (date.getMonth() + 1) + '月' + date.getDate() + '日'
}

function closeMenu() { menu.value = undefined }
function outside(event: Event) {
  if (event.target instanceof Node && !menuElement.value?.contains(event.target)) closeMenu()
}
function escape(event: KeyboardEvent) { if (event.key === 'Escape') closeMenu() }
window.addEventListener('resize', closeMenu)
document.addEventListener('click', outside)
document.addEventListener('keydown', escape)
onScopeDispose(() => {
  window.removeEventListener('resize', closeMenu)
  document.removeEventListener('click', outside)
  document.removeEventListener('keydown', escape)
})
watch(key, () => {
  closeMenu()
  editingTitle.value = false
})

async function openMenu(session: Session, x: number, y: number) {
  menu.value = { session, x, y }
  await nextTick()
  if (!menu.value || !menuElement.value) return
  const box = menuElement.value.getBoundingClientRect()
  menu.value.x = Math.max(8, Math.min(x, innerWidth - box.width - 8))
  menu.value.y = Math.max(8, Math.min(y, innerHeight - box.height - 8))
}

function sessionKey(event: KeyboardEvent, session: Session) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    void props.model.openSession(session.id)
  } else if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
    if (!(event.currentTarget instanceof HTMLElement)) return
    event.preventDefault()
    const box = event.currentTarget.getBoundingClientRect()
    void openMenu(session, box.right - 12, box.top + 14)
  }
}

async function menuRename() {
  const session = menu.value?.session
  closeMenu()
  if (!session) return
  const value = await renameDialog.value?.ask({ label: '对话名称', initial: session.title })
  if (value !== undefined) void props.model.rename(session.id, value)
}

function menuDelete() {
  const session = menu.value?.session
  closeMenu()
  if (session) void props.model.remove(session.id)
}

async function startRename() {
  if (editingTitle.value || !current.value) return
  editingTitle.value = true
  await nextTick()
  const element = title.value
  const selection = window.getSelection()
  if (!element || !selection) return
  element.focus()
  const range = document.createRange()
  range.selectNodeContents(element)
  selection.removeAllRanges()
  selection.addRange(range)
}

function finishRename(save: boolean) {
  if (!editingTitle.value) return
  editingTitle.value = false
  const value = title.value?.textContent ?? ''
  if (title.value) title.value.textContent = heading.value
  if (save && current.value && value.trim() !== heading.value) void props.model.rename(current.value.id, value)
}

function titleKey(event: KeyboardEvent) {
  if (!editingTitle.value || event.isComposing) return
  if (event.key === 'Enter' || event.key === 'Escape') {
    event.preventDefault()
    finishRename(event.key === 'Enter')
  }
}

function startChat() {
  const value = newMessage.value
  if (!value.trim() || sending.value) return
  props.model.newThread()
  props.model.setText(value)
  newMessage.value = ''
  void props.model.send()
}

function listComposerKey(event: KeyboardEvent) {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
  event.preventDefault()
  startChat()
}
</script>

<template>
  <section id="chat-panel" class="panel" role="tabpanel" aria-label="书籍对话">
    <div id="chat-sessions-view" class="chat-sessions-view" :hidden="thread">
      <header class="chat-sessions-header"><div><h2>对话</h2><p id="session-count" class="muted">{{ !loadedList ? '正在载入…' : sessions.length ? sessions.length + ' 个对话 · 右键管理' : '尚无对话' }}</p></div></header>
      <div id="session-list" class="session-list" role="list" @scroll.passive="closeMenu">
        <p v-if="loadedList && !sessions.length" class="session-list-state muted">还没有对话，在下方输入并发送即可开始。</p>
        <div v-for="session in sessions" :key="session.id" class="session-item" :class="{ active: session.id === key }"
             :data-session-id="session.id" role="listitem" tabindex="0" title="打开对话；右键可重命名或删除"
             @click="model.openSession(session.id)" @keydown="sessionKey($event, session)"
             @contextmenu.prevent.stop="openMenu(session, $event.clientX, $event.clientY)">
          <div class="session-item-main"><span class="session-item-title">{{ session.title }}</span><span class="session-item-time">{{ sessionTime(session.updatedAt) }}</span></div>
        </div>
      </div>
      <div class="session-new-chat">
        <label class="sr-only" for="session-new-input">开始新对话</label>
        <textarea id="session-new-input" v-model="newMessage" rows="2" placeholder="输入内容，开始新对话…" @keydown="listComposerKey" />
        <button id="session-new-send" class="primary" type="button" aria-label="发送并开始新对话" title="发送" :disabled="!newMessage.trim() || sending" @click="startChat">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5"/><path d="M6 11l6-6 6 6"/></svg>
        </button>
      </div>
    </div>
    <div id="chat-thread-view" class="chat-thread-view" :hidden="!thread">
      <header class="chat-thread-header">
        <button id="back-to-sessions" class="icon-button" aria-label="返回对话列表" title="返回对话列表" @click="model.showList"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5"/><path d="M11 18l-6-6 6-6"/></svg></button>
        <div class="chat-thread-heading">
          <h2 id="chat-session-title" ref="title" title="双击重命名" :contenteditable="editingTitle ? 'true' : 'false'" :class="{ editing: editingTitle }"
              @dblclick="startRename" @keydown="titleKey" @blur="finishRename(true)">{{ heading }}</h2>
          <span id="chat-session-meta" class="muted">{{ current ? (current.updatedAt ? '最后更新 ' + sessionTime(current.updatedAt) : '刚刚') : '尚未保存' }}</span>
        </div>
      </header>
      <ChatMessages :model="model" @navigate="emit('navigate', $event)" @visit="emit('visit', $event)" @save="emit('save', $event)" />
      <div id="chat-status" class="status-line" role="status">
        {{ status }} <button v-if="needsSync" type="button" @click="model.reload">重新同步</button>
      </div>
      <ChatComposer :model="model" :outline="outline" @visit="emit('visit', $event)" />
    </div>
    <div id="session-menu" ref="menuElement" class="session-menu" role="menu" aria-label="对话操作"
         :hidden="!menu" :style="menu ? { left: menu.x + 'px', top: menu.y + 'px' } : undefined">
      <button id="rename-session" type="button" role="menuitem" @click="menuRename">重命名</button>
      <button id="delete-session" type="button" role="menuitem" class="danger" @click="menuDelete">删除</button>
    </div>
    <TextEntryDialog ref="renameDialog" />
  </section>
</template>
