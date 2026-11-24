import { app, BrowserWindow, dialog, Menu } from 'electron'
import { createWindow, pageUrl } from './window.js'

const defaultPage = 'http://127.0.0.1:8123/preview/'

async function openReader() {
  let window: BrowserWindow | undefined
  try {
    const page = pageUrl(process.env.GNOSYS_DESKTOP_URL ?? defaultPage)
    window = createWindow(page)
    await window.loadURL(page.href)
    if (!window.isDestroyed()) window.show()
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '未知错误'
    dialog.showErrorBox('Gnosys 无法打开', '请先启动本机 Server，再打开阅读器。\n\n' + message)
    if (window && !window.isDestroyed()) window.destroy()
    app.quit()
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const window = BrowserWindow.getAllWindows()[0]
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })
  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    void openReader()
  })
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) void openReader() })
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
}
