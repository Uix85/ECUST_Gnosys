<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref } from 'vue'
import { getSettings, saveSettings, type SettingsSnapshot } from './settingsApi'

const { prefix } = defineProps<{ prefix: string }>()
const groups = [
  { title: '连接', keys: ['AGENT_API_BASE_URL', 'AGENT_MODEL', 'AGENT_API_KEY', 'AGENT_SESSION_ID'] },
  { title: '预算与超时', keys: ['AGENT_REQUEST_TIMEOUT', 'AGENT_MAX_REQUESTS', 'AGENT_MAX_TOOL_CALLS', 'AGENT_RUN_TIMEOUT', 'AGENT_MAX_RETRIES', 'AGENT_MAX_PARALLEL'] },
  { title: '行为', keys: ['AGENT_DISABLE_THINKING'] },
]
const snapshot = ref<SettingsSnapshot>()
const draft = ref<Record<string, string>>({})
const visibleGroups = computed(() => groups.map(group => ({
  title: group.title,
  fields: group.keys.flatMap(key => snapshot.value?.items.filter(field => field.key === key) ?? []),
})))
const failure = ref('')
const saving = ref(false)
const loading = ref(false)
let loadRequest: AbortController | undefined
const back = returnPath()

function returnPath() {
  const fallback = prefix + '/'
  const source = new URLSearchParams(location.search).get('from') || document.referrer
  if (!source) return fallback
  try {
    const url = new URL(source, location.origin)
    if (url.origin !== location.origin || url.pathname === '/settings' || url.pathname === prefix + '/settings') return fallback
    return url.pathname + url.search + url.hash
  } catch {
    return fallback
  }
}

async function load() {
  loadRequest?.abort()
  const controller = new AbortController()
  loadRequest = controller
  loading.value = true
  failure.value = ''
  try {
    const result = await getSettings(controller.signal)
    if (controller.signal.aborted) return
    snapshot.value = result
    draft.value = Object.fromEntries(result.items.map(field => [field.key, field.value]))
  } catch (error) {
    if (!controller.signal.aborted) failure.value = error instanceof Error ? error.message : '读取设置失败'
  } finally {
    if (loadRequest === controller) loading.value = false
  }
}

async function save() {
  if (saving.value || loading.value || !snapshot.value) return
  saving.value = true
  failure.value = ''
  const values: Record<string, string> = {}
  for (const { key, kind } of visibleGroups.value.flatMap(group => group.fields)) {
    const value = String(draft.value[key] ?? '')
    if (kind === 'secret' && !value.trim()) continue
    values[key] = kind === 'secret' ? value.trim() : value
  }
  try {
    await saveSettings(values)
    location.assign(back)
  } catch (error) {
    failure.value = '保存失败：' + (error instanceof Error ? error.message : '未知错误')
  } finally {
    saving.value = false
  }
}

onMounted(load)
onScopeDispose(() => loadRequest?.abort())
</script>

<template>
  <main class="settings-shell">
    <a id="settings-back" class="settings-back" :href="back" title="返回">返回</a>
    <div class="library-top"><div><div class="eyebrow">SETTINGS</div><h1>设置</h1><p>设置和 API 密钥保存在项目目录的 <code>database/settings.db</code>，下一次 Agent 调用生效，无需重启。</p></div></div>
    <div id="status-line" :class="{ 'settings-ok': !failure && snapshot?.ready }" role="status">
      {{ failure || (snapshot ? (snapshot.ready ? `已配置：${snapshot.model} @ ${snapshot.base_url}` : '尚未配置 API 密钥，Agent 功能不可用') : '') }}
    </div>
    <form id="settings-form" @submit.prevent="save">
      <section v-for="group in visibleGroups" :key="group.title" v-show="snapshot" class="settings-card">
        <h2>{{ group.title }}</h2>
        <p class="hint">{{ group.title === '连接' ? '模型服务地址与凭据。密钥留空表示不修改，不会回显。' : '单个 Agent 任务的预算设置。' }}</p>
        <div v-for="field in group.fields" :key="field.key" class="settings-row" :class="{ checkbox: field.kind === 'bool' }">
          <label :for="'f-' + field.key">{{ field.label }}</label>
          <input v-if="field.kind === 'bool'" :id="'f-' + field.key" v-model="draft[field.key]" type="checkbox" true-value="1" false-value="0">
          <input v-else :id="'f-' + field.key" v-model="draft[field.key]" :type="field.kind === 'secret' ? 'password' : ['int','float'].includes(field.kind) ? 'number' : 'text'"
                 :step="field.kind === 'int' ? '1' : field.kind === 'float' ? 'any' : undefined" :placeholder="field.kind === 'secret' ? field.hint || '未设置' : undefined">
          <div class="meta">{{ [field.help, field.kind === 'bool' ? '' : field.source === 'database' ? '来自 database/settings.db' : field.source === 'default' ? '默认值' : ''].filter(Boolean).join(' · ') }}</div>
        </div>
      </section>
    </form>
    <div class="settings-foot"><button id="save" class="primary" type="submit" form="settings-form" :disabled="saving || loading || !snapshot">保存并返回</button><button id="reload" type="button" :disabled="saving || loading" @click="load">重新读取</button></div>
    <p v-if="snapshot" id="paths" class="muted">设置数据库：{{ snapshot.settings_db }}</p>
  </main>
</template>

<style scoped src="./settings.css"></style>
