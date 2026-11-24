import DOMPurify from 'dompurify'
import hljs from 'highlight.js'
import katex from 'katex'
import MarkdownIt from 'markdown-it'
import texmath from 'markdown-it-texmath'
import 'highlight.js/styles/github.css'
import 'katex/dist/katex.min.css'
import 'markdown-it-texmath/css/texmath.css'

const markdown = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: false,
  highlight(code, language) {
    return language && hljs.getLanguage(language)
      ? hljs.highlight(code, { language, ignoreIllegals: true }).value
      : ''
  },
})
markdown.use(texmath, {
  engine: katex,
  delimiters: ['dollars', 'brackets'],
  katexOptions: { throwOnError: false, strict: 'ignore', trust: false, maxExpand: 1000 },
})

export function renderMarkdown(text: string): string {
  const box = document.createElement('div')
  box.append(DOMPurify.sanitize(markdown.render(text), {
    RETURN_DOM_FRAGMENT: true,
    USE_PROFILES: { html: true, mathMl: true },
    ADD_ATTR: ['target'],
    FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form'],
    FORBID_ATTR: ['srcdoc'],
  }))
  for (const anchor of box.querySelectorAll('a')) {
    const href = anchor.getAttribute('href') ?? ''
    if (/^(?:https?:|mailto:|\/\/)/i.test(href)) {
      anchor.target = '_blank'
      anchor.rel = 'noopener noreferrer'
    } else if (href && !href.startsWith('#') && !href.startsWith('/')) {
      anchor.removeAttribute('href')
    }
  }
  for (const item of box.querySelectorAll('li')) {
    const node = item.firstChild
    const value = node?.textContent ?? ''
    if (node?.nodeType !== Node.TEXT_NODE || !/^\[[ xX]\] /.test(value)) continue
    node.textContent = value.slice(4)
    const input = document.createElement('input')
    const checked = /^\[[xX]\]/.test(value)
    input.type = 'checkbox'
    input.disabled = true
    if (checked) input.setAttribute('checked', '')
    input.setAttribute('aria-label', checked ? '已完成' : '未完成')
    item.prepend(input)
  }
  return box.innerHTML
}
