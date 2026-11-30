// 职责：读取服务端页面参数，选择并挂载书库、阅读或设置页。
import { createApp, type Component } from 'vue'  // 注：引入此文件依赖的模块 vue
import '../shared/styles/index.css'  // 注：引入此文件依赖的模块 ../shared/styles/index.css
import { installScrollIndicators } from '../shared/ui/scrollIndicators'  // 注：引入此文件依赖的模块 ../shared/ui/scrollIndicators

const root = document.querySelector<HTMLElement>('#gnosys-app')  // 注：初始化「根节点」
if (!root) throw new Error('阅读器入口不存在')  // 注：条件满足时抛出异常，由上层显示或处理

function present(component: Component, element: HTMLElement, props: Record<string, unknown>) {  // 注：声明负责present的函数
  const app = createApp(component, props)  // 注：初始化「应用」
  app.onUnmount(installScrollIndicators())  // 注：调用 app.onUnmount 处理当前步骤
  app.mount(element)  // 注：调用 app.mount 处理当前步骤
}  // 注：结束当前语法块、列表或调用

async function mount(element: HTMLElement) {  // 注：声明负责mount的异步函数
  const { page, bookId, chapterIndex, noteMode } = element.dataset  // 注：从现有数据或控制器取出本处需要的字段
  if (page === 'library') {  // 注：依据此条件决定是否执行相关操作
    const { default: LibraryPage } = await import('../pages/LibraryPage.vue')  // 注：从现有数据或控制器取出本处需要的字段
    const release = JSON.parse(document.querySelector('#gnosys-release')?.textContent ?? 'null')  // 注：初始化「版本信息」
    present(LibraryPage, element, { release })  // 注：调用 present 处理当前步骤
  } else if (page === 'settings') {  // 注：在上一条件不满足时检查下一条件
    const { default: SettingsPage } = await import('../pages/SettingsPage.vue')  // 注：从现有数据或控制器取出本处需要的字段
    present(SettingsPage, element, {})  // 注：调用 present 处理当前步骤
  } else if (page === 'reader') {  // 注：在上一条件不满足时检查下一条件
    const initialChapter = Number(chapterIndex)  // 注：初始化「初始章节」
    if (!bookId || chapterIndex === undefined || !Number.isSafeInteger(initialChapter) || initialChapter < 0) {  // 注：依据此条件决定是否执行相关操作
      throw new Error('阅读器启动参数无效')  // 注：以明确的异常终止当前操作
    }  // 注：结束当前语法块、列表或调用
    const { default: ReaderPage } = await import('../pages/ReaderPage.vue')  // 注：从现有数据或控制器取出本处需要的字段
    present(ReaderPage, element, { bookId, initialChapter, noteMode: noteMode === 'true' })  // 注：调用 present 处理当前步骤
  } else {  // 注：进入上述条件不满足时的分支
    throw new Error('页面启动参数无效')  // 注：以明确的异常终止当前操作
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

void mount(root).catch(error => {  // 注：调用 mount 处理当前步骤
  root.textContent = error instanceof Error ? error.message : '页面载入失败'  // 注：更新「root.textContent」
})  // 注：结束当前语法块、列表或调用
