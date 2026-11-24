import { isRecord, request, requestJson } from '../../shared/api/http'

export interface BookSummary {
  id: string
  title: string
  author: string
}

export async function listBooks(signal: AbortSignal): Promise<BookSummary[]> {
  const value = await requestJson('/api/v1/books', { signal })
  if (!isRecord(value) || !Array.isArray(value.items)) throw new Error('Server 返回了无效的书库数据')
  return value.items.map((item: unknown) => {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.title !== 'string' || typeof item.author !== 'string') {
      throw new Error('Server 返回了无效的书目信息')
    }
    return { id: item.id, title: item.title, author: item.author }
  })
}

export async function importBook(file: File): Promise<void> {
  const body = new FormData()
  body.append('file', file)
  await request('/api/v1/books/import', { method: 'POST', body })
}

export async function deleteBook(id: string): Promise<void> {
  await request(`/api/v1/books/${encodeURIComponent(id)}`, { method: 'DELETE' })
}
