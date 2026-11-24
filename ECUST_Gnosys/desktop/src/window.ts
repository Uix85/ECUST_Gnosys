import { BrowserWindow, shell } from 'electron'

export function pageUrl(value: string): URL {
  const url = new URL(value)
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.username || url.password) {
    throw new Error('GNOSYS_DESKTOP_URL 必须是 HTTP 回环地址（127.0.0.1）')
  }
  return url
}

function openExternal(value: string) {
  try {
    const url = new URL(value)
    if (['http:', 'https:', 'mailto:'].includes(url.protocol)) {
      void shell.openExternal(url.href).catch(error => console.warn('打开外部链接失败', error))
    }
  } catch {
    // An invalid link has no destination.
  }
}

export function createWindow(page: URL) {
  const window = new BrowserWindow({
    width: 1440,
    height: 960,
    show: false,
    title: 'Gnosys',
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  })
  window.webContents.setWindowOpenHandler(({ url }) => {
    try { if (new URL(url).origin !== page.origin) openExternal(url) } catch { /* Deny invalid URLs. */ }
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin === page.origin) return
    event.preventDefault()
    openExternal(url)
  })
  // External redirects stay outside the app window as well.
  window.webContents.on('will-redirect', (event, url) => {
    if (new URL(url).origin !== page.origin) event.preventDefault()
  })
  return window
}
