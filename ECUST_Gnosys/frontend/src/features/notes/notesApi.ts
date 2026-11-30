// 职责：读取和保存笔记并提交对话摘录，转换接口字段。
import type { NoteLocator, NoteTarget, NotesLayer } from '../../entities/notes'  // 注：类型检查时引入 ../../entities/notes
import { isRecord, jsonRequest, requestJson } from '../../shared/api/http'  // 注：引入此文件依赖的模块 ../../shared/api/http

export interface NoteSnapshot extends NoteLocator {  // 注：定义 NoteSnapshot 的类型约束
  readonly key: string  // 注：提供字段「键」
  readonly content: string  // 注：提供字段「正文」
  readonly revision: number  // 注：提供字段「修订版本」
  readonly legacyVersion: string  // 注：提供字段「legacyVersion」
}  // 注：结束当前语法块、列表或调用

function snapshot(raw: unknown): NoteSnapshot {  // 注：声明负责快照的函数
  if (!isRecord(raw) || typeof raw.key !== 'string' || typeof raw.content !== 'string' ||  // 注：检查接口数据是否是可安全访问字段的对象
      typeof raw.revision !== 'number' || !isRecord(raw.target) ||  // 注：将「typeof」传入当前表达式
      typeof raw.layer !== 'string' || !['L1', 'L2', 'L3', 'L4', 'chat'].includes(raw.layer)) {  // 注：将「typeof」传入当前表达式
    throw new Error('Server 返回了无效的笔记数据')  // 注：以明确的异常终止当前操作
  }  // 注：结束当前语法块、列表或调用
  const target: NoteTarget = {  // 注：初始化「目标」
    chapter_idx: typeof raw.target.chapter_idx === 'number' ? raw.target.chapter_idx : undefined,  // 注：提供字段「chapter_idx」
    paragraph_index: typeof raw.target.paragraph_index === 'number' ? raw.target.paragraph_index : undefined,  // 注：提供字段「段落索引」
    fingerprint: typeof raw.target.fingerprint === 'string' ? raw.target.fingerprint : undefined,  // 注：提供字段「段落指纹」
    term: typeof raw.target.term === 'string' ? raw.target.term : undefined,  // 注：提供字段「术语」
    message_id: typeof raw.target.message_id === 'string' ? raw.target.message_id : undefined,  // 注：提供字段「消息标识」
  }  // 注：结束当前语法块、列表或调用
  return {  // 注：返回对外结果对象
    key: raw.key, target, layer: raw.layer as NotesLayer, content: raw.content, revision: raw.revision,  // 注：提供字段「键」
    legacyVersion: typeof raw.legacy_version === 'string' ? raw.legacy_version : '',  // 注：提供字段「legacyVersion」
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

export function notesApi(bookId: string) {  // 注：创建以书籍 ID 为作用域的笔记接口
  const id = encodeURIComponent(bookId)  // 注：编码动态 URL 片段，防止标识中的保留字符改变路径语义
  const base = `/api/v1/workspace/${id}`  // 注：拼接此功能的同源 API 路径前缀
  return {  // 注：返回对外结果对象
    async read(locator: NoteLocator, signal: AbortSignal): Promise<NoteSnapshot> {  // 注：将「async」传入当前表达式
      return snapshot(await requestJson(base + '/note/read', jsonRequest('POST', locator, signal)))  // 注：调用同源接口并读取 JSON 响应
    },  // 注：结束当前语法块、列表或调用
    async save(note: NoteSnapshot, content: string): Promise<NoteSnapshot> {  // 注：将「async」传入当前表达式
      return snapshot(await requestJson(base + '/note', jsonRequest('PUT', {  // 注：调用同源接口并读取 JSON 响应
        layer: note.layer, target: note.target, content,  // 注：提供字段「笔记层级」
        baseline: { revision: note.revision, content: note.content, legacy_version: note.legacyVersion },  // 注：提供字段「baseline」
      })))  // 注：结束当前语法块、列表或调用
    },  // 注：结束当前语法块、列表或调用
    async list(signal: AbortSignal) {  // 注：实现列表操作的处理过程
      const [saved, original] = await Promise.all([  // 注：按顺序接收并解包返回结果
        requestJson(base + '/notes?summary=1', { signal }),  // 注：调用同源接口并读取 JSON 响应
        requestJson('/api/v1/layer/concept_list/' + id, { signal }),  // 注：调用同源接口并读取 JSON 响应
      ])  // 注：结束当前语法块、列表或调用
      if (!isRecord(saved) || !Array.isArray(saved.items)) throw new Error('Server 返回了无效的笔记列表')  // 注：条件满足时抛出异常，由上层显示或处理
      const concepts = isRecord(original) && Array.isArray(original.items)  // 注：初始化「concepts」
        ? original.items.flatMap((item: unknown) => isRecord(item) && typeof item.term === 'string' && typeof item.content === 'string'  // 注：继续计算当前条件表达式的一个分支
          ? [{ term: item.term, content: item.content }]  // 注：继续计算当前条件表达式的一个分支
          : [])  // 注：继续计算当前条件表达式的一个分支
        : []  // 注：继续计算当前条件表达式的一个分支
      return { notes: saved.items.map(snapshot), concepts }  // 注：返回当前计算的结果
    },  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用
