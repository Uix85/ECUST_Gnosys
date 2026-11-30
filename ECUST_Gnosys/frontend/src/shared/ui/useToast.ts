// 职责：管理提示文本、显示期限及定时器清理。
import { onScopeDispose, readonly, ref } from 'vue'  // 注：引入此文件依赖的模块 vue

export function useToast() {  // 注：创建用于显示临时消息的状态与清理逻辑
  const message = ref('')  // 注：初始化「消息」
  let timer: ReturnType<typeof setTimeout> | undefined  // 注：预留「定时器」供后续流程更新
  function show(value: string) {  // 注：声明负责显示的函数
    clearTimeout(timer)  // 注：取消尚未触发的定时任务
    message.value = value  // 注：更新「消息」
    timer = setTimeout(() => { message.value = '' }, 5500)  // 注：延后执行回调，使连续事件可合并或重试有间隔
  }  // 注：结束当前语法块、列表或调用
  onScopeDispose(() => clearTimeout(timer))  // 注：登记组件作用域销毁时的资源清理
  return { message: readonly(message), show }  // 注：通过只读引用把状态交给调用组件
}  // 注：结束当前语法块、列表或调用
