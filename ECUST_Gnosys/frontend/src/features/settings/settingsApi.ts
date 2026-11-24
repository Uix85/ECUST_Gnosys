import { isRecord, jsonRequest, request, requestJson } from '../../shared/api/http'

interface Field {
  key: string
  label: string
  kind: string
  value: string
  hint: string
  help: string
  source: string
}

export interface SettingsSnapshot {
  items: Field[]
  settings_db: string
  ready: boolean
  model: string
  base_url: string
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

export async function getSettings(signal: AbortSignal): Promise<SettingsSnapshot> {
  const raw = await requestJson('/api/v1/settings', { signal })
  if (!isRecord(raw) || !Array.isArray(raw.items) || typeof raw.ready !== 'boolean') {
    throw new Error('Server 返回了无效的设置数据')
  }
  const items = raw.items.map((field: unknown) => {
    if (!isRecord(field) || typeof field.key !== 'string' || typeof field.label !== 'string' || typeof field.kind !== 'string') {
      throw new Error('Server 返回了无效的设置项')
    }
    return {
      key: field.key, label: field.label, kind: field.kind,
      value: field.kind === 'secret' ? '' : text(field.value),
      help: text(field.help), hint: text(field.hint), source: text(field.source),
    }
  })
  return {
    items, ready: raw.ready, settings_db: text(raw.settings_db),
    model: text(raw.model), base_url: text(raw.base_url),
  }
}

export async function saveSettings(values: Record<string, string>): Promise<void> {
  await request('/api/v1/settings', jsonRequest('PUT', { values }))
}
