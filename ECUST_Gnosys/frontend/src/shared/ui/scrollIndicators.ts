// 职责：在滚动期间临时标记滚动容器并清理监听。
export function installScrollIndicators(): () => void {  // 注：声明负责installScrollIndicators的函数
  const timers = new Map<Element, ReturnType<typeof setTimeout>>()  // 注：初始化「timers」
  function onScroll(event: Event) {  // 注：声明负责onScroll的函数
    const target = event.target === document ? document.scrollingElement : event.target  // 注：初始化「目标」
    if (!(target instanceof Element)) return  // 注：条件满足时提前返回，跳过后续操作
    target.classList.add('scrolling')  // 注：调用 target.classList.add 处理当前步骤
    clearTimeout(timers.get(target))  // 注：取消尚未触发的定时任务
    timers.set(target, setTimeout(() => {  // 注：延后执行回调，使连续事件可合并或重试有间隔
      target.classList.remove('scrolling')  // 注：调用 target.classList.remove 处理当前步骤
      timers.delete(target)  // 注：调用 timers.delete 处理当前步骤
    }, 800))  // 注：续写多行表达式或类型定义
  }  // 注：结束当前语法块、列表或调用
  document.addEventListener('scroll', onScroll, { capture: true, passive: true })  // 注：注册监听器，接收指定的浏览器事件
  return () => {  // 注：返回当前计算的结果
    document.removeEventListener('scroll', onScroll, true)  // 注：撤销此前注册的事件监听
    for (const [target, timer] of timers) {  // 注：依次处理集合中的条目
      clearTimeout(timer)  // 注：取消尚未触发的定时任务
      target.classList.remove('scrolling')  // 注：调用 target.classList.remove 处理当前步骤
    }  // 注：结束当前语法块、列表或调用
    timers.clear()  // 注：调用 timers.clear 处理当前步骤
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用
