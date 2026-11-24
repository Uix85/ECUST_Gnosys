export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message)
    this.name = 'HttpError'
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function request(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(path, init)
  if (response.ok) return response

  const raw: unknown = await response.json().catch(() => undefined)
  const error = isRecord(raw) && isRecord(raw.error) ? raw.error : undefined
  throw new HttpError(
    response.status,
    typeof error?.code === 'string' ? error.code : `http_${response.status}`,
    typeof error?.message === 'string' ? error.message : `请求失败（HTTP ${response.status}）`,
    error?.details,
  )
}

export async function requestJson(path: string, init?: RequestInit): Promise<unknown> {
  const response = await request(path, init)
  return response.json()
}

export function jsonRequest(method: string, body: unknown, signal?: AbortSignal): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  }
}
