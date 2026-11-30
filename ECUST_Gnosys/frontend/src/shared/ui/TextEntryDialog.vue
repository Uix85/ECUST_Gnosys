<!-- 职责：提供以 Promise 返回确认文本的复用对话框。 -->
<script setup lang="ts">
import { onScopeDispose, ref, useId } from 'vue'  // 注：引入此文件依赖的模块 vue

interface Question {  // 注：定义 Question 的类型约束
  readonly label: string  // 注：提供字段「标签」
  readonly initial?: string  // 注：声明可缺省字段「初始」
  readonly detail?: string  // 注：声明可缺省字段「detail」
  readonly candidates?: readonly string[]  // 注：声明可缺省字段「候选项」
}  // 注：结束当前语法块、列表或调用

const id = useId()  // 注：初始化「标识」
const dialog = ref<HTMLDialogElement>()  // 注：初始化「dialog」
const question = ref<Question>()  // 注：初始化「question」
const text = ref('')  // 注：初始化「文本」
let resolveAnswer: ((value: string | undefined) => void) | undefined  // 注：初始化「resolveAnswer」

function ask(options: Question): Promise<string | undefined> {  // 注：声明负责ask的函数
  if (!dialog.value || resolveAnswer) return Promise.resolve(undefined)  // 注：条件满足时提前返回，跳过后续操作
  question.value = options  // 注：更新「question」
  text.value = options.initial ?? ''  // 注：更新「文本」
  dialog.value.returnValue = ''  // 注：更新「dialog.value.returnValue」
  dialog.value.showModal()  // 注：调用 dialog.value.showModal 处理当前步骤
  return new Promise(resolve => { resolveAnswer = resolve })  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

function finish() {  // 注：声明负责finish的函数
  resolveAnswer?.(dialog.value?.returnValue === 'submit' ? text.value : undefined)  // 注：调用 resolveAnswer?. 处理当前步骤
  resolveAnswer = undefined  // 注：更新「resolveAnswer」
}  // 注：结束当前语法块、列表或调用

onScopeDispose(() => resolveAnswer?.(undefined))  // 注：登记组件作用域销毁时的资源清理
defineExpose({ ask })  // 注：调用 defineExpose 处理当前步骤
</script>

<!--
模板逐行注释。T001 对应下方 <template>，空行占用行号。
T001  进入或结束由 Vue 编译的组件模板
T002  dialog（dialog），绑定 close → finish，动态设置 aria-labelledby
T003  form，绑定 submit.prevent → dialog?.close('submit')
T004  label，动态设置 id、for，插入当前页面或组件数据
T005  p（muted），按条件切换，插入当前页面或组件数据
T006  p（muted），按条件切换，插入当前页面或组件数据
T007  input，双向绑定输入，动态设置 id
T008  放置 div（actions） 节点
T009  button，绑定 click → dialog?.close()，显示「取消」
T010  button（primary），显示「确定」
T011  关闭 div 元素，结束该结构的内容
T012  关闭 form 元素，结束该结构的内容
T013  关闭 dialog 元素，结束该结构的内容
T014  进入或结束由 Vue 编译的组件模板
-->
<template>
  <dialog ref="dialog" class="text-entry" :aria-labelledby="id + '-label'" @close="finish">
    <form @submit.prevent="dialog?.close('submit')">
      <label :id="id + '-label'" :for="id + '-input'">{{ question?.label }}</label>
      <p v-if="question?.detail" class="muted">{{ question.detail }}</p>
      <p v-if="question?.candidates?.length" class="muted">{{ question.candidates.join(' / ') }}</p>
      <input :id="id + '-input'" v-model="text" type="text" autofocus>
      <div class="actions">
        <button type="button" @click="dialog?.close()">取消</button>
        <button type="submit" class="primary">确定</button>
      </div>
    </form>
  </dialog>
</template>

<!-- 以下样式仅应用于此组件。 -->
<style scoped>
/* 注：开始定义 .text-entry 作用范围内的样式 */
.text-entry {
  /* 注：在当前选择器下设置 width 为 min(420px, calc(100vw - 32px)) */
  width: min(420px, calc(100vw - 32px));
  /* 注：在当前选择器下设置 padding 为 20px */
  padding: 20px;
  /* 注：在当前选择器下设置 background 为 var(--surface) */
  background: var(--surface);
  /* 注：在当前选择器下设置 color 为 var(--ink) */
  color: var(--ink);
  /* 注：在当前选择器下设置 border 为 1px solid var(--line) */
  border: 1px solid var(--line);
  /* 注：在当前选择器下设置 border-radius 为 10px */
  border-radius: 10px;
/* 注：结束上方规则块，恢复外层样式作用范围 */
}
/* 注：为 .text-entry::backdrop 设置 background */
.text-entry::backdrop { background: rgba(20, 31, 48, .35); }
/* 注：为 form 设置 display、gap */
form { display: grid; gap: 10px; }
/* 注：为 label 设置 font-weight */
label { font-weight: 600; }
/* 注：为 p 设置 margin */
p { margin: 0; }
/* 注：为 .actions 设置 display、justify-content、gap */
.actions { display: flex; justify-content: flex-end; gap: 8px; }
</style>
