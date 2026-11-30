<!-- 职责：组织会话列表和会话界面，处理重命名、删除及消息区域滚动。 -->
<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, watch } from 'vue'  // 注：引入此文件依赖的模块 vue
import type { OutlineReference, Position, ReadingReference } from '../../entities/source'  // 注：类型检查时引入 ../../entities/source
import TextEntryDialog from '../../shared/ui/TextEntryDialog.vue'  // 注：引入此文件依赖的模块 ../../shared/ui/TextEntryDialog.vue
import ChatComposer from './ChatComposer.vue'  // 注：引入此文件依赖的模块 ./ChatComposer.vue
import ChatMessages from './ChatMessages.vue'  // 注：引入此文件依赖的模块 ./ChatMessages.vue
import type { Session } from './chatApi'  // 注：类型检查时引入 ./chatApi
import type { ChatController } from './useChat'  // 注：类型检查时引入 ./useChat

const props = defineProps<{ model: ChatController; outline: readonly OutlineReference[] }>()  // 注：声明组件输入，数据由使用此组件的父层传入
const emit = defineEmits<{  // 注：声明组件向父层报告的事件及载荷
  navigate: [position: Position]  // 注：提供字段「navigate」
  visit: [reference: ReadingReference]  // 注：提供字段「访问」
  save: [message: { id: string; content: string }]  // 注：提供字段「保存」
}>()  // 注：续写多行表达式或类型定义
const { current, loadedList, sessions, thread, key, sending, status, needsSync } = props.model  // 注：从现有数据或控制器取出本处需要的字段
const newMessage = ref('')  // 注：初始化「newMessage」
const menu = ref<{ session: Session; x: number; y: number }>()  // 注：初始化「菜单」
const menuElement = ref<HTMLElement>()  // 注：初始化「menuElement」
const title = ref<HTMLElement>()  // 注：初始化「标题」
const renameDialog = ref<InstanceType<typeof TextEntryDialog>>()  // 注：初始化「renameDialog」
const editingTitle = ref(false)  // 注：初始化「编辑状态标题」
const heading = computed(() => current.value?.title ?? '新对话')  // 注：初始化「标题」

function sessionTime(value: string) {  // 注：声明负责sessionTime的函数
  const date = new Date(value)  // 注：初始化「日期」
  if (Number.isNaN(date.getTime())) return ''  // 注：条件满足时提前返回，跳过后续操作
  const now = new Date()  // 注：初始化「now」
  if (date.toDateString() === now.toDateString()) {  // 注：依据此条件决定是否执行相关操作
    return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0')  // 注：返回当前计算的结果
  }  // 注：结束当前语法块、列表或调用
  return (date.getFullYear() === now.getFullYear() ? '' : date.getFullYear() + '年') +  // 注：返回当前计算的结果
    (date.getMonth() + 1) + '月' + date.getDate() + '日'  // 注：续写多行表达式或类型定义
}  // 注：结束当前语法块、列表或调用

function closeMenu() { menu.value = undefined }  // 注：声明负责关闭菜单的函数
function outside(event: Event) {  // 注：声明负责outside的函数
  if (event.target instanceof Node && !menuElement.value?.contains(event.target)) closeMenu()  // 注：依据此条件决定是否执行相关操作
}  // 注：结束当前语法块、列表或调用
function escape(event: KeyboardEvent) { if (event.key === 'Escape') closeMenu() }  // 注：声明负责escape的函数
window.addEventListener('resize', closeMenu)  // 注：注册监听器，接收指定的浏览器事件
document.addEventListener('click', outside)  // 注：注册监听器，接收指定的浏览器事件
document.addEventListener('keydown', escape)  // 注：注册监听器，接收指定的浏览器事件
onScopeDispose(() => {  // 注：登记组件作用域销毁时的资源清理
  window.removeEventListener('resize', closeMenu)  // 注：撤销此前注册的事件监听
  document.removeEventListener('click', outside)  // 注：撤销此前注册的事件监听
  document.removeEventListener('keydown', escape)  // 注：撤销此前注册的事件监听
})  // 注：结束当前语法块、列表或调用
watch(key, () => {  // 注：调用 watch 处理当前步骤
  closeMenu()  // 注：调用 closeMenu 处理当前步骤
  editingTitle.value = false  // 注：更新「编辑状态标题」
})  // 注：结束当前语法块、列表或调用

async function openMenu(session: Session, x: number, y: number) {  // 注：声明负责打开菜单的异步函数
  menu.value = { session, x, y }  // 注：更新「菜单」
  await nextTick()  // 注：等待 Vue 应用当前响应式更新后再访问 DOM
  if (!menu.value || !menuElement.value) return  // 注：条件满足时提前返回，跳过后续操作
  const box = menuElement.value.getBoundingClientRect()  // 注：初始化「box」
  menu.value.x = Math.max(8, Math.min(x, innerWidth - box.width - 8))  // 注：更新「menu.value.x」
  menu.value.y = Math.max(8, Math.min(y, innerHeight - box.height - 8))  // 注：更新「menu.value.y」
}  // 注：结束当前语法块、列表或调用

function sessionKey(event: KeyboardEvent, session: Session) {  // 注：声明负责会话键的函数
  if (event.key === 'Enter' || event.key === ' ') {  // 注：依据此条件决定是否执行相关操作
    event.preventDefault()  // 注：由组件接管该操作并取消浏览器默认行为
    void props.model.openSession(session.id)  // 注：调用 props.model.openSession 处理当前步骤
  } else if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {  // 注：在上一条件不满足时检查下一条件
    if (!(event.currentTarget instanceof HTMLElement)) return  // 注：条件满足时提前返回，跳过后续操作
    event.preventDefault()  // 注：由组件接管该操作并取消浏览器默认行为
    const box = event.currentTarget.getBoundingClientRect()  // 注：初始化「box」
    void openMenu(session, box.right - 12, box.top + 14)  // 注：调用 openMenu 处理当前步骤
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

async function menuRename() {  // 注：声明负责菜单重命名的异步函数
  const session = menu.value?.session  // 注：初始化「会话」
  closeMenu()  // 注：调用 closeMenu 处理当前步骤
  if (!session) return  // 注：条件满足时提前返回，跳过后续操作
  const value = await renameDialog.value?.ask({ label: '对话名称', initial: session.title })  // 注：等待「值」的异步结果
  if (value !== undefined) void props.model.rename(session.id, value)  // 注：依据此条件决定是否执行相关操作
}  // 注：结束当前语法块、列表或调用

function menuDelete() {  // 注：声明负责菜单删除的函数
  const session = menu.value?.session  // 注：初始化「会话」
  closeMenu()  // 注：调用 closeMenu 处理当前步骤
  if (session) void props.model.remove(session.id)  // 注：依据此条件决定是否执行相关操作
}  // 注：结束当前语法块、列表或调用

async function startRename() {  // 注：声明负责开始重命名的异步函数
  if (editingTitle.value || !current.value) return  // 注：条件满足时提前返回，跳过后续操作
  editingTitle.value = true  // 注：更新「编辑状态标题」
  await nextTick()  // 注：等待 Vue 应用当前响应式更新后再访问 DOM
  const element = title.value  // 注：初始化「element」
  const selection = window.getSelection()  // 注：初始化「选区」
  if (!element || !selection) return  // 注：条件满足时提前返回，跳过后续操作
  element.focus()  // 注：调用 element.focus 处理当前步骤
  const range = document.createRange()  // 注：初始化「range」
  range.selectNodeContents(element)  // 注：调用 range.selectNodeContents 处理当前步骤
  selection.removeAllRanges()  // 注：调用 selection.removeAllRanges 处理当前步骤
  selection.addRange(range)  // 注：调用 selection.addRange 处理当前步骤
}  // 注：结束当前语法块、列表或调用

function finishRename(save: boolean) {  // 注：声明负责finishRename的函数
  if (!editingTitle.value) return  // 注：条件满足时提前返回，跳过后续操作
  editingTitle.value = false  // 注：更新「编辑状态标题」
  const value = title.value?.textContent ?? ''  // 注：初始化「值」
  if (title.value) title.value.textContent = heading.value  // 注：依据此条件决定是否执行相关操作
  if (save && current.value && value.trim() !== heading.value) void props.model.rename(current.value.id, value)  // 注：依据此条件决定是否执行相关操作
}  // 注：结束当前语法块、列表或调用

function titleKey(event: KeyboardEvent) {  // 注：声明负责标题键的函数
  if (!editingTitle.value || event.isComposing) return  // 注：条件满足时提前返回，跳过后续操作
  if (event.key === 'Enter' || event.key === 'Escape') {  // 注：依据此条件决定是否执行相关操作
    event.preventDefault()  // 注：由组件接管该操作并取消浏览器默认行为
    finishRename(event.key === 'Enter')  // 注：调用 finishRename 处理当前步骤
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

function startChat() {  // 注：声明负责开始对话的函数
  const value = newMessage.value  // 注：初始化「值」
  if (!value.trim() || sending.value) return  // 注：条件满足时提前返回，跳过后续操作
  props.model.newThread()  // 注：调用 props.model.newThread 处理当前步骤
  props.model.setText(value)  // 注：调用 props.model.setText 处理当前步骤
  newMessage.value = ''  // 注：更新「newMessage」
  void props.model.send()  // 注：调用 props.model.send 处理当前步骤
}  // 注：结束当前语法块、列表或调用

function listComposerKey(event: KeyboardEvent) {  // 注：声明负责listComposerKey的函数
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return  // 注：条件满足时提前返回，跳过后续操作
  event.preventDefault()  // 注：由组件接管该操作并取消浏览器默认行为
  startChat()  // 注：调用 startChat 处理当前步骤
}  // 注：结束当前语法块、列表或调用
</script>

<!--
模板逐行注释。T001 对应下方 <template>，空行占用行号。
T001  进入或结束由 Vue 编译的组件模板
T002  放置 section（chat-panel） 节点
T003  div（chat-sessions-view），动态设置 hidden
T004  header（chat-sessions-header），显示「对话」，插入当前页面或组件数据
T005  div（session-list），绑定 scroll.passive → closeMenu
T006  p（session-list-state muted），按条件切换，显示「还没有对话，在下方输入并发送即可开始。」
T007  div（session-item），逐项生成，动态设置 key、class
T008  上一行的元素，动态设置 data-session-id
T009  上一行的元素，绑定 click → model.openSession(session.id)、keydown → sessionKey($event, session)
T010  上一行的元素，绑定 contextmenu.prevent.stop → openMenu(session, $event.clientX, $event.…
T011  div（session-item-main），插入当前页面或组件数据
T012  关闭 div 元素，结束该结构的内容
T013  关闭 div 元素，结束该结构的内容
T014  放置 div（session-new-chat） 节点
T015  label（sr-only），显示「开始新对话」
T016  textarea（session-new-input），双向绑定输入，绑定 keydown → listComposerKey
T017  button（session-new-send），绑定 click → startChat，动态设置 disabled
T018  放置 svg 节点
T019  关闭 button 元素，结束该结构的内容
T020  关闭 div 元素，结束该结构的内容
T021  关闭 div 元素，结束该结构的内容
T022  div（chat-thread-view），动态设置 hidden
T023  放置 header（chat-thread-header） 节点
T024  button（back-to-sessions），绑定 click → model.showList
T025  放置 div（chat-thread-heading） 节点
T026  h2（chat-session-title），动态设置 contenteditable、class
T027  上一行的元素，绑定 dblclick → startRename、keydown → titleKey、blur → finishRename(true)，插入当前页面或组件数据
T028  span（chat-session-meta），插入当前页面或组件数据
T029  关闭 div 元素，结束该结构的内容
T030  关闭 header 元素，结束该结构的内容
T031  ChatMessages，绑定 navigate → emit('navigate', $event)、visit → emit('visit', $event)、save → emit('save', $event)，动态设置 model
T032  放置 div（chat-status） 节点
T033  上一行的元素，按条件切换，绑定 click → model.reload，显示「重新同步」，插入当前页面或组件数据
T034  关闭 div 元素，结束该结构的内容
T035  ChatComposer，绑定 visit → emit('visit', $event)，动态设置 model、outline
T036  关闭 div 元素，结束该结构的内容
T037  放置 div（session-menu） 节点
T038  上一行的元素，动态设置 hidden、style
T039  button（rename-session），绑定 click → menuRename，显示「重命名」
T040  button（delete-session），绑定 click → menuDelete，显示「删除」
T041  关闭 div 元素，结束该结构的内容
T042  放置 TextEntryDialog（renameDialog） 节点
T043  关闭 section 元素，结束该结构的内容
T044  进入或结束由 Vue 编译的组件模板
-->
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
