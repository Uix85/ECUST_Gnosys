<script setup lang="ts">
import { onScopeDispose, ref } from 'vue'
import { readPreference, writePreference } from '../../shared/ui/storage'

const emit = defineEmits<{ change: [preferences: { size: string; line: string }] }>()
const options = [
  { key: 'size', id: 'font-size-cycle', storage: 'gnosys-font-size', text: '字号', values: ['16', '18', '20', '22', '24'], fallback: '18', unit: 'px' },
  { key: 'line', id: 'line-height-cycle', storage: 'gnosys-line-height', text: '行距', values: ['1.6', '1.9', '2.2'], fallback: '1.9', unit: '' },
] as const
type Option = (typeof options)[number]
function stored(option: Option) {
  const value = readPreference(option.storage)
  return [...option.values].find(item => item === value) ?? option.fallback
}

const values = ref<{ size: string; line: string }>({ size: stored(options[0]), line: stored(options[1]) })
const open = ref<string>()
const close = () => { open.value = undefined }
const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
document.addEventListener('click', close)
document.addEventListener('keydown', escape)
onScopeDispose(() => {
  document.removeEventListener('click', close)
  document.removeEventListener('keydown', escape)
})
emit('change', { ...values.value })

function choose(option: Option, value: string, event: MouseEvent) {
  values.value[option.key] = value
  writePreference(option.storage, value)
  emit('change', { ...values.value })
  close()
  if (event.currentTarget instanceof HTMLElement) {
    event.currentTarget.closest('.reading-pref')?.querySelector<HTMLButtonElement>('.reading-pref-button')?.focus()
  }
}
</script>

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
