// 职责：补充第三方依赖的 TypeScript 类型声明。
declare module 'markdown-it-texmath' {  // 注：将「declare」传入当前表达式
  import type MarkdownIt from 'markdown-it'  // 注：类型检查时引入 markdown-it
  const plugin: (md: MarkdownIt, options: object) => void  // 注：初始化「plugin」
  export default plugin  // 注：将「导出」传入当前表达式
}  // 注：结束当前语法块、列表或调用

declare module 'highlight.js/lib/common' {  // 注：将「declare」传入当前表达式
  import hljs from 'highlight.js'  // 注：引入此文件依赖的模块 highlight.js
  export default hljs  // 注：将「导出」传入当前表达式
}  // 注：结束当前语法块、列表或调用
