import { computed, onScopeDispose, ref } from 'vue'
import { readPreference, writePreference } from '../../shared/ui/storage'

export type Sidebar = 'nav' | 'inspector'
const keys: Record<Sidebar, string> = { nav: 'gnosys-navigation-width', inspector: 'gnosys-inspector-width' }

export function useWorkspaceLayout(noteMode: boolean) {
  const query = matchMedia('(max-width: 800px)')
  const narrow = ref(query.matches)
  const viewport = ref(document.documentElement.clientWidth || innerWidth)
  const showOutline = ref(!narrow.value)
  const showInspector = ref(!narrow.value || noteMode)
  const semantic = ref(true)
  const dragging = ref(false)
  const draftWidth = ref<Record<Sidebar, number>>({
    nav: parseFloat(readPreference(keys.nav) ?? '') || 242,
    inspector: parseFloat(readPreference(keys.inspector) ?? '') || 394,
  })
  const min = computed(() => Math.max(1, Math.ceil(viewport.value / 50)))
  const max = computed(() => Math.min(Math.floor(viewport.value / 3), Math.floor((viewport.value - 44 - 320) / 2)))
  const adjustable = computed(() => !narrow.value && max.value > min.value)
  const bounded = (width: number) => Math.max(min.value, Math.min(max.value, Math.round(width)))
  const widths = computed(() => ({ nav: bounded(draftWidth.value.nav), inspector: bounded(draftWidth.value.inspector) }))

  function resize() { viewport.value = document.documentElement.clientWidth || innerWidth }
  function switchMode() {
    narrow.value = query.matches
    showOutline.value = !query.matches
    showInspector.value = !query.matches
  }
  window.addEventListener('resize', resize)
  query.addEventListener('change', switchMode)
  onScopeDispose(() => {
    window.removeEventListener('resize', resize)
    query.removeEventListener('change', switchMode)
  })

  function width(sidebar: Sidebar, pixels: number, persist = false) {
    if (!adjustable.value) return
    if (pixels < min.value) {
      if (sidebar === 'nav') showOutline.value = false
      else showInspector.value = false
      return
    }
    draftWidth.value[sidebar] = bounded(pixels)
    if (persist) writePreference(keys[sidebar], String(draftWidth.value[sidebar]))
  }

  const style = computed(() => adjustable.value
    ? { '--nav-width': widths.value.nav + 'px', '--panel-width': widths.value.inspector + 'px' }
    : {})
  return { showOutline, showInspector, semantic, dragging, min, max, adjustable, widths, style, width }
}
