// 职责：调用目录、章节、搜索、书签、引用校验与进度接口。
import { referencePayload, sourcePayload, type OutlineReference, type Position, type ReadingReference, type SourceReference } from '../../entities/source'  // 注：引入此文件依赖的模块 ../../entities/source
import { isRecord, jsonRequest, request, requestJson } from '../../shared/api/http'  // 注：引入此文件依赖的模块 ../../shared/api/http

export interface Paragraph {  // 注：定义 Paragraph 的类型约束
  readonly paragraph_index: number  // 注：提供字段「段落索引」
  readonly fingerprint: string  // 注：提供字段「段落指纹」
  readonly text: string  // 注：提供字段「文本」
  readonly html: string  // 注：提供字段「HTML」
  readonly tag: string  // 注：提供字段「tag」
  readonly note?: Readonly<{ short: string }>  // 注：声明可缺省字段「笔记」
}  // 注：结束当前语法块、列表或调用

export interface Chapter {  // 注：定义 Chapter 的类型约束
  readonly chapter_idx: number  // 注：提供字段「chapter_idx」
  readonly title: string  // 注：提供字段「标题」
  readonly total: number  // 注：提供字段「total」
  readonly paragraphs: readonly Paragraph[]  // 注：提供字段「paragraphs」
  readonly images: readonly string[]  // 注：提供字段「images」
}  // 注：结束当前语法块、列表或调用

export interface OutlineNode {  // 注：定义 OutlineNode 的类型约束
  readonly id: string  // 注：提供字段「标识」
  readonly parent_id: string | null  // 注：提供字段「parent_id」
  readonly title: string  // 注：提供字段「标题」
  readonly chapter_idx: number  // 注：提供字段「chapter_idx」
  readonly paragraph_index: number  // 注：提供字段「段落索引」
  readonly depth: number  // 注：提供字段「目录深度」
  readonly end: number  // 注：提供字段「结束」
  readonly path: readonly string[]  // 注：提供字段「路径」
  readonly fingerprint: string  // 注：提供字段「段落指纹」
}  // 注：结束当前语法块、列表或调用

export interface SearchHit extends Position {  // 注：定义 SearchHit 的类型约束
  readonly excerpt: string  // 注：提供字段「摘录」
  readonly matchStart: number | null  // 注：提供字段「匹配开始」
  readonly matchLength: number  // 注：提供字段「匹配数量」
}  // 注：结束当前语法块、列表或调用

export interface Bookmark {  // 注：定义 Bookmark 的类型约束
  readonly id: string  // 注：提供字段「标识」
  readonly label: string  // 注：提供字段「标签」
  readonly reference: SourceReference  // 注：提供字段「引用」
  readonly valid: boolean  // 注：提供字段「有效性」
}  // 注：结束当前语法块、列表或调用

function index(value: unknown): value is number {  // 注：声明负责索引的函数
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

function paragraph(raw: unknown): Paragraph {  // 注：声明负责段落的函数
  if (!isRecord(raw) ||  // 注：检查接口数据是否是可安全访问字段的对象
      !index(raw.paragraph_index) || typeof raw.fingerprint !== 'string' ||  // 注：续写多行表达式或类型定义
      typeof raw.text !== 'string' || typeof raw.html !== 'string' || typeof raw.tag !== 'string') {  // 注：将「typeof」传入当前表达式
    throw new Error('Server 返回了无效的段落数据')  // 注：以明确的异常终止当前操作
  }  // 注：结束当前语法块、列表或调用
  return {  // 注：返回对外结果对象
    paragraph_index: raw.paragraph_index,  // 注：提供字段「段落索引」
    fingerprint: raw.fingerprint,  // 注：提供字段「段落指纹」
    text: raw.text,  // 注：提供字段「文本」
    html: raw.html,  // 注：提供字段「HTML」
    tag: raw.tag,  // 注：提供字段「tag」
    note: isRecord(raw.note) && typeof raw.note.short === 'string' ? { short: raw.note.short } : undefined,  // 注：提供字段「笔记」
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

function outlineNode(raw: unknown): OutlineNode {  // 注：声明负责outlineNode的函数
  if (!isRecord(raw) ||  // 注：检查接口数据是否是可安全访问字段的对象
      typeof raw.id !== 'string' || typeof raw.title !== 'string' ||  // 注：将「typeof」传入当前表达式
      !index(raw.chapter_idx) || !index(raw.paragraph_index) || !index(raw.depth) || !index(raw.end) ||  // 注：续写多行表达式或类型定义
      !Array.isArray(raw.path) || !raw.path.every((item: unknown) => typeof item === 'string') || typeof raw.fingerprint !== 'string') {  // 注：续写多行表达式或类型定义
    throw new Error('Server 返回了无效的目录数据')  // 注：以明确的异常终止当前操作
  }  // 注：结束当前语法块、列表或调用
  return {  // 注：返回对外结果对象
    id: raw.id,  // 注：提供字段「标识」
    parent_id: typeof raw.parent_id === 'string' ? raw.parent_id : null,  // 注：提供字段「parent_id」
    title: raw.title,  // 注：提供字段「标题」
    chapter_idx: raw.chapter_idx,  // 注：提供字段「chapter_idx」
    paragraph_index: raw.paragraph_index,  // 注：提供字段「段落索引」
    depth: raw.depth,  // 注：提供字段「目录深度」
    end: raw.end,  // 注：提供字段「结束」
    path: raw.path,  // 注：提供字段「路径」
    fingerprint: raw.fingerprint,  // 注：提供字段「段落指纹」
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

function position(raw: unknown): Position {  // 注：声明负责阅读位置的函数
  if (!isRecord(raw) || !index(raw.chapter_idx) || !index(raw.paragraph_index)) {  // 注：检查接口数据是否是可安全访问字段的对象
    throw new Error('Server 返回了无效的章段位置')  // 注：以明确的异常终止当前操作
  }  // 注：结束当前语法块、列表或调用
  return { chapterIndex: raw.chapter_idx, paragraphIndex: raw.paragraph_index }  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

function reference(raw: unknown): SourceReference {  // 注：声明负责引用的函数
  if (!isRecord(raw) || typeof raw.fingerprint !== 'string' || typeof raw.quote !== 'string') {  // 注：检查接口数据是否是可安全访问字段的对象
    throw new Error('Server 返回了无效的原文引用')  // 注：以明确的异常终止当前操作
  }  // 注：结束当前语法块、列表或调用
  return { ...position(raw), fingerprint: raw.fingerprint, quote: raw.quote }  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

function items(raw: unknown): unknown[] {  // 注：声明负责条目列表的函数
  if (!isRecord(raw) || !Array.isArray(raw.items)) throw new Error('Server 返回了无效的列表')  // 注：检查接口数据是否是可安全访问字段的对象
  return raw.items  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

export function readingApi(bookId: string) {  // 注：创建以书籍 ID 为作用域的阅读接口
  const base = `/api/v1/workspace/${encodeURIComponent(bookId)}`  // 注：拼接此功能的同源 API 路径前缀

  return {  // 注：返回对外结果对象
    async book(signal: AbortSignal): Promise<{ title: string; anchorMap: Readonly<Record<string, number>> }> {  // 注：将「async」传入当前表达式
      const raw = await requestJson(`/api/v1/books/${encodeURIComponent(bookId)}`, { signal })  // 注：调用同源接口并读取 JSON 响应
      if (!isRecord(raw) || typeof raw.title !== 'string') throw new Error('Server 返回了无效的书籍信息')  // 注：检查接口数据是否是可安全访问字段的对象
      const anchorMap = isRecord(raw.anchor_map)  // 注：初始化「anchorMap」
        ? Object.fromEntries(Object.entries(raw.anchor_map).filter((entry): entry is [string, number] => index(entry[1])))  // 注：继续计算当前条件表达式的一个分支
        : {}  // 注：继续计算当前条件表达式的一个分支
      return { title: raw.title, anchorMap }  // 注：返回当前计算的结果
    },  // 注：结束当前语法块、列表或调用
    async chapter(chapterIndex: number, signal: AbortSignal): Promise<Chapter> {  // 注：将「async」传入当前表达式
      const raw = await requestJson(`${base}/chapter/${chapterIndex}`, { signal })  // 注：调用同源接口并读取 JSON 响应
      if (!isRecord(raw) || raw.chapter_idx !== chapterIndex ||  // 注：检查接口数据是否是可安全访问字段的对象
          !index(raw.chapter_idx) || !index(raw.total) || typeof raw.title !== 'string' ||  // 注：续写多行表达式或类型定义
          !Array.isArray(raw.paragraphs) || !Array.isArray(raw.images) ||  // 注：续写多行表达式或类型定义
          !raw.images.every((item: unknown) => typeof item === 'string')) {  // 注：续写多行表达式或类型定义
        throw new Error('Server 返回了无效的章节数据')  // 注：以明确的异常终止当前操作
      }  // 注：结束当前语法块、列表或调用
      return {  // 注：返回对外结果对象
        chapter_idx: raw.chapter_idx,  // 注：提供字段「chapter_idx」
        total: raw.total,  // 注：提供字段「total」
        title: raw.title,  // 注：提供字段「标题」
        paragraphs: raw.paragraphs.map(paragraph),  // 注：提供字段「paragraphs」
        images: raw.images,  // 注：提供字段「images」
      }  // 注：结束当前语法块、列表或调用
    },  // 注：结束当前语法块、列表或调用
    async outline(signal: AbortSignal): Promise<OutlineNode[]> {  // 注：将「async」传入当前表达式
      const raw = await requestJson(`${base}/outline`, { signal })  // 注：调用同源接口并读取 JSON 响应
      return items(raw).map(outlineNode)  // 注：返回当前计算的结果
    },  // 注：结束当前语法块、列表或调用
    async search(query: string, signal: AbortSignal): Promise<{ hits: SearchHit[]; truncated: boolean }> {  // 注：将「async」传入当前表达式
      const raw = await requestJson(`${base}/search?${new URLSearchParams({ q: query })}`, { signal })  // 注：调用同源接口并读取 JSON 响应
      const hits = items(raw).map(item => {  // 注：初始化「hits」
        if (!isRecord(item) || typeof item.excerpt !== 'string') throw new Error('Server 返回了无效的搜索结果')  // 注：条件满足时抛出异常，由上层显示或处理
        return {  // 注：返回对外结果对象
          ...position(item),  // 注：调用 ...position 处理当前步骤
          excerpt: item.excerpt,  // 注：提供字段「摘录」
          matchStart: index(item.match_start) ? item.match_start : null,  // 注：提供字段「匹配开始」
          matchLength: index(item.match_length) ? item.match_length : 0,  // 注：提供字段「匹配数量」
        }  // 注：结束当前语法块、列表或调用
      })  // 注：结束当前语法块、列表或调用
      return { hits, truncated: isRecord(raw) && raw.truncated === true }  // 注：检查接口数据是否是可安全访问字段的对象
    },  // 注：结束当前语法块、列表或调用
    async bookmarks(signal: AbortSignal): Promise<Bookmark[]> {  // 注：将「async」传入当前表达式
      const raw = await requestJson(`${base}/bookmarks`, { signal })  // 注：调用同源接口并读取 JSON 响应
      return items(raw).map(item => {  // 注：返回当前计算的结果
        if (!isRecord(item) || typeof item.id !== 'string' || typeof item.label !== 'string') {  // 注：依据此条件决定是否执行相关操作
          throw new Error('Server 返回了无效的书签')  // 注：以明确的异常终止当前操作
        }  // 注：结束当前语法块、列表或调用
        return {  // 注：返回对外结果对象
          id: item.id, label: item.label, valid: item.valid === true, reference: reference(item.reference),  // 注：提供字段「标识」
        }  // 注：结束当前语法块、列表或调用
      })  // 注：结束当前语法块、列表或调用
    },  // 注：结束当前语法块、列表或调用
    async checkReference(ref: SourceReference | ReadingReference): Promise<Position> {  // 注：将「async」传入当前表达式
      const payload = 'kind' in ref ? referencePayload(ref) : sourcePayload(ref)  // 注：初始化「载荷」
      const raw = await requestJson(`${base}/reference/check`, jsonRequest('POST', { references: [payload] }))  // 注：调用同源接口并读取 JSON 响应
      return position(items(raw)[0])  // 注：返回当前计算的结果
    },  // 注：结束当前语法块、列表或调用
    async addBookmark(ref: SourceReference): Promise<void> {  // 注：将「async」传入当前表达式
      await request(`${base}/bookmarks`, jsonRequest('POST', {  // 注：等待 request 处理当前步骤
        reference: sourcePayload(ref), label: ref.quote.slice(0, 50),  // 注：提供字段「引用」
      }))  // 注：结束当前语法块、列表或调用
    },  // 注：结束当前语法块、列表或调用
    async deleteBookmark(id: string): Promise<void> {  // 注：将「async」传入当前表达式
      await request(`${base}/bookmarks/${encodeURIComponent(id)}`, { method: 'DELETE' })  // 注：编码动态 URL 片段，防止标识中的保留字符改变路径语义
    },  // 注：结束当前语法块、列表或调用
    async saveProgress(ref: SourceReference): Promise<void> {  // 注：将「async」传入当前表达式
      // The Server resolves the text from this fingerprint and position.
      const { quote, ...location } = sourcePayload(ref)  // 注：从现有数据或控制器取出本处需要的字段
      await request(`${base}/state`, { ...jsonRequest('PUT', location), keepalive: true })  // 注：等待 request 处理当前步骤
    },  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

export function outlineReference(node: OutlineNode): OutlineReference {  // 注：声明负责目录引用的函数
  return {  // 注：返回对外结果对象
    kind: 'node', nodeId: node.id, chapterIndex: node.chapter_idx, paragraphIndex: node.paragraph_index,  // 注：提供字段「kind」
    fingerprint: node.fingerprint, label: node.path.join(' - '),  // 注：提供字段「段落指纹」
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用
