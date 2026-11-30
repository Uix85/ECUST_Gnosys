// 职责：创建沙箱窗口并限制页面导航和外链打开方式。
import { BrowserWindow, shell } from 'electron'  // 注：引入此文件依赖的模块 electron

export function pageUrl(value: string): URL {  // 注：解析并校验应用窗口允许加载的本机地址
  const url = new URL(value)  // 注：初始化「地址」
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.username || url.password) {  // 注：依据此条件决定是否执行相关操作
    throw new Error('GNOSYS_DESKTOP_URL 必须是 HTTP 回环地址（127.0.0.1）')  // 注：以明确的异常终止当前操作
  }  // 注：结束当前语法块、列表或调用
  return url  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

function openExternal(value: string) {  // 注：把支持的外部链接交给系统的默认应用
  try {  // 注：执行可能失败的操作，由后面的异常分支处理
    const url = new URL(value)  // 注：初始化「地址」
    if (['http:', 'https:', 'mailto:'].includes(url.protocol)) {  // 注：依据此条件决定是否执行相关操作
      void shell.openExternal(url.href).catch(error => console.warn('打开外部链接失败', error))  // 注：调用 shell.openExternal 处理当前步骤
    }  // 注：结束当前语法块、列表或调用
  } catch {  // 注：处理前一步抛出的异常
    // An invalid link has no destination.
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

export function createWindow(page: URL) {  // 注：创建并配置承载阅读器的 Electron 窗口
  const window = new BrowserWindow({  // 注：创建阅读器窗口，限制渲染进程的权限
    width: 1440,  // 注：提供字段「宽度」
    height: 960,  // 注：提供字段「height」
    show: false,  // 注：提供字段「显示」
    title: 'Gnosys',  // 注：提供字段「标题」
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },  // 注：开启沙箱和上下文隔离，关闭页面的 Node.js 访问
  })  // 注：结束当前语法块、列表或调用
  window.webContents.setWindowOpenHandler(({ url }) => {  // 注：统一处理页面发起的新窗口请求
    try { if (new URL(url).origin !== page.origin) openExternal(url) } catch { /* Deny invalid URLs. */ }  // 注：将「try」传入当前表达式
    return { action: 'deny' }  // 注：阻止 Electron 为该请求另建窗口
  })  // 注：结束当前语法块、列表或调用
  window.webContents.on('will-navigate', (event, url) => {  // 注：管理页面触发的顶层导航
    if (new URL(url).origin === page.origin) return  // 注：条件满足时提前返回，跳过后续操作
    event.preventDefault()  // 注：由组件接管该操作并取消浏览器默认行为
    openExternal(url)  // 注：调用 openExternal 处理当前步骤
  })  // 注：结束当前语法块、列表或调用
  // External redirects stay outside the app window as well.
  window.webContents.on('will-redirect', (event, url) => {  // 注：管理服务端重定向，阻止跳转到应用来源之外
    if (new URL(url).origin !== page.origin) event.preventDefault()  // 注：由组件接管该操作并取消浏览器默认行为
  })  // 注：结束当前语法块、列表或调用
  return window  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用
