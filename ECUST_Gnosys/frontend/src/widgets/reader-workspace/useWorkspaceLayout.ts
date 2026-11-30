// 职责：管理响应式侧栏开关、可持久化宽度和工作区样式。
import { computed, onScopeDispose, ref } from 'vue'  // 注：引入此文件依赖的模块 vue
import { readPreference, writePreference } from '../../shared/ui/storage'  // 注：引入此文件依赖的模块 ../../shared/ui/storage

export type Sidebar = 'nav' | 'inspector'  // 注：定义 Sidebar 的类型约束
const keys: Record<Sidebar, string> = { nav: 'gnosys-navigation-width', inspector: 'gnosys-inspector-width' }  // 注：初始化「keys」

export function useWorkspaceLayout(noteMode: boolean) {  // 注：根据阅读模式和屏幕尺寸管理工作区布局
  const query = matchMedia('(max-width: 800px)')  // 注：初始化「查询」
  const narrow = ref(query.matches)  // 注：初始化「窄屏」
  const viewport = ref(document.documentElement.clientWidth || innerWidth)  // 注：初始化「视口」
  const showOutline = ref(!narrow.value)  // 注：初始化「显示目录」
  const showInspector = ref(!narrow.value || noteMode)  // 注：初始化「显示右栏」
  const semantic = ref(true)  // 注：初始化「语义旁注」
  const dragging = ref(false)  // 注：初始化「dragging」
  const draftWidth = ref<Record<Sidebar, number>>({  // 注：初始化「草稿宽度」
    nav: parseFloat(readPreference(keys.nav) ?? '') || 242,  // 注：提供字段「左栏」
    inspector: parseFloat(readPreference(keys.inspector) ?? '') || 394,  // 注：提供字段「右栏」
  })  // 注：结束当前语法块、列表或调用
  const min = computed(() => Math.max(1, Math.ceil(viewport.value / 50)))  // 注：初始化「下限」
  const max = computed(() => Math.min(Math.floor(viewport.value / 3), Math.floor((viewport.value - 44 - 320) / 2)))  // 注：初始化「上限」
  const adjustable = computed(() => !narrow.value && max.value > min.value)  // 注：初始化「可调整」
  const bounded = (width: number) => Math.max(min.value, Math.min(max.value, Math.round(width)))  // 注：初始化「bounded」
  const widths = computed(() => ({ nav: bounded(draftWidth.value.nav), inspector: bounded(draftWidth.value.inspector) }))  // 注：初始化「widths」

  function resize() { viewport.value = document.documentElement.clientWidth || innerWidth }  // 注：声明负责resize的函数
  function switchMode() {  // 注：声明负责switchMode的函数
    narrow.value = query.matches  // 注：更新「窄屏」
    showOutline.value = !query.matches  // 注：更新「显示目录」
    showInspector.value = !query.matches  // 注：更新「显示右栏」
  }  // 注：结束当前语法块、列表或调用
  window.addEventListener('resize', resize)  // 注：注册监听器，接收指定的浏览器事件
  query.addEventListener('change', switchMode)  // 注：注册监听器，接收指定的浏览器事件
  onScopeDispose(() => {  // 注：登记组件作用域销毁时的资源清理
    window.removeEventListener('resize', resize)  // 注：撤销此前注册的事件监听
    query.removeEventListener('change', switchMode)  // 注：撤销此前注册的事件监听
  })  // 注：结束当前语法块、列表或调用

  function width(sidebar: Sidebar, pixels: number, persist = false) {  // 注：声明负责宽度的函数
    if (!adjustable.value) return  // 注：条件满足时提前返回，跳过后续操作
    if (pixels < min.value) {  // 注：依据此条件决定是否执行相关操作
      if (sidebar === 'nav') showOutline.value = false  // 注：依据此条件决定是否执行相关操作
      else showInspector.value = false  // 注：进入前述条件未满足时的分支
      return  // 注：返回调用处并提前结束处理
    }  // 注：结束当前语法块、列表或调用
    draftWidth.value[sidebar] = bounded(pixels)  // 注：将「草稿宽度」传入当前表达式
    if (persist) writePreference(keys[sidebar], String(draftWidth.value[sidebar]))  // 注：依据此条件决定是否执行相关操作
  }  // 注：结束当前语法块、列表或调用

  const style = computed(() => adjustable.value  // 注：初始化「样式」
    ? { '--nav-width': widths.value.nav + 'px', '--panel-width': widths.value.inspector + 'px' }  // 注：继续计算当前条件表达式的一个分支
    : {})  // 注：继续计算当前条件表达式的一个分支
  return { showOutline, showInspector, semantic, dragging, min, max, adjustable, widths, style, width }  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用
