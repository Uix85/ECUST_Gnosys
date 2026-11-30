// 职责：调用书单、导入和删除接口并整理书目数据。
import { isRecord, request, requestJson } from '../../shared/api/http'  // 注：引入此文件依赖的模块 ../../shared/api/http

export interface BookSummary {  // 注：定义 BookSummary 的类型约束
  id: string  // 注：提供字段「标识」
  title: string  // 注：提供字段「标题」
  author: string  // 注：提供字段「author」
}  // 注：结束当前语法块、列表或调用

export async function listBooks(signal: AbortSignal): Promise<BookSummary[]> {  // 注：声明负责listBooks的异步函数
  const value = await requestJson('/api/v1/books', { signal })  // 注：调用同源接口并读取 JSON 响应
  if (!isRecord(value) || !Array.isArray(value.items)) throw new Error('Server 返回了无效的书库数据')  // 注：条件满足时抛出异常，由上层显示或处理
  return value.items.map((item: unknown) => {  // 注：返回当前计算的结果
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.title !== 'string' || typeof item.author !== 'string') {  // 注：依据此条件决定是否执行相关操作
      throw new Error('Server 返回了无效的书目信息')  // 注：以明确的异常终止当前操作
    }  // 注：结束当前语法块、列表或调用
    return { id: item.id, title: item.title, author: item.author }  // 注：返回当前计算的结果
  })  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

export async function importBook(file: File): Promise<void> {  // 注：声明负责importBook的异步函数
  const body = new FormData()  // 注：初始化「请求体」
  body.append('file', file)  // 注：调用 body.append 处理当前步骤
  await request('/api/v1/books/import', { method: 'POST', body })  // 注：等待 request 处理当前步骤
}  // 注：结束当前语法块、列表或调用

export async function deleteBook(id: string): Promise<void> {  // 注：声明负责删除书籍的异步函数
  await request(`/api/v1/books/${encodeURIComponent(id)}`, { method: 'DELETE' })  // 注：编码动态 URL 片段，防止标识中的保留字符改变路径语义
}  // 注：结束当前语法块、列表或调用
