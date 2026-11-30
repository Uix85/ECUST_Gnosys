<!-- 职责：展示并提交 Agent 配置，处理返回和密钥操作。 -->
<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref } from 'vue'  // 注：引入此文件依赖的模块 vue
import { getSettings, saveSettings, type SettingsSnapshot } from './settingsApi'  // 注：引入此文件依赖的模块 ./settingsApi

const groups = [  // 注：初始化「groups」
  { title: '连接', keys: ['AGENT_API_BASE_URL', 'AGENT_MODEL', 'AGENT_API_KEY', 'AGENT_SESSION_ID'] },  // 注：续写多行表达式或类型定义
  { title: '预算与超时', keys: ['AGENT_REQUEST_TIMEOUT', 'AGENT_MAX_REQUESTS', 'AGENT_MAX_TOOL_CALLS', 'AGENT_RUN_TIMEOUT', 'AGENT_MAX_RETRIES', 'AGENT_MAX_PARALLEL'] },  // 注：续写多行表达式或类型定义
  { title: '行为', keys: ['AGENT_DISABLE_THINKING'] },  // 注：续写多行表达式或类型定义
]  // 注：结束当前语法块、列表或调用
const snapshot = ref<SettingsSnapshot>()  // 注：初始化「快照」
const draft = ref<Record<string, string>>({})  // 注：初始化「草稿」
const visibleGroups = computed(() => groups.map(group => ({  // 注：初始化「visibleGroups」
  title: group.title,  // 注：提供字段「标题」
  fields: group.keys.flatMap(key => snapshot.value?.items.filter(field => field.key === key) ?? []),  // 注：提供字段「fields」
})))  // 注：结束当前语法块、列表或调用
const failure = ref('')  // 注：初始化「失败信息」
const saving = ref(false)  // 注：初始化「保存状态」
const loading = ref(false)  // 注：初始化「加载状态」
let loadRequest: AbortController | undefined  // 注：预留「loadRequest」供后续流程更新
const back = returnPath()  // 注：初始化「back」

function returnPath() {  // 注：声明负责返回路径的函数
  const fallback = '/'  // 注：初始化「fallback」
  const source = new URLSearchParams(location.search).get('from') || document.referrer  // 注：初始化「原文来源」
  if (!source) return fallback  // 注：条件满足时提前返回，跳过后续操作
  try {  // 注：执行可能失败的操作，由后面的异常分支处理
    const url = new URL(source, location.origin)  // 注：初始化「地址」
    if (url.origin !== location.origin || url.pathname === '/settings' || url.pathname === '/preview/settings') return fallback  // 注：条件满足时提前返回，跳过后续操作
    return url.pathname + url.search + url.hash  // 注：返回当前计算的结果
  } catch {  // 注：处理前一步抛出的异常
    return fallback  // 注：返回当前计算的结果
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

async function load() {  // 注：声明负责load的异步函数
  loadRequest?.abort()  // 注：调用 loadRequest?.abort 处理当前步骤
  const controller = new AbortController()  // 注：创建本次请求独立的取消信号
  loadRequest = controller  // 注：更新「loadRequest」
  loading.value = true  // 注：更新「加载状态」
  failure.value = ''  // 注：更新「失败信息」
  try {  // 注：执行可能失败的操作，由后面的异常分支处理
    const result = await getSettings(controller.signal)  // 注：等待「结果」的异步结果
    if (controller.signal.aborted) return  // 注：检查请求是否仍有效，过滤已取消操作
    snapshot.value = result  // 注：更新「快照」
    draft.value = Object.fromEntries(result.items.map(field => [field.key, field.value]))  // 注：更新「草稿」
  } catch (error) {  // 注：处理前一步抛出的异常
    if (!controller.signal.aborted) failure.value = error instanceof Error ? error.message : '读取设置失败'  // 注：检查请求是否仍有效，过滤已取消操作
  } finally {  // 注：在成功和失败后都执行清理
    if (loadRequest === controller) loading.value = false  // 注：依据此条件决定是否执行相关操作
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

async function save() {  // 注：声明负责保存的异步函数
  if (saving.value || loading.value || !snapshot.value) return  // 注：条件满足时提前返回，跳过后续操作
  saving.value = true  // 注：更新「保存状态」
  failure.value = ''  // 注：更新「失败信息」
  const values: Record<string, string> = {}  // 注：初始化「values」
  for (const { key, kind } of visibleGroups.value.flatMap(group => group.fields)) {  // 注：依次处理集合中的条目
    const value = String(draft.value[key] ?? '')  // 注：初始化「值」
    if (kind === 'secret' && !value.trim()) continue  // 注：筛掉不满足要求的当前条目
    values[key] = kind === 'secret' ? value.trim() : value  // 注：将「values」传入当前表达式
  }  // 注：结束当前语法块、列表或调用
  try {  // 注：执行可能失败的操作，由后面的异常分支处理
    await saveSettings(values)  // 注：等待 saveSettings 处理当前步骤
    location.assign(back)  // 注：调用 location.assign 处理当前步骤
  } catch (error) {  // 注：处理前一步抛出的异常
    failure.value = '保存失败：' + (error instanceof Error ? error.message : '未知错误')  // 注：更新「失败信息」
  } finally {  // 注：在成功和失败后都执行清理
    saving.value = false  // 注：更新「保存状态」
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

onMounted(load)  // 注：调用 onMounted 处理当前步骤
onScopeDispose(() => loadRequest?.abort())  // 注：登记组件作用域销毁时的资源清理
</script>

<!--
模板逐行注释。T001 对应下方 <template>，空行占用行号。
T001  进入或结束由 Vue 编译的组件模板
T002  放置 main（settings-shell） 节点
T003  a（settings-back），动态设置 href，显示「返回」
T004  div（library-top），显示「SETTINGS」
T005  div（status-line），动态设置 class
T006  上一行的元素，插入当前页面或组件数据
T007  关闭 div 元素，结束该结构的内容
T008  form（settings-form），绑定 submit.prevent → save
T009  section（settings-card），逐项生成，动态设置 key
T010  h2，插入当前页面或组件数据
T011  p（hint），插入当前页面或组件数据
T012  div（settings-row），逐项生成，动态设置 key、class
T013  label，动态设置 for，插入当前页面或组件数据
T014  input，按条件切换，双向绑定输入，动态设置 id
T015  input，按条件切换，双向绑定输入，动态设置 id、type
T016  上一行的元素，动态设置 step、placeholder
T017  div（meta），插入当前页面或组件数据
T018  关闭 div 元素，结束该结构的内容
T019  关闭 section 元素，结束该结构的内容
T020  关闭 form 元素，结束该结构的内容
T021  div（settings-foot），绑定 click → load，动态设置 disabled、disabled，显示「保存并返回」
T022  p（paths），按条件切换，插入当前页面或组件数据
T023  关闭 main 元素，结束该结构的内容
T024  进入或结束由 Vue 编译的组件模板
-->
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

<!-- 将外部样式作为当前组件的作用域样式加载。 -->
<style scoped src="./settings.css"></style>
