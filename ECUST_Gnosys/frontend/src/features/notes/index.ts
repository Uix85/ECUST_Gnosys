// 职责：声明笔记功能供工作区使用的公开入口。
export { default as NotesPane } from './NotesPane.vue'  // 注：通过功能入口暴露来自 ./NotesPane.vue
export { useNotes } from './useNotes'  // 注：通过功能入口暴露来自 ./useNotes
