// 职责：协调章节跳转、来源校验、浏览器历史与锚点。
import { onMounted, onScopeDispose, watch } from 'vue'  // 注：引入此文件依赖的模块 vue
import { positionFromHash, positionHash, type Position, type ReadingReference } from '../../entities/source'  // 注：引入此文件依赖的模块 ../../entities/source
import type { ReadingController } from '../../features/reading'  // 注：类型检查时引入 ../../features/reading

interface RouteOptions {  // 注：定义 RouteOptions 的类型约束
  readonly bookId: string  // 注：提供字段「书籍标识」
  readonly initialChapter: number  // 注：提供字段「初始章节」
  readonly noteMode: boolean  // 注：提供字段「noteMode」
}  // 注：结束当前语法块、列表或调用

export function useWorkspaceNavigation(options: RouteOptions, reading: ReadingController, notify: (message: string) => void) {  // 注：把阅读跳转与来源校验、历史记录同步组合起来
  let intent = 0  // 注：初始化「导航意图」

  async function open(target: Position, updateUrl: boolean, placement?: { anchor?: string; bottom?: boolean; instant?: boolean }) {  // 注：声明负责打开的异步函数
    const generation = ++intent  // 注：初始化「generation」
    const position = await reading.navigate(target, placement)  // 注：等待「阅读位置」的异步结果
    if (!position || intent !== generation) return  // 注：条件满足时提前返回，跳过后续操作
    if (updateUrl && !options.noteMode) {  // 注：依据此条件决定是否执行相关操作
      const path = `/read/${encodeURIComponent(options.bookId)}/${position.chapterIndex}`  // 注：编码动态 URL 片段，防止标识中的保留字符改变路径语义
      history.replaceState({}, '', path + positionHash(position))  // 注：调用 history.replaceState 处理当前步骤
    }  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用

  async function openReference(reference: ReadingReference) {  // 注：声明负责打开引用的异步函数
    const generation = ++intent  // 注：初始化「generation」
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      const target = await reading.verifyReference(reference)  // 注：等待「目标」的异步结果
      if (intent === generation) await open(target, true)  // 注：依据此条件决定是否执行相关操作
    } catch (cause) {  // 注：处理前一步抛出的异常
      if (intent === generation) notify(cause instanceof Error ? cause.message : '原文引用无法定位')  // 注：依据此条件决定是否执行相关操作
    }  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用

  function restore() {  // 注：声明负责恢复的函数
    const chapter = reading.current.value?.position.chapterIndex ?? options.initialChapter  // 注：初始化「章节」
    void open(positionFromHash(location.hash, chapter), false)  // 注：调用 open 处理当前步骤
  }  // 注：结束当前语法块、列表或调用

  function followSource(event: MouseEvent) {  // 注：声明负责followSource的函数
    if (event.defaultPrevented || !(event.target instanceof Element)) return  // 注：条件满足时提前返回，跳过后续操作
    const href = event.target.closest('a')?.getAttribute('href')  // 注：初始化「href」
    if (!href || !/^#source=\d+:\d+$/.test(href)) return  // 注：条件满足时提前返回，跳过后续操作
    event.preventDefault()  // 注：由组件接管该操作并取消浏览器默认行为
    void open(positionFromHash(href, 0), true)  // 注：调用 open 处理当前步骤
  }  // 注：结束当前语法块、列表或调用

  watch(reading.book, book => {  // 注：调用 watch 处理当前步骤
    if (book) document.title = book.title + ' · Gnosys'  // 注：依据此条件决定是否执行相关操作
  })  // 注：结束当前语法块、列表或调用
  onMounted(() => {  // 注：调用 onMounted 处理当前步骤
    window.addEventListener('hashchange', restore)  // 注：注册监听器，接收指定的浏览器事件
    void reading.loadBook()  // 注：调用 reading.loadBook 处理当前步骤
    void reading.loadOutline()  // 注：调用 reading.loadOutline 处理当前步骤
    restore()  // 注：调用 restore 处理当前步骤
  })  // 注：结束当前语法块、列表或调用
  onScopeDispose(() => {  // 注：登记组件作用域销毁时的资源清理
    intent++  // 注：递增此处使用的计数
    window.removeEventListener('hashchange', restore)  // 注：撤销此前注册的事件监听
  })  // 注：结束当前语法块、列表或调用
  return { open, openReference, followSource }  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用
