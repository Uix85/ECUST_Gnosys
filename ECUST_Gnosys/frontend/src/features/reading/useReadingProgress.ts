import { onScopeDispose } from 'vue'
import type { SourceReference } from '../../entities/source'

export function useReadingProgress(save: (ref: SourceReference) => Promise<void>, onError: (cause: unknown) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: SourceReference | undefined
  let writing = false
  let disposed = false

  async function flush() {
    if (writing || disposed || !pending) return
    const snapshot = pending
    pending = undefined
    writing = true
    try {
      await save(snapshot)
    } catch (cause) {
      if (!disposed) onError(cause)
    } finally {
      writing = false
      if (timer === undefined && pending) void flush()
    }
  }

  function schedule(ref: SourceReference) {
    pending = ref
    clearTimeout(timer)
    timer = setTimeout(() => {
      timer = undefined
      void flush()
    }, 500)
  }

  onScopeDispose(() => {
    disposed = true
    clearTimeout(timer)
    pending = undefined
  })
  return schedule
}
