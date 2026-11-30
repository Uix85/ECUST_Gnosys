// 职责：把浏览器实际选区裁剪成可引用的段落与原文片段。
import type { ParagraphReference } from '../../entities/source'  // 注：类型检查时引入 ../../entities/source
import type { Chapter } from './readingApi'  // 注：类型检查时引入 ./readingApi

export interface ReadingSelection {  // 注：定义 ReadingSelection 的类型约束
  readonly references: readonly ParagraphReference[]  // 注：提供字段「引用列表」
  readonly top: number  // 注：提供字段「top」
  readonly left: number  // 注：提供字段「left」
}  // 注：结束当前语法块、列表或调用

export function readSelection(root: HTMLElement, chapter: Chapter, selection: Selection | null): ReadingSelection | undefined {  // 注：根据浏览器选区生成带段落定位的引用片段
  if (!selection?.rangeCount || selection.isCollapsed) return  // 注：条件满足时提前返回，跳过后续操作
  const range = selection.getRangeAt(0)  // 注：初始化「range」
  if (!range.intersectsNode(root)) return  // 注：条件满足时提前返回，跳过后续操作
  const byIndex = new Map(chapter.paragraphs.map(paragraph => [paragraph.paragraph_index, paragraph]))  // 注：初始化「byIndex」
  const references: ParagraphReference[] = []  // 注：初始化「引用列表」
  for (const source of root.querySelectorAll<HTMLElement>('.source[data-pi]')) {  // 注：依次处理集合中的条目
    if (!range.intersectsNode(source)) continue  // 注：筛掉不满足要求的当前条目
    const paragraph = byIndex.get(Number(source.dataset.pi))  // 注：初始化「段落」
    if (!paragraph) continue  // 注：筛掉不满足要求的当前条目
    const local = document.createRange()  // 注：初始化「本地」
    local.selectNodeContents(source)  // 注：调用 local.selectNodeContents 处理当前步骤
    if (source.contains(range.startContainer)) local.setStart(range.startContainer, range.startOffset)  // 注：依据此条件决定是否执行相关操作
    if (source.contains(range.endContainer)) local.setEnd(range.endContainer, range.endOffset)  // 注：依据此条件决定是否执行相关操作
    const quote = local.toString()  // 注：初始化「原文摘引」
    if (!quote.trim() || !paragraph.text.includes(quote)) continue  // 注：筛掉不满足要求的当前条目
    references.push({  // 注：调用 references.push 处理当前步骤
      kind: 'selection', chapterIndex: chapter.chapter_idx, paragraphIndex: paragraph.paragraph_index,  // 注：提供字段「kind」
      fingerprint: paragraph.fingerprint, quote, label: quote.slice(0, 60),  // 注：提供字段「段落指纹」
    })  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用
  if (!references.length) return  // 注：条件满足时提前返回，跳过后续操作
  const bounds = range.getBoundingClientRect()  // 注：初始化「坐标边界」
  return {  // 注：返回对外结果对象
    references,  // 注：将「引用列表」传入当前表达式
    top: Math.max(8, Math.min(innerHeight - 50, Math.max(70, bounds.bottom + 8))),  // 注：提供字段「top」
    left: Math.max(8, Math.min(innerWidth - 300, bounds.left)),  // 注：提供字段「left」
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用
