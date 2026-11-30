// 职责：构造 Agent 运行接口并解码任务、待核稿与发布目标。
import type { GenerateLayer, NoteLocator, NoteTarget } from '../../entities/notes'  // 注：类型检查时引入 ../../entities/notes
import type { Position } from '../../entities/source'  // 注：类型检查时引入 ../../entities/source
import { isRecord, jsonRequest, request, requestJson } from '../../shared/api/http'  // 注：引入此文件依赖的模块 ../../shared/api/http

export interface RunRequest {  // 注：定义 RunRequest 的类型约束
  layer: GenerateLayer  // 注：提供字段「笔记层级」
  spec_type: string  // 注：提供字段「spec_type」
  chapter_idx?: number  // 注：声明可缺省字段「chapter_idx」
  paragraph_ref?: NoteTarget  // 注：声明可缺省字段「paragraph_ref」
  target?: NoteTarget  // 注：声明可缺省字段「目标」
  mode?: 'fill_missing' | 'overwrite'  // 注：声明可缺省字段「mode」
}  // 注：结束当前语法块、列表或调用

export interface Run {  // 注：定义 Run 的类型约束
  id: string  // 注：提供字段「标识」
  status: string  // 注：提供字段「状态」
  error: string  // 注：提供字段「错误」
  layer: GenerateLayer  // 注：提供字段「笔记层级」
  target?: NoteTarget  // 注：声明可缺省字段「目标」
  coverage?: number  // 注：声明可缺省字段「coverage」
  counts: Readonly<Record<string, unknown>>  // 注：提供字段「counts」
  candidate: string  // 注：提供字段「candidate」
  published: NoteLocator[]  // 注：提供字段「发布结果」
}  // 注：结束当前语法块、列表或调用

export interface PendingRecord {  // 注：定义 PendingRecord 的类型约束
  id: string  // 注：提供字段「标识」
  runId: string  // 注：提供字段「任务标识」
  layer: GenerateLayer  // 注：提供字段「笔记层级」
  state: string  // 注：提供字段「状态」
  content: string  // 注：提供字段「正文」
  locator: NoteLocator  // 注：提供字段「定位」
  paragraph?: Position  // 注：声明可缺省字段「段落」
}  // 注：结束当前语法块、列表或调用

const text = (value: unknown): string => typeof value === 'string' ? value : ''  // 注：初始化「文本」
const number = (value: unknown): number | undefined => typeof value === 'number' && Number.isSafeInteger(value) ? value : undefined  // 注：初始化「number」
const layer = (value: unknown): GenerateLayer =>  // 注：初始化「笔记层级」
  value === 'L1' || value === 'L2' || value === 'L4' ? value : 'L3'  // 注：将「值」传入当前表达式

function target(raw: unknown): NoteTarget | undefined {  // 注：声明负责目标的函数
  if (!isRecord(raw)) return  // 注：检查接口数据是否是可安全访问字段的对象
  return {  // 注：返回对外结果对象
    chapter_idx: number(raw.chapter_idx), paragraph_index: number(raw.paragraph_index),  // 注：提供字段「chapter_idx」
    fingerprint: typeof raw.fingerprint === 'string' ? raw.fingerprint : undefined,  // 注：提供字段「段落指纹」
    term: typeof raw.term === 'string' ? raw.term : undefined,  // 注：提供字段「术语」
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

function run(raw: unknown): Run {  // 注：声明负责任务的函数
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.status !== 'string') {  // 注：检查接口数据是否是可安全访问字段的对象
    throw new Error('Server 返回了无效的任务记录')  // 注：以明确的异常终止当前操作
  }  // 注：结束当前语法块、列表或调用
  const noteLayer = layer(raw.layer)  // 注：初始化「笔记笔记层级」
  const where = target(raw.target)  // 注：初始化「where」
  const published: NoteLocator[] = noteLayer === 'L3'  // 注：初始化「发布结果」
    ? (Array.isArray(raw.tasks) ? raw.tasks.flatMap((item: unknown) => {  // 注：继续计算当前条件表达式的一个分支
      const position = target(item)  // 注：初始化「阅读位置」
      return isRecord(item) && item.status === 'published' && position ? [{ layer: 'L3' as const, target: position }] : []  // 注：返回当前计算的结果
    }) : [])  // 注：续写多行表达式或类型定义
    : raw.status === 'completed' && where ? [{ layer: noteLayer, target: where }] : []  // 注：继续计算当前条件表达式的一个分支
  return {  // 注：返回对外结果对象
    id: raw.id, status: raw.status, error: text(raw.error), layer: noteLayer, target: where,  // 注：提供字段「标识」
    coverage: Array.isArray(raw.coverage) ? raw.coverage.length : undefined,  // 注：提供字段「coverage」
    counts: isRecord(raw.counts) ? raw.counts : {},  // 注：提供字段「counts」
    candidate: isRecord(raw.candidate) ? text(raw.candidate.content) : '',  // 注：提供字段「candidate」
    published,  // 注：将「发布结果」传入当前表达式
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

function pending(raw: unknown): PendingRecord[] {  // 注：声明负责待处理项的函数
  if (!isRecord(raw)) throw new Error('Server 返回了无效的待核稿列表')  // 注：检查接口数据是否是可安全访问字段的对象
  const drafts = Array.isArray(raw.drafts) ? raw.drafts.flatMap((item: unknown) => {  // 注：初始化「drafts」
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.run_id !== 'string') return []  // 注：条件满足时提前返回，跳过后续操作
    const noteLayer = layer(item.layer)  // 注：初始化「笔记笔记层级」
    return [{  // 注：返回当前计算的结果
      id: item.id, runId: item.run_id, layer: noteLayer, state: text(item.state),  // 注：提供字段「标识」
      content: isRecord(item.result) ? text(item.result.content) : '',  // 注：提供字段「正文」
      locator: { layer: noteLayer, target: target(item.target) ?? {} },  // 注：提供字段「定位」
    }]  // 注：结束当前语法块、列表或调用
  }) : []  // 注：续写多行表达式或类型定义
  const paragraphs = Array.isArray(raw.items) ? raw.items.flatMap((item: unknown) => {  // 注：初始化「paragraphs」
    if (!isRecord(item) || typeof item.task_id !== 'string' || typeof item.run_id !== 'string') return []  // 注：条件满足时提前返回，跳过后续操作
    const where = target(item)  // 注：初始化「where」
    if (where?.chapter_idx === undefined || where.paragraph_index === undefined) return []  // 注：条件满足时提前返回，跳过后续操作
    return [{  // 注：返回当前计算的结果
      id: item.task_id, runId: item.run_id, layer: 'L3' as const, state: text(item.state),  // 注：提供字段「标识」
      content: text(item.detail) || text(item.short), locator: { layer: 'L3' as const, target: where },  // 注：提供字段「正文」
      paragraph: { chapterIndex: where.chapter_idx, paragraphIndex: where.paragraph_index },  // 注：提供字段「段落」
    }]  // 注：结束当前语法块、列表或调用
  }) : []  // 注：续写多行表达式或类型定义
  return [...drafts, ...paragraphs]  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

export function runsApi(bookId: string) {  // 注：创建以书籍 ID 为作用域的 Agent 任务接口
  const base = `/api/v1/agent/${encodeURIComponent(bookId)}/runs`  // 注：拼接此功能的同源 API 路径前缀
  const path = (id: string) => base + '/' + encodeURIComponent(id)  // 注：编码动态 URL 片段，防止标识中的保留字符改变路径语义
  async function requested(endpoint: string, body: object) {  // 注：声明负责requested的异步函数
    const raw = await requestJson(endpoint, jsonRequest('POST', body))  // 注：调用同源接口并读取 JSON 响应
    if (!isRecord(raw)) throw new Error('Server 返回了无效的任务响应')  // 注：检查接口数据是否是可安全访问字段的对象
    return { id: typeof raw.id === 'string' ? raw.id : undefined, normalizedTarget: target(raw.target) }  // 注：返回当前计算的结果
  }  // 注：结束当前语法块、列表或调用
  return {  // 注：返回对外结果对象
    start: (input: RunRequest) => requested(base, input),  // 注：提供字段「开始」
    retry: (id: string) => requested(path(id) + '/retry', {}),  // 注：提供字段「重试」
    cancel: (id: string) => request(path(id) + '/cancel', jsonRequest('POST', {})),  // 注：提供字段「取消操作」
    adopt: (record: PendingRecord) => request(path(record.runId) + '/adopt', jsonRequest('POST',  // 注：提供字段「adopt」
      record.layer === 'L3' ? { task_id: record.id } : { draft_id: record.id })),  // 注：将「记录」传入当前表达式
    eventPath: (id: string) => path(id) + '/events',  // 注：提供字段「事件路径」
    async get(id: string, signal: AbortSignal): Promise<Run> {  // 注：将「async」传入当前表达式
      return run(await requestJson(path(id), { signal }))  // 注：调用同源接口并读取 JSON 响应
    },  // 注：结束当前语法块、列表或调用
    async list(signal: AbortSignal) {  // 注：实现列表操作的处理过程
      const [raw, rawPending] = await Promise.all([requestJson(base, { signal }), requestJson(base + '/pending', { signal })])  // 注：调用同源接口并读取 JSON 响应
      if (!isRecord(raw) || !Array.isArray(raw.items)) throw new Error('Server 返回了无效的任务列表')  // 注：检查接口数据是否是可安全访问字段的对象
      return { runs: raw.items.map(run), pending: pending(rawPending) }  // 注：返回当前计算的结果
    },  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用
