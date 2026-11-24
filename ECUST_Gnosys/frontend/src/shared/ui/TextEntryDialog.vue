<script setup lang="ts">
import { onScopeDispose, ref, useId } from 'vue'

interface Question {
  readonly label: string
  readonly initial?: string
  readonly detail?: string
  readonly candidates?: readonly string[]
}

const id = useId()
const dialog = ref<HTMLDialogElement>()
const question = ref<Question>()
const text = ref('')
let resolveAnswer: ((value: string | undefined) => void) | undefined

function ask(options: Question): Promise<string | undefined> {
  if (!dialog.value || resolveAnswer) return Promise.resolve(undefined)
  question.value = options
  text.value = options.initial ?? ''
  dialog.value.returnValue = ''
  dialog.value.showModal()
  return new Promise(resolve => { resolveAnswer = resolve })
}

function finish() {
  resolveAnswer?.(dialog.value?.returnValue === 'submit' ? text.value : undefined)
  resolveAnswer = undefined
}

onScopeDispose(() => resolveAnswer?.(undefined))
defineExpose({ ask })
</script>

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

<style scoped>
.text-entry {
  width: min(420px, calc(100vw - 32px));
  padding: 20px;
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--line);
  border-radius: 10px;
}
.text-entry::backdrop { background: rgba(20, 31, 48, .35); }
form { display: grid; gap: 10px; }
label { font-weight: 600; }
p { margin: 0; }
.actions { display: flex; justify-content: flex-end; gap: 8px; }
</style>
