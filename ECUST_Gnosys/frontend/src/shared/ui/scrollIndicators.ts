export function installScrollIndicators(): () => void {
  const timers = new Map<Element, ReturnType<typeof setTimeout>>()
  function onScroll(event: Event) {
    const target = event.target === document ? document.scrollingElement : event.target
    if (!(target instanceof Element)) return
    target.classList.add('scrolling')
    clearTimeout(timers.get(target))
    timers.set(target, setTimeout(() => {
      target.classList.remove('scrolling')
      timers.delete(target)
    }, 800))
  }
  document.addEventListener('scroll', onScroll, { capture: true, passive: true })
  return () => {
    document.removeEventListener('scroll', onScroll, true)
    for (const [target, timer] of timers) {
      clearTimeout(timer)
      target.classList.remove('scrolling')
    }
    timers.clear()
  }
}
