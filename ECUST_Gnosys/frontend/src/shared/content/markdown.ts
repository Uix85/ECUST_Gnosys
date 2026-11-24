import DOMPurify from 'dompurify'
import commonLanguages from 'highlight.js/lib/common'
import katex from 'katex'
import MarkdownIt from 'markdown-it'
import texmath from 'markdown-it-texmath'
import 'highlight.js/styles/github.css'
import 'katex/dist/katex.min.css'
import 'markdown-it-texmath/css/texmath.css'

let allLanguages: typeof commonLanguages | undefined
const markdown = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: false,
  highlight(code, language) {
    const engine = commonLanguages.getLanguage(language) ? commonLanguages : allLanguages
    return language && engine?.getLanguage(language)
      ? engine.highlight(code, { language, ignoreIllegals: true }).value
      : ''
  },
})
markdown.use(texmath, {
  engine: katex,
  delimiters: ['dollars', 'brackets'],
  katexOptions: { throwOnError: false, strict: 'ignore', trust: false, maxExpand: 1000 },
})

export async function renderMarkdown(text: string): Promise<string> {
  const env = {}
  const tokens = markdown.parse(text, env)
  if (!allLanguages && tokens.some(token => {
    const language = token.type === 'fence' ? token.info.trim().split(/\s+/)[0] : ''
    return language && !commonLanguages.getLanguage(language)
  })) {
    allLanguages = await import('highlight.js').then(module => module.default).catch(() => undefined)
  }
  const box = document.createElement('div')
  box.append(DOMPurify.sanitize(markdown.renderer.render(tokens, markdown.options, env), {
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
