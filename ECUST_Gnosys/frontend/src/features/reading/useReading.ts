// 职责：管理单书的目录、章节、定位、书签和进度状态。
import { onScopeDispose, readonly, shallowRef } from 'vue'  // 注：引入此文件依赖的模块 vue
import type { Position, SourceReference } from '../../entities/source'  // 注：类型检查时引入 ../../entities/source
import { readingApi, type Chapter, type OutlineNode } from './readingApi'  // 注：引入此文件依赖的模块 ./readingApi
import { useReadingProgress } from './useReadingProgress'  // 注：引入此文件依赖的模块 ./useReadingProgress

interface ReadingLocation {  // 注：定义 ReadingLocation 的类型约束
  readonly chapter: Chapter  // 注：提供字段「章节」
  readonly position: Position  // 注：提供字段「阅读位置」
  readonly navigationId: number  // 注：提供字段「导航标识」
  readonly anchor?: string  // 注：声明可缺省字段「锚点」
  readonly bottom?: boolean  // 注：声明可缺省字段「章末」
  readonly instant?: boolean  // 注：声明可缺省字段「立即」
}  // 注：结束当前语法块、列表或调用

export function useReading(bookId: string, notify: (message: string) => void) {  // 注：为当前书创建阅读状态、位置追踪和生命周期管理
  const api = readingApi(bookId)  // 注：初始化「功能接口」
  const current = shallowRef<ReadingLocation>()  // 注：保存当前章节、实际定位与视图跳转参数
  const outline = shallowRef<OutlineNode[]>([])  // 注：保存当前书的目录树条目，供目录和对话引用使用
  const book = shallowRef<Awaited<ReturnType<typeof api.book>>>()  // 注：以浅响应式引用保存状态，替换整体时通知视图
  const loading = shallowRef(false)  // 注：以浅响应式引用保存状态，替换整体时通知视图
  const error = shallowRef('')  // 注：以浅响应式引用保存状态，替换整体时通知视图
  const outlineError = shallowRef('')  // 注：以浅响应式引用保存状态，替换整体时通知视图
  const visiblePosition = shallowRef<SourceReference>()  // 注：保存实际可见段落的可验证来源，供书签与笔记使用
  const scheduleProgress = useReadingProgress(api.saveProgress, cause => { notify(message(cause)) })  // 注：初始化「调度进度」
  const outlineLifetime = new AbortController()  // 注：初始化「outlineLifetime」
  let request: AbortController | undefined  // 注：预留「请求」供后续流程更新
  let refreshRequest: AbortController | undefined  // 注：预留「刷新请求」供后续流程更新
  let navigationId = 0  // 注：维护每次成功导航的序号，通知视图重新定位

  async function loadOutline() {  // 注：声明负责loadOutline的异步函数
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      const items = await api.outline(outlineLifetime.signal)  // 注：等待「条目列表」的异步结果
      if (!outlineLifetime.signal.aborted) outline.value = items  // 注：依据此条件决定是否执行相关操作
    } catch (cause) {  // 注：处理前一步抛出的异常
      if (!outlineLifetime.signal.aborted) outlineError.value = message(cause)  // 注：依据此条件决定是否执行相关操作
    }  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用

  async function loadBook() {  // 注：声明负责loadBook的异步函数
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      const details = await api.book(outlineLifetime.signal)  // 注：等待「详情」的异步结果
      if (!outlineLifetime.signal.aborted) book.value = details  // 注：依据此条件决定是否执行相关操作
    } catch (cause) {  // 注：处理前一步抛出的异常
      if (!outlineLifetime.signal.aborted) notify(message(cause))  // 注：依据此条件决定是否执行相关操作
    }  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用

  async function navigate(target: Position, placement: { anchor?: string; bottom?: boolean; instant?: boolean } = {}): Promise<Position | undefined> {  // 注：解析目标位置并载入对应章节，同章时复用当前章节
    request?.abort()  // 注：取消尚未完成的请求，避免它提交过期结果
    refreshRequest?.abort()  // 注：取消旧的章节刷新，防止覆盖更新后的正文
    const controller = new AbortController()  // 注：创建本次请求独立的取消信号
    request = controller  // 注：把当前请求登记为唯一可提交结果的请求
    error.value = ''  // 注：更新「错误」
    const previous = current.value?.chapter  // 注：读取现有章节供同章跳转复用
    loading.value = previous?.chapter_idx !== target.chapterIndex  // 注：只在需要切换到其他章时显示加载状态
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      const chapter = previous?.chapter_idx === target.chapterIndex  // 注：初始化「章节」
        ? previous  // 注：命中同一章时直接使用已有章节数据
        : await api.chapter(target.chapterIndex, controller.signal)  // 注：跨章时请求完整章节，并允许取消请求
      if (request !== controller || controller.signal.aborted) return  // 注：检查请求是否仍有效，过滤已取消操作
      const paragraphIndex = placement.bottom  // 注：根据章节末尾跳转、请求段落和回退顺序决定落点
        ? (chapter.paragraphs.at(-1)?.paragraph_index ?? 0)  // 注：继续计算当前条件表达式的一个分支
        : chapter.paragraphs.some(p => p.paragraph_index === target.paragraphIndex)  // 注：检查目标段落是否仍可在返回的章节中定位
          ? target.paragraphIndex  // 注：继续计算当前条件表达式的一个分支
          : (chapter.paragraphs[0]?.paragraph_index ?? 0)  // 注：继续计算当前条件表达式的一个分支
      const position = { chapterIndex: chapter.chapter_idx, paragraphIndex }  // 注：初始化「阅读位置」
      visiblePosition.value = undefined  // 注：更新「可见项阅读位置」
      current.value = { chapter, position, navigationId: ++navigationId, ...placement }  // 注：原子更新章节与落点，并递增视图导航序号
      observe(position, true)  // 注：立即记录本次成功跳转到的位置
      return position  // 注：返回当前计算的结果
    } catch (cause) {  // 注：处理前一步抛出的异常
      if (request === controller && !controller.signal.aborted) error.value = message(cause)  // 注：检查请求是否仍有效，过滤已取消操作
    } finally {  // 注：在成功和失败后都执行清理
      if (request === controller) {  // 注：依据此条件决定是否执行相关操作
        request = undefined  // 注：更新「请求」
        loading.value = false  // 注：更新「加载状态」
      }  // 注：结束当前语法块、列表或调用
    }  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用

  async function refreshChapter(chapterIndex?: number) {  // 注：刷新当前章旁注等内容，沿用原导航落点
    const previous = current.value  // 注：初始化「上一项」
    if (!previous || loading.value || (chapterIndex !== undefined && previous.chapter.chapter_idx !== chapterIndex)) return  // 注：条件满足时提前返回，跳过后续操作
    refreshRequest?.abort()  // 注：取消旧的章节刷新，防止覆盖更新后的正文
    const controller = new AbortController()  // 注：创建本次请求独立的取消信号
    refreshRequest = controller  // 注：更新「刷新请求」
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      const chapter = await api.chapter(previous.chapter.chapter_idx, controller.signal)  // 注：等待「章节」的异步结果
      if (!controller.signal.aborted && current.value === previous) current.value = { ...previous, chapter }  // 注：检查请求是否仍有效，过滤已取消操作
    } catch (cause) {  // 注：处理前一步抛出的异常
      if (!controller.signal.aborted) notify(message(cause))  // 注：检查请求是否仍有效，过滤已取消操作
    }  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用

  function observe(position: Position, immediate = false) {  // 注：把可见段落转换成包含指纹的来源与阅读进度
    const chapter = current.value?.chapter  // 注：初始化「章节」
    if (chapter?.chapter_idx !== position.chapterIndex) return  // 注：条件满足时提前返回，跳过后续操作
    const paragraph = chapter.paragraphs.find(item => item.paragraph_index === position.paragraphIndex)  // 注：初始化「段落」
    if (!paragraph || !paragraph.text || !paragraph.fingerprint) return  // 注：条件满足时提前返回，跳过后续操作
    visiblePosition.value = { ...position, fingerprint: paragraph.fingerprint, quote: paragraph.text }  // 注：更新「可见项阅读位置」
    scheduleProgress(visiblePosition.value, immediate)  // 注：调用 scheduleProgress 处理当前步骤
  }  // 注：结束当前语法块、列表或调用

  async function bookmark(): Promise<boolean> {  // 注：以当前可见段落的来源创建书签
    const ref = visiblePosition.value  // 注：初始化「ref」
    if (!ref) return false  // 注：条件满足时提前返回，跳过后续操作
    try {  // 注：执行可能失败的操作，由后面的异常分支处理
      await api.addBookmark(ref)  // 注：等待 api.addBookmark 处理当前步骤
      notify('已添加书签')  // 注：调用 notify 处理当前步骤
      return true  // 注：返回成功标志
    } catch (cause) {  // 注：处理前一步抛出的异常
      notify(message(cause))  // 注：调用 notify 处理当前步骤
      return false  // 注：返回失败或未执行标志
    }  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用

  onScopeDispose(() => {  // 注：登记组件作用域销毁时的资源清理
    request?.abort()  // 注：取消尚未完成的请求，避免它提交过期结果
    refreshRequest?.abort()  // 注：取消旧的章节刷新，防止覆盖更新后的正文
    outlineLifetime.abort()  // 注：调用 outlineLifetime.abort 处理当前步骤
  })  // 注：结束当前语法块、列表或调用

  return {  // 注：返回对外结果对象
    current: readonly(current), outline: readonly(outline), book: readonly(book), loading: readonly(loading),  // 注：通过只读引用把状态交给调用组件
    error: readonly(error), outlineError: readonly(outlineError), visiblePosition: readonly(visiblePosition),  // 注：通过只读引用把状态交给调用组件
    loadBook, loadOutline, navigate, observe, bookmark, refreshChapter, verifyReference: api.checkReference,  // 注：将「loadBook」传入当前表达式
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

function message(cause: unknown): string {  // 注：声明负责消息的函数
  return cause instanceof Error ? cause.message : '章节读取失败'  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

export type ReadingController = ReturnType<typeof useReading>  // 注：定义 ReadingController 的类型约束
