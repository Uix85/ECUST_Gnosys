// 职责：统一读取本地存储中的受支持选项。
export function readPreference(key: string): string | null {  // 注：声明负责readPreference的函数
  try { return localStorage.getItem(key) } catch { return null }  // 注：访问在本机浏览器中持久保存的界面偏好
}  // 注：结束当前语法块、列表或调用

export function writePreference(key: string, value: string) {  // 注：声明负责writePreference的函数
  try { localStorage.setItem(key, value) } catch { /* Keep the in-memory value. */ }  // 注：访问在本机浏览器中持久保存的界面偏好
}  // 注：结束当前语法块、列表或调用
