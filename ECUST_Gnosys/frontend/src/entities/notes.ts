// 职责：定义笔记层级、定位和任务目标，提供跨功能共用的笔记模型。
import type { SourceReference } from './source'  // 注：类型检查时引入 ./source

export type NotesLayer = 'L1' | 'L2' | 'L3' | 'L4' | 'chat'  // 注：定义 NotesLayer 的类型约束
export type GenerateLayer = Exclude<NotesLayer, 'chat'>  // 注：定义 GenerateLayer 的类型约束

export interface NoteTarget {  // 注：定义 NoteTarget 的类型约束
  readonly chapter_idx?: number  // 注：声明可缺省字段「chapter_idx」
  readonly paragraph_index?: number  // 注：声明可缺省字段「段落索引」
  readonly fingerprint?: string  // 注：声明可缺省字段「段落指纹」
  readonly term?: string  // 注：声明可缺省字段「术语」
  readonly message_id?: string  // 注：声明可缺省字段「消息标识」
}  // 注：结束当前语法块、列表或调用

export interface NoteLocator {  // 注：定义 NoteLocator 的类型约束
  readonly layer: NotesLayer  // 注：提供字段「笔记层级」
  readonly target: NoteTarget  // 注：提供字段「目标」
}  // 注：结束当前语法块、列表或调用

export function paragraphTarget(reference: SourceReference): NoteTarget {  // 注：声明负责段落目标的函数
  return {  // 注：返回对外结果对象
    chapter_idx: reference.chapterIndex,  // 注：提供字段「chapter_idx」
    paragraph_index: reference.paragraphIndex,  // 注：提供字段「段落索引」
    fingerprint: reference.fingerprint,  // 注：提供字段「段落指纹」
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

export function sameNote(a: NoteLocator, b: NoteLocator): boolean {  // 注：声明负责sameNote的函数
  return a.layer === b.layer && a.target.chapter_idx === b.target.chapter_idx &&  // 注：返回当前计算的结果
    a.target.paragraph_index === b.target.paragraph_index && a.target.term === b.target.term &&  // 注：将「a」传入当前表达式
    a.target.message_id === b.target.message_id  // 注：将「a」传入当前表达式
}  // 注：结束当前语法块、列表或调用
