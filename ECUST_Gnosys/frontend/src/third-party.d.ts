declare module 'markdown-it-texmath' {
  import type MarkdownIt from 'markdown-it'
  const plugin: (md: MarkdownIt, options: object) => void
  export default plugin
}
