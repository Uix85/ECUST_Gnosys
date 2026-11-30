// 职责：配置 Markdown、公式、高亮和链接净化。
import DOMPurify from 'dompurify'  // 注：引入此文件依赖的模块 dompurify
import commonLanguages from 'highlight.js/lib/common'  // 注：引入此文件依赖的模块 highlight.js/lib/common
import katex from 'katex'  // 注：引入此文件依赖的模块 katex
import MarkdownIt from 'markdown-it'  // 注：引入此文件依赖的模块 markdown-it
import texmath from 'markdown-it-texmath'  // 注：引入此文件依赖的模块 markdown-it-texmath
import 'highlight.js/styles/github.css'  // 注：引入此文件依赖的模块 highlight.js/styles/github.css
import 'katex/dist/katex.min.css'  // 注：引入此文件依赖的模块 katex/dist/katex.min.css
import 'markdown-it-texmath/css/texmath.css'  // 注：引入此文件依赖的模块 markdown-it-texmath/css/texmath.css

let allLanguages: typeof commonLanguages | undefined  // 注：预留「allLanguages」供后续流程更新
const markdown = new MarkdownIt({  // 注：初始化「markdown」
  html: false,  // 注：提供字段「HTML」
  linkify: true,  // 注：提供字段「linkify」
  breaks: false,  // 注：提供字段「breaks」
  highlight(code, language) {  // 注：实现高亮操作的处理过程
    const engine = commonLanguages.getLanguage(language) ? commonLanguages : allLanguages  // 注：初始化「engine」
    return language && engine?.getLanguage(language)  // 注：返回当前计算的结果
      ? engine.highlight(code, { language, ignoreIllegals: true }).value  // 注：继续计算当前条件表达式的一个分支
      : ''  // 注：继续计算当前条件表达式的一个分支
  },  // 注：结束当前语法块、列表或调用
})  // 注：结束当前语法块、列表或调用
markdown.use(texmath, {  // 注：调用 markdown.use 处理当前步骤
  engine: katex,  // 注：提供字段「engine」
  delimiters: ['dollars', 'brackets'],  // 注：提供字段「delimiters」
  katexOptions: { throwOnError: false, strict: 'ignore', trust: false, maxExpand: 1000 },  // 注：提供字段「katexOptions」
})  // 注：结束当前语法块、列表或调用

export async function renderMarkdown(text: string): Promise<string> {  // 注：声明负责renderMarkdown的异步函数
  const env = {}  // 注：初始化「env」
  const tokens = markdown.parse(text, env)  // 注：初始化「tokens」
  if (!allLanguages && tokens.some(token => {  // 注：依据此条件决定是否执行相关操作
    const language = token.type === 'fence' ? token.info.trim().split(/\s+/)[0] : ''  // 注：初始化「language」
    return language && !commonLanguages.getLanguage(language)  // 注：返回当前计算的结果
  })) {  // 注：续写多行表达式或类型定义
    allLanguages = await import('highlight.js').then(module => module.default).catch(() => undefined)  // 注：更新「allLanguages」
  }  // 注：结束当前语法块、列表或调用
  const box = document.createElement('div')  // 注：初始化「box」
  box.append(DOMPurify.sanitize(markdown.renderer.render(tokens, markdown.options, env), {  // 注：调用 box.append 处理当前步骤
    RETURN_DOM_FRAGMENT: true,  // 注：提供字段「RETURN_DOM_FRAGMENT」
    USE_PROFILES: { html: true, mathMl: true },  // 注：提供字段「USE_PROFILES」
    ADD_ATTR: ['target'],  // 注：提供字段「ADD_ATTR」
    FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form'],  // 注：提供字段「FORBID_TAGS」
    FORBID_ATTR: ['srcdoc'],  // 注：提供字段「FORBID_ATTR」
  }))  // 注：结束当前语法块、列表或调用
  for (const anchor of box.querySelectorAll('a')) {  // 注：依次处理集合中的条目
    const href = anchor.getAttribute('href') ?? ''  // 注：初始化「href」
    if (/^(?:https?:|mailto:|\/\/)/i.test(href)) {  // 注：依据此条件决定是否执行相关操作
      anchor.target = '_blank'  // 注：更新「anchor.target」
      anchor.rel = 'noopener noreferrer'  // 注：更新「anchor.rel」
    } else if (href && !href.startsWith('#') && !href.startsWith('/')) {  // 注：在上一条件不满足时检查下一条件
      anchor.removeAttribute('href')  // 注：调用 anchor.removeAttribute 处理当前步骤
    }  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用
  for (const item of box.querySelectorAll('li')) {  // 注：依次处理集合中的条目
    const node = item.firstChild  // 注：初始化「node」
    const value = node?.textContent ?? ''  // 注：初始化「值」
    if (node?.nodeType !== Node.TEXT_NODE || !/^\[[ xX]\] /.test(value)) continue  // 注：筛掉不满足要求的当前条目
    node.textContent = value.slice(4)  // 注：更新「node.textContent」
    const input = document.createElement('input')  // 注：初始化「输入项」
    const checked = /^\[[xX]\]/.test(value)  // 注：初始化「checked」
    input.type = 'checkbox'  // 注：更新「input.type」
    input.disabled = true  // 注：更新「input.disabled」
    if (checked) input.setAttribute('checked', '')  // 注：依据此条件决定是否执行相关操作
    input.setAttribute('aria-label', checked ? '已完成' : '未完成')  // 注：调用 input.setAttribute 处理当前步骤
    item.prepend(input)  // 注：调用 item.prepend 处理当前步骤
  }  // 注：结束当前语法块、列表或调用
  return box.innerHTML  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用
