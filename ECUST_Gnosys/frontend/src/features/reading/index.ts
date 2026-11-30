// 职责：声明阅读功能的视图、控制器和 API 类型边界。
export { default as ChapterView } from './ChapterView.vue'  // 注：通过功能入口暴露来自 ./ChapterView.vue
export { default as NavigationPane } from './NavigationPane.vue'  // 注：通过功能入口暴露来自 ./NavigationPane.vue
export { useReading } from './useReading'  // 注：通过功能入口暴露来自 ./useReading
export type { ReadingController } from './useReading'  // 注：通过功能入口暴露来自 ./useReading
export { outlineReference } from './readingApi'  // 注：通过功能入口暴露来自 ./readingApi
