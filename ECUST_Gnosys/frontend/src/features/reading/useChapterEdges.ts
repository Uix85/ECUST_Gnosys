import { onScopeDispose, ref } from 'vue'

export function useChapterEdges() {
  const transform = ref('')
  const transition = ref('')
  let pull = 0
  let events = 0
  let direction = 0
  let armed = false
  let idle: ReturnType<typeof setTimeout> | undefined
  let animation: ReturnType<typeof setTimeout> | undefined
  let arming: ReturnType<typeof setTimeout> | undefined

  function reset(animate = false) {
    clearTimeout(idle)
    clearTimeout(animation)
    pull = events = direction = 0
    transition.value = animate ? 'transform 180ms cubic-bezier(.2,.7,.3,1)' : ''
    transform.value = animate ? 'translateY(0)' : ''
    if (animate) animation = setTimeout(() => {
      transform.value = ''
      transition.value = ''
    }, 190)
  }

  function disarm() {
    clearTimeout(arming)
    armed = false
    reset()
  }

  function observe(scroller: HTMLElement) {
    if ((direction || armed) && scroller.scrollTop > 4 && scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 4) disarm()
  }

  function wheel(event: WheelEvent, scroller: HTMLElement): -1 | 1 | undefined {
    if (!event.deltaY) return
    const delta = event.deltaY > 0 ? 1 : -1
    const atEdge = delta < 0 ? scroller.scrollTop <= 4 : scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4
    if (!atEdge || (direction && direction !== delta)) disarm()
    if (!atEdge) return
    direction = delta
    pull = Math.min(1200, pull + Math.abs(event.deltaY) * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scroller.clientHeight : 1))
    events++
    clearTimeout(animation)
    transition.value = 'none'
    transform.value = 'translateY(' + (-delta * Math.min(34, 4 + pull * 0.12)) + 'px)'
    clearTimeout(idle)
    idle = setTimeout(() => {
      reset(true)
      armed = true
      clearTimeout(arming)
      arming = setTimeout(() => { armed = false }, 1400)
    }, 260)
    if ((armed && events >= 2 && pull >= 180) || (events >= 5 && pull >= 720)) return delta
  }

  onScopeDispose(disarm)
  return { transform, transition, wheel, observe, disarm }
}
