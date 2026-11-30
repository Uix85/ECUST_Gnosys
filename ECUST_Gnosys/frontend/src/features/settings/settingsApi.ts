// 职责：封装 Agent 配置读取与更新，转换设置响应。
import { isRecord, jsonRequest, request, requestJson } from '../../shared/api/http'  // 注：引入此文件依赖的模块 ../../shared/api/http

interface Field {  // 注：定义 Field 的类型约束
  key: string  // 注：提供字段「键」
  label: string  // 注：提供字段「标签」
  kind: string  // 注：提供字段「kind」
  value: string  // 注：提供字段「值」
  hint: string  // 注：提供字段「hint」
  help: string  // 注：提供字段「help」
  source: string  // 注：提供字段「原文来源」
}  // 注：结束当前语法块、列表或调用

export interface SettingsSnapshot {  // 注：定义 SettingsSnapshot 的类型约束
  items: Field[]  // 注：提供字段「条目列表」
  settings_db: string  // 注：提供字段「settings_db」
  ready: boolean  // 注：提供字段「ready」
  model: string  // 注：提供字段「模型」
  base_url: string  // 注：提供字段「地址前缀地址」
}  // 注：结束当前语法块、列表或调用

function text(value: unknown): string {  // 注：声明负责文本的函数
  return typeof value === 'string' ? value : ''  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

export async function getSettings(signal: AbortSignal): Promise<SettingsSnapshot> {  // 注：声明负责读取设置的异步函数
  const raw = await requestJson('/api/v1/settings', { signal })  // 注：调用同源接口并读取 JSON 响应
  if (!isRecord(raw) || !Array.isArray(raw.items) || typeof raw.ready !== 'boolean') {  // 注：检查接口数据是否是可安全访问字段的对象
    throw new Error('Server 返回了无效的设置数据')  // 注：以明确的异常终止当前操作
  }  // 注：结束当前语法块、列表或调用
  const items = raw.items.map((field: unknown) => {  // 注：初始化「条目列表」
    if (!isRecord(field) || typeof field.key !== 'string' || typeof field.label !== 'string' || typeof field.kind !== 'string') {  // 注：依据此条件决定是否执行相关操作
      throw new Error('Server 返回了无效的设置项')  // 注：以明确的异常终止当前操作
    }  // 注：结束当前语法块、列表或调用
    return {  // 注：返回对外结果对象
      key: field.key, label: field.label, kind: field.kind,  // 注：提供字段「键」
      value: field.kind === 'secret' ? '' : text(field.value),  // 注：提供字段「值」
      help: text(field.help), hint: text(field.hint), source: text(field.source),  // 注：提供字段「help」
    }  // 注：结束当前语法块、列表或调用
  })  // 注：结束当前语法块、列表或调用
  return {  // 注：返回对外结果对象
    items, ready: raw.ready, settings_db: text(raw.settings_db),  // 注：将「条目列表」传入当前表达式
    model: text(raw.model), base_url: text(raw.base_url),  // 注：提供字段「模型」
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

export async function saveSettings(values: Record<string, string>): Promise<void> {  // 注：声明负责保存设置的异步函数
  await request('/api/v1/settings', jsonRequest('PUT', { values }))  // 注：等待 request 处理当前步骤
}  // 注：结束当前语法块、列表或调用
