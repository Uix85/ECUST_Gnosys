import { onScopeDispose } from 'vue'
import type { SourceReference } from '../../entities/source'

export function useReadingProgress(save: (ref: SourceReference) => Promise<void>, onError: (cause: unknown) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: SourceReference | undefined
  let writing = false
  let disposed = false

  async function flush() {
    if (writing || !pending) return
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

  function flushNow() {
    clearTimeout(timer)
    timer = undefined
    void flush()
  }

  function schedule(ref: SourceReference, immediate = false) {
    pending = ref
    if (immediate) {
      flushNow()
      return
    }
    clearTimeout(timer)
    timer = setTimeout(flushNow, 500)
  }

  window.addEventListener('pagehide', flushNow)
  onScopeDispose(() => {
    disposed = true
    window.removeEventListener('pagehide', flushNow)
    flushNow()
  })
  return schedule
}
