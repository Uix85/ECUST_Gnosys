<!-- 职责：保存和恢复排版偏好，发出字号和行距变更。 -->
<script setup lang="ts">
import { onScopeDispose, ref } from 'vue'  // 注：引入此文件依赖的模块 vue
import { readPreference, writePreference } from '../../shared/ui/storage'  // 注：引入此文件依赖的模块 ../../shared/ui/storage

const emit = defineEmits<{ change: [preferences: { size: string; line: string }] }>()  // 注：声明组件向父层报告的事件及载荷
const options = [  // 注：初始化「options」
  { key: 'size', id: 'font-size-cycle', storage: 'gnosys-font-size', text: '字号', values: ['16', '18', '20', '22', '24'], fallback: '18', unit: 'px' },  // 注：续写多行表达式或类型定义
  { key: 'line', id: 'line-height-cycle', storage: 'gnosys-line-height', text: '行距', values: ['1.6', '1.9', '2.2'], fallback: '1.9', unit: '' },  // 注：续写多行表达式或类型定义
] as const  // 注：结束当前语法块、列表或调用
type Option = (typeof options)[number]  // 注：定义 Option 的类型约束
function stored(option: Option) {  // 注：声明负责stored的函数
  const value = readPreference(option.storage)  // 注：初始化「值」
  return [...option.values].find(item => item === value) ?? option.fallback  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

const values = ref<{ size: string; line: string }>({ size: stored(options[0]), line: stored(options[1]) })  // 注：初始化「values」
const open = ref<string>()  // 注：初始化「打开」
const close = () => { open.value = undefined }  // 注：初始化「关闭」
const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }  // 注：初始化「escape」
document.addEventListener('click', close)  // 注：注册监听器，接收指定的浏览器事件
document.addEventListener('keydown', escape)  // 注：注册监听器，接收指定的浏览器事件
onScopeDispose(() => {  // 注：登记组件作用域销毁时的资源清理
  document.removeEventListener('click', close)  // 注：撤销此前注册的事件监听
  document.removeEventListener('keydown', escape)  // 注：撤销此前注册的事件监听
})  // 注：结束当前语法块、列表或调用
emit('change', { ...values.value })  // 注：调用 emit 处理当前步骤

function choose(option: Option, value: string, event: MouseEvent) {  // 注：声明负责选中的函数
  values.value[option.key] = value  // 注：将「values」传入当前表达式
  writePreference(option.storage, value)  // 注：调用 writePreference 处理当前步骤
  emit('change', { ...values.value })  // 注：调用 emit 处理当前步骤
  close()  // 注：调用 close 处理当前步骤
  if (event.currentTarget instanceof HTMLElement) {  // 注：依据此条件决定是否执行相关操作
    event.currentTarget.closest('.reading-pref')?.querySelector<HTMLButtonElement>('.reading-pref-button')?.focus()  // 注：调用 event.currentTarget.closest 处理当前步骤
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用
</script>

<!--
模板逐行注释。T001 对应下方 <template>，空行占用行号。
T001  进入或结束由 Vue 编译的组件模板
T002  放置 div（reading-preferences） 节点
T003  div（reading-pref），逐项生成，动态设置 key、class
T004  button（reading-pref-button），动态设置 id
T005  上一行的元素，动态设置 aria-expanded、title
T006  上一行的元素，动态设置 aria-label
T007  上一行的元素，绑定 click.stop → open = open === option.key ? undefined : …，插入当前页面或组件数据
T008  div（reading-pref-menu），动态设置 aria-label
T009  button（reading-pref-option），逐项生成，动态设置 key、data-value
T010  上一行的元素，绑定 click.stop → choose(option, value, $event)，动态设置 aria-selected，插入当前页面或组件数据
T011  关闭 div 元素，结束该结构的内容
T012  关闭 div 元素，结束该结构的内容
T013  关闭 div 元素，结束该结构的内容
T014  进入或结束由 Vue 编译的组件模板
-->
<template>
  <div class="reading-preferences" aria-label="阅读显示设置">
    <div v-for="option in options" :key="option.key" class="reading-pref" :class="{ open: open === option.key }">
      <button :id="option.id" class="reading-pref-button" type="button" aria-haspopup="listbox"
              :aria-expanded="open === option.key" :title="option.text + '：' + values[option.key] + option.unit"
              :aria-label="option.text + '：' + values[option.key] + option.unit"
              @click.stop="open = open === option.key ? undefined : option.key">{{ option.text }} {{ values[option.key] }}{{ option.unit }}</button>
      <div class="reading-pref-menu" role="listbox" :aria-label="option.text + '选择'">
        <button v-for="value in option.values" :key="value" type="button" class="reading-pref-option" role="option" :data-value="value"
                :aria-selected="values[option.key] === value" @click.stop="choose(option, value, $event)">{{ value }}{{ option.unit }}</button>
      </div>
    </div>
  </div>
</template>
