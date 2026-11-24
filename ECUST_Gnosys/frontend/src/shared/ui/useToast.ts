import { onScopeDispose, readonly, ref } from 'vue'

export function useToast() {
  const message = ref('')
  let timer: ReturnType<typeof setTimeout> | undefined
  function show(value: string) {
    clearTimeout(timer)
    message.value = value
    timer = setTimeout(() => { message.value = '' }, 5500)
  }
  onScopeDispose(() => clearTimeout(timer))
  return { message: readonly(message), show }
}
