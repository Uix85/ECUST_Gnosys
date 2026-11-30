// 职责：维护滚轮越界蓄力、回弹和翻章阈值。
import { onScopeDispose, ref } from 'vue'  // 注：引入此文件依赖的模块 vue

export function useChapterEdges() {  // 注：创建滚轮边界状态与翻章判定函数
  const transform = ref('')  // 注：初始化「transform」
  const transition = ref('')  // 注：初始化「过渡」
  let pull = 0  // 注：初始化「pull」
  let events = 0  // 注：初始化「events」
  let direction = 0  // 注：初始化「方向」
  let armed = false  // 注：初始化「armed」
  let idle: ReturnType<typeof setTimeout> | undefined  // 注：预留「idle」供后续流程更新
  let animation: ReturnType<typeof setTimeout> | undefined  // 注：预留「animation」供后续流程更新
  let arming: ReturnType<typeof setTimeout> | undefined  // 注：预留「arming」供后续流程更新

  function reset(animate = false) {  // 注：声明负责reset的函数
    clearTimeout(idle)  // 注：取消尚未触发的定时任务
    clearTimeout(animation)  // 注：取消尚未触发的定时任务
    pull = events = direction = 0  // 注：更新「pull」
    transition.value = animate ? 'transform 180ms cubic-bezier(.2,.7,.3,1)' : ''  // 注：更新「过渡」
    transform.value = animate ? 'translateY(0)' : ''  // 注：更新「transform」
    if (animate) animation = setTimeout(() => {  // 注：延后执行回调，使连续事件可合并或重试有间隔
      transform.value = ''  // 注：更新「transform」
      transition.value = ''  // 注：更新「过渡」
    }, 190)  // 注：续写多行表达式或类型定义
  }  // 注：结束当前语法块、列表或调用

  function disarm() {  // 注：声明负责disarm的函数
    clearTimeout(arming)  // 注：取消尚未触发的定时任务
    armed = false  // 注：更新「armed」
    reset()  // 注：调用 reset 处理当前步骤
  }  // 注：结束当前语法块、列表或调用

  function observe(scroller: HTMLElement) {  // 注：声明负责观察的函数
    if ((direction || armed) && scroller.scrollTop > 4 && scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 4) disarm()  // 注：依据此条件决定是否执行相关操作
  }  // 注：结束当前语法块、列表或调用

  function wheel(event: WheelEvent, scroller: HTMLElement): -1 | 1 | undefined {  // 注：声明负责滚轮的函数
    if (!event.deltaY) return  // 注：条件满足时提前返回，跳过后续操作
    const delta = event.deltaY > 0 ? 1 : -1  // 注：初始化「delta」
    const atEdge = delta < 0 ? scroller.scrollTop <= 4 : scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4  // 注：初始化「atEdge」
    if (!atEdge || (direction && direction !== delta)) disarm()  // 注：依据此条件决定是否执行相关操作
    if (!atEdge) return  // 注：条件满足时提前返回，跳过后续操作
    direction = delta  // 注：更新「方向」
    pull = Math.min(1200, pull + Math.abs(event.deltaY) * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scroller.clientHeight : 1))  // 注：更新「pull」
    events++  // 注：递增此处使用的计数
    clearTimeout(animation)  // 注：取消尚未触发的定时任务
    transition.value = 'none'  // 注：更新「过渡」
    transform.value = 'translateY(' + (-delta * Math.min(34, 4 + pull * 0.12)) + 'px)'  // 注：更新「transform」
    clearTimeout(idle)  // 注：取消尚未触发的定时任务
    idle = setTimeout(() => {  // 注：延后执行回调，使连续事件可合并或重试有间隔
      reset(true)  // 注：调用 reset 处理当前步骤
      armed = true  // 注：更新「armed」
      clearTimeout(arming)  // 注：取消尚未触发的定时任务
      arming = setTimeout(() => { armed = false }, 1400)  // 注：延后执行回调，使连续事件可合并或重试有间隔
    }, 260)  // 注：续写多行表达式或类型定义
    if ((armed && events >= 2 && pull >= 180) || (events >= 5 && pull >= 720)) return delta  // 注：条件满足时提前返回，跳过后续操作
  }  // 注：结束当前语法块、列表或调用

  onScopeDispose(disarm)  // 注：登记组件作用域销毁时的资源清理
  return { transform, transition, wheel, observe, disarm }  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用
