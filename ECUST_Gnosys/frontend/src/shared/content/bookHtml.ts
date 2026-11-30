// 职责：净化书籍 HTML 并重写书内图片地址。
import DOMPurify from 'dompurify'  // 注：引入此文件依赖的模块 dompurify

const options = { FORBID_TAGS: ['style', 'iframe', 'form'] }  // 注：保留原有电子书 HTML 过滤规则

export function renderBookHtml(html: string, bookId: string, standalone = false): string {  // 注：净化原文并在需要时重写图片地址
  if (!/<img\b/i.test(html)) return DOMPurify.sanitize(html, options)  // 注：没有图片的段落直接取净化后的 HTML
  const body = DOMPurify.sanitize(html, { ...options, RETURN_DOM: true })  // 注：复用净化后的容器处理图片，不搬运节点
  for (const image of body.querySelectorAll('img[src]')) {  // 注：依次处理集合中的条目
    if (standalone) image.classList.add('book-image')  // 注：依据此条件决定是否执行相关操作
    const source = image.getAttribute('src') ?? ''  // 注：初始化「原文来源」
    if (!source || /^(?:https?:|\/)/i.test(source)) continue  // 注：筛掉不满足要求的当前条目
    const name = source.split('/').pop()  // 注：初始化「名称」
    if (name) image.setAttribute('src', `/api/v1/books/${encodeURIComponent(bookId)}/images/${encodeURIComponent(name)}`)  // 注：把书内图片路由到当前书籍的图片接口
  }  // 注：结束当前语法块、列表或调用
  return body.innerHTML  // 注：把处理后的正文交给 Vue
}  // 注：结束当前语法块、列表或调用
