// 职责：防抖、合并并串行写入阅读进度。
import { onScopeDispose } from 'vue'  // 注：引入此文件依赖的模块 vue
import type { SourceReference } from '../../entities/source'  // 注：类型检查时引入 ../../entities/source

export function useReadingProgress(save: (ref: SourceReference) => Promise<void>, onError: (cause: unknown) => void) {  // 注：创建可合并待写位置且串行保存的调度器
  let timer: ReturnType<typeof setTimeout> | undefined  // 注：预留「定时器」供后续流程更新
  let pending: SourceReference | undefined  // 注：预留「待处理项」供后续流程更新
  let writing = false  // 注：初始化「writing」
  let disposed = false  // 注：初始化「已卸载」

  async function flush() {  // 注：声明负责flush的异步函数
    if (writing || !pending) return  // 注：条件满足时提前返回，跳过后续操作
    const snapshot = pending  // 注：初始化「快照」
    pending = undefined  // 注：更新「待处理项」
    writing = true  // 注：更新「writing」
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      await save(snapshot)  // 注：等待 save 处理当前步骤
    } catch (cause) {  // 注：处理前一步抛出的异常
      if (!disposed) onError(cause)  // 注：依据此条件决定是否执行相关操作
    } finally {  // 注：在成功和失败后都执行清理
      writing = false  // 注：更新「writing」
      if (timer === undefined && pending) void flush()  // 注：依据此条件决定是否执行相关操作
    }  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用

  function flushNow() {  // 注：声明负责flushNow的函数
    clearTimeout(timer)  // 注：取消尚未触发的定时任务
    timer = undefined  // 注：更新「定时器」
    void flush()  // 注：调用 flush 处理当前步骤
  }  // 注：结束当前语法块、列表或调用

  function schedule(ref: SourceReference, immediate = false) {  // 注：声明负责调度的函数
    pending = ref  // 注：更新「待处理项」
    if (immediate) {  // 注：依据此条件决定是否执行相关操作
      flushNow()  // 注：调用 flushNow 处理当前步骤
      return  // 注：返回调用处并提前结束处理
    }  // 注：结束当前语法块、列表或调用
    clearTimeout(timer)  // 注：取消尚未触发的定时任务
    timer = setTimeout(flushNow, 500)  // 注：延后执行回调，使连续事件可合并或重试有间隔
  }  // 注：结束当前语法块、列表或调用

  window.addEventListener('pagehide', flushNow)  // 注：注册监听器，接收指定的浏览器事件
  onScopeDispose(() => {  // 注：登记组件作用域销毁时的资源清理
    disposed = true  // 注：更新「已卸载」
    window.removeEventListener('pagehide', flushNow)  // 注：撤销此前注册的事件监听
    flushNow()  // 注：调用 flushNow 处理当前步骤
  })  // 注：结束当前语法块、列表或调用
  return schedule  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用
