// 职责：把文本生成临时下载链接并清理资源。
export function downloadMarkdown(text: string, filename: string) {  // 注：把文本保存为供浏览器下载的 Markdown 文件
  const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' })  // 注：初始化「blob」
  const url = URL.createObjectURL(blob)  // 注：初始化「地址」
  const link = document.createElement('a')  // 注：初始化「link」
  link.href = url  // 注：更新「link.href」
  link.download = filename  // 注：更新「link.download」
  link.click()  // 注：调用 link.click 处理当前步骤
  setTimeout(() => URL.revokeObjectURL(url), 1000)  // 注：延后执行回调，使连续事件可合并或重试有间隔
}  // 注：结束当前语法块、列表或调用
