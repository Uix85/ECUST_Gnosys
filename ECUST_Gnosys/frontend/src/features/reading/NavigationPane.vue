<!-- 职责：显示目录、搜索结果、书签和章节导航。 -->
<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, watch } from 'vue'  // 注：引入此文件依赖的模块 vue
import type { Position } from '../../entities/source'  // 注：类型检查时引入 ../../entities/source
import { readingApi, type Bookmark, type OutlineNode, type SearchHit } from './readingApi'  // 注：引入此文件依赖的模块 ./readingApi

const props = defineProps<{  // 注：声明组件输入，数据由使用此组件的父层传入
  bookId: string  // 注：提供字段「书籍标识」
  outline: readonly OutlineNode[]  // 注：提供字段「目录」
  position?: Position  // 注：声明可缺省字段「阅读位置」
  chapterIndex?: number  // 注：声明可缺省字段「章节索引」
  chapterCount: number  // 注：提供字段「chapterCount」
  error: string  // 注：提供字段「错误」
  bookmarkRevision: number  // 注：提供字段「书签修订版本」
}>()  // 注：续写多行表达式或类型定义
const emit = defineEmits<{ navigate: [target: Position, instant?: boolean] }>()  // 注：声明组件向父层报告的事件及载荷
const api = readingApi(props.bookId)  // 注：初始化「功能接口」
const overrides = ref(new Map<string, boolean>())  // 注：初始化「overrides」
const displayOutline = computed(() => {  // 注：为目录界面折叠重复的章首标题，同时保留原始节点供引用校验
  const byId = new Map(props.outline.map(node => [node.id, node]))  // 注：按节点标识建立目录查找表
  const duplicateOpenings = new Set<string>()  // 注：记录与合成章标题重复的章首节点
  for (const node of props.outline) {  // 注：扫描章首标题，识别同章标题加“导言”等后缀的重复项
    if (node.depth !== 1 || node.paragraph_index !== 0) continue  // 注：只检查章标题下的第一段标题
    const chapter = byId.get(`c${node.chapter_idx}`)  // 注：读取章节目录根节点
    if (!chapter) continue  // 注：目录没有根节点时跳过
    const rootTitle = chapter.title.normalize('NFKC').replace(/\s+/g, '').toLowerCase()  // 注：用统一文本口径比较章节标题
    const headingTitle = node.title.normalize('NFKC').replace(/\s+/g, '').toLowerCase()  // 注：用统一文本口径比较章首标题
    if (!headingTitle.startsWith(rootTitle)) continue  // 注：章首标题必须以章节根标题开头
    const suffix = headingTitle.slice(rootTitle.length).replace(/^[：:，,、.．·\-—;；]+/, '')  // 注：剥离两标题间的标点
    if (['导言', '前言', '引言', '绪论', '序言', '序论'].some(label => suffix.startsWith(label))) {  // 注：识别常见的重复章首引导标题
      duplicateOpenings.add(node.id)  // 注：将重复章首标题从显示树中隐藏
    }  // 注：结束重复章首判断
  }  // 注：结束章首标题扫描
  return props.outline.filter(node => !duplicateOpenings.has(node.id)).map(node => {  // 注：保留原始节点标识，重建仅用于显示的父子关系
    let parentId = node.parent_id  // 注：从原父节点开始折叠隐藏层级
    let hiddenDepth = 0  // 注：记录被折叠的重复层级数量
    let ancestorId = node.parent_id  // 注：沿父链检查节点是否位于隐藏标题之下
    while (ancestorId) {  // 注：遍历目录祖先链
      if (duplicateOpenings.has(ancestorId)) {  // 注：识别隐藏的重复章首祖先
        hiddenDepth += 1  // 注：累计显示深度调整量
        if (parentId === ancestorId) parentId = byId.get(ancestorId)?.parent_id ?? null  // 注：将直接子项挂回章节根节点
      }  // 注：结束隐藏祖先判断
      ancestorId = byId.get(ancestorId)?.parent_id ?? null  // 注：继续向上遍历目录树
    }  // 注：结束祖先扫描
    if (!hiddenDepth) return node  // 注：普通目录节点保持原样
    return { ...node, parent_id: parentId, depth: Math.max(0, node.depth - hiddenDepth), path: node.path.filter((_, index) => index !== 1) }  // 注：在显示树中去掉重复章首层级
  })  // 注：结束显示目录树映射
})  // 注：完成显示目录树计算
const childParents = computed(() => new Set(displayOutline.value.map(item => item.parent_id)))  // 注：只根据显示后的目录树判断可折叠节点
const active = computed(() => new Set(props.outline.filter(node => props.position &&  // 注：初始化「当前活动项」
  node.chapter_idx === props.position.chapterIndex &&  // 注：将「node」传入当前表达式
  node.paragraph_index <= props.position.paragraphIndex && props.position.paragraphIndex < node.end  // 注：将「node」传入当前表达式
).map(node => node.id)))  // 注：续写多行表达式或类型定义
watch(active, (current, previous) => {  // 注：调用 watch 处理当前步骤
  for (const id of current) if (!previous.has(id)) overrides.value.delete(id)  // 注：依次处理集合中的条目
})  // 注：结束当前语法块、列表或调用

const tabs = [{ id: 'outline', label: '目录' }, { id: 'search', label: '搜索' }, { id: 'bookmarks', label: '书签' }] as const  // 注：初始化「tabs」
type Tab = (typeof tabs)[number]['id']  // 注：定义 Tab 的类型约束
const selectedTab = ref<Tab>('outline')  // 注：初始化「selectedTab」
const input = ref<HTMLInputElement>()  // 注：初始化「输入项」
const query = ref('')  // 注：初始化「查询」
const hits = ref<SearchHit[]>([])  // 注：初始化「hits」
const bookmarks = ref<Bookmark[]>([])  // 注：初始化「bookmarks」
const truncated = ref(false)  // 注：初始化「truncated」
const searched = ref(false)  // 注：初始化「searched」
const loadedBookmarks = ref(false)  // 注：初始化「loadedBookmarks」
const loading = ref(false)  // 注：初始化「加载状态」
const failure = ref('')  // 注：初始化「失败信息」
let read: AbortController | undefined  // 注：预留「read」供后续流程更新
let disposed = false  // 注：初始化「已卸载」
onScopeDispose(() => {  // 注：登记组件作用域销毁时的资源清理
  disposed = true  // 注：更新「已卸载」
  read?.abort()  // 注：调用 read?.abort 处理当前步骤
})  // 注：结束当前语法块、列表或调用

function expanded(node: OutlineNode) {  // 注：声明负责expanded的函数
  return overrides.value.get(node.id) ?? active.value.has(node.id)  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用
const visibleNodes = computed(() => {  // 注：初始化「visibleNodes」
  const open = new Set<string>()  // 注：初始化「打开」
  return displayOutline.value.filter(node => {  // 注：按修正后的目录树筛选可见节点
    if (node.parent_id && !open.has(node.parent_id)) return false  // 注：条件满足时提前返回，跳过后续操作
    if (expanded(node)) open.add(node.id)  // 注：依据此条件决定是否执行相关操作
    return true  // 注：返回成功标志
  })  // 注：结束当前语法块、列表或调用
})  // 注：结束当前语法块、列表或调用

function step(offset: number) {  // 注：声明负责step的函数
  const chapterIndex = (props.chapterIndex ?? 0) + offset  // 注：初始化「章节索引」
  if (chapterIndex >= 0 && chapterIndex < props.chapterCount) emit('navigate', { chapterIndex, paragraphIndex: 0 })  // 注：依据此条件决定是否执行相关操作
}  // 注：结束当前语法块、列表或调用

function report(cause: unknown) {  // 注：声明负责report的函数
  failure.value = cause instanceof Error ? cause.message : '导航操作失败'  // 注：更新「失败信息」
}  // 注：结束当前语法块、列表或调用

async function fetchForTab<T>(action: (signal: AbortSignal) => Promise<T>, apply: (result: T) => void) {  // 注：声明负责fetchForTab的异步函数
  read?.abort()  // 注：调用 read?.abort 处理当前步骤
  const controller = new AbortController()  // 注：创建本次请求独立的取消信号
  read = controller  // 注：更新「read」
  loading.value = true  // 注：更新「加载状态」
  failure.value = ''  // 注：更新「失败信息」
  try {  // 注：执行可能失败的操作，由后面的异常分支处理
    const result = await action(controller.signal)  // 注：等待「结果」的异步结果
    if (!controller.signal.aborted) apply(result)  // 注：检查请求是否仍有效，过滤已取消操作
  } catch (cause) {  // 注：处理前一步抛出的异常
    if (!controller.signal.aborted) report(cause)  // 注：检查请求是否仍有效，过滤已取消操作
  } finally {  // 注：在成功和失败后都执行清理
    if (read === controller) loading.value = false  // 注：依据此条件决定是否执行相关操作
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

function loadBookmarks() {  // 注：声明负责loadBookmarks的函数
  return fetchForTab(api.bookmarks, items => {  // 注：返回当前计算的结果
    bookmarks.value = items  // 注：更新「bookmarks」
    loadedBookmarks.value = true  // 注：更新「loadedBookmarks」
  })  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

watch(() => props.bookmarkRevision, () => {  // 注：调用 watch 处理当前步骤
  if (selectedTab.value === 'bookmarks') void loadBookmarks()  // 注：依据此条件决定是否执行相关操作
})  // 注：结束当前语法块、列表或调用

async function choose(tab: Tab) {  // 注：声明负责选中的异步函数
  read?.abort()  // 注：调用 read?.abort 处理当前步骤
  read = undefined  // 注：更新「read」
  failure.value = ''  // 注：更新「失败信息」
  loading.value = false  // 注：更新「加载状态」
  selectedTab.value = tab  // 注：更新「selectedTab」
  if (tab === 'bookmarks') await loadBookmarks()  // 注：依据此条件决定是否执行相关操作
  if (tab === 'search') {  // 注：依据此条件决定是否执行相关操作
    hits.value = []  // 注：更新「hits」
    searched.value = false  // 注：更新「searched」
    truncated.value = false  // 注：更新「truncated」
    await nextTick()  // 注：等待 Vue 应用当前响应式更新后再访问 DOM
    input.value?.focus()  // 注：调用 input.value?.focus 处理当前步骤
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

async function search() {  // 注：声明负责搜索的异步函数
  const term = query.value.trim()  // 注：初始化「术语」
  if (!term) return  // 注：条件满足时提前返回，跳过后续操作
  await fetchForTab(signal => api.search(term, signal), result => {  // 注：等待 fetchForTab 处理当前步骤
    hits.value = result.hits  // 注：更新「hits」
    truncated.value = result.truncated  // 注：更新「truncated」
    searched.value = true  // 注：更新「searched」
  })  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

async function visitBookmark(item: Bookmark) {  // 注：声明负责访问书签的异步函数
  failure.value = ''  // 注：更新「失败信息」
  try {  // 注：执行可能失败的操作，由后面的异常分支处理
    const target = await api.checkReference(item.reference)  // 注：等待「目标」的异步结果
    if (!disposed && selectedTab.value === 'bookmarks') emit('navigate', target)  // 注：依据此条件决定是否执行相关操作
  } catch (cause) {  // 注：处理前一步抛出的异常
    if (!disposed && selectedTab.value === 'bookmarks') report(cause)  // 注：依据此条件决定是否执行相关操作
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

async function removeBookmark(item: Bookmark) {  // 注：声明负责移除书签的异步函数
  failure.value = ''  // 注：更新「失败信息」
  try {  // 注：执行可能失败的操作，由后面的异常分支处理
    await api.deleteBookmark(item.id)  // 注：等待 api.deleteBookmark 处理当前步骤
    if (!disposed && selectedTab.value === 'bookmarks') await loadBookmarks()  // 注：依据此条件决定是否执行相关操作
  } catch (cause) {  // 注：处理前一步抛出的异常
    if (!disposed && selectedTab.value === 'bookmarks') report(cause)  // 注：依据此条件决定是否执行相关操作
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用
</script>

<!--
模板逐行注释。T001 对应下方 <template>，空行占用行号。
T001  进入或结束由 Vue 编译的组件模板
T002  放置 aside（navigation） 节点
T003  放置 div（tabbar） 节点
T004  button，逐项生成，绑定 click → choose(tab.id)，动态设置 key、data-nav、aria-selected，插入当前页面或组件数据
T005  关闭 div 元素，结束该结构的内容
T006  form（search-form），绑定 submit.prevent → search，动态设置 hidden
T007  label（sr-only），显示「书内全文搜索」
T008  input（search-input），双向绑定输入
T009  button，动态设置 disabled，显示「搜索」
T010  关闭 form 元素，结束该结构的内容
T011  div（nav-results），动态设置 aria-busy
T012  p，按条件切换，插入当前页面或组件数据
T013  template，按条件切换
T014  p，按条件切换，插入当前页面或组件数据
T015  div（toc-row），逐项生成，动态设置 key、class
T016  上一行的元素，动态设置 data-depth、data-id
T017  上一行的元素，动态设置 style
T018  button（toc-fold），按条件切换，动态设置 aria-expanded
T019  上一行的元素，绑定 click → overrides.set(node.id, !expanded(node))，动态设置 aria-label
T020  svg，动态设置 d
T021  关闭 button 元素，结束该结构的内容
T022  span（toc-fold），按条件切换
T023  button，绑定 click → emit('navigate', { chapterIndex: node.cha…，动态设置 title，插入当前页面或组件数据
T024  关闭 div 元素，结束该结构的内容
T025  进入或结束由 Vue 编译的组件模板
T026  template，按条件切换
T027  div（search-result），逐项生成，动态设置 key
T028  button（search-hit），绑定 click → emit('navigate', hit, true)
T029  span（search-excerpt），按条件切换，插入当前页面或组件数据
T030  span（search-excerpt），按条件切换，插入当前页面或组件数据
T031  关闭 button 元素，结束该结构的内容
T032  关闭 div 元素，结束该结构的内容
T033  p（muted），按条件切换，显示「没有找到匹配文字」
T034  p（muted），按条件切换，显示「结果较多，请缩小搜索范围」
T035  进入或结束由 Vue 编译的组件模板
T036  template，按条件切换
T037  p（muted），按条件切换，显示「在阅读位置点击“添加书签”。」
T038  div（bookmark-row），逐项生成，动态设置 key
T039  button，绑定 click → visitBookmark(item)，插入当前页面或组件数据
T040  button，绑定 click → removeBookmark(item)，显示「删除」
T041  关闭 div 元素，结束该结构的内容
T042  进入或结束由 Vue 编译的组件模板
T043  关闭 div 元素，结束该结构的内容
T044  放置 footer（nav-footer） 节点
T045  放置 div（chapter-pager） 节点
T046  button（previous），绑定 click → step(-1)，动态设置 disabled
T047  放置 svg 节点
T048  关闭 button 元素，结束该结构的内容
T049  span（chapter-counter），插入当前页面或组件数据
T050  button（next），绑定 click → step(1)，动态设置 disabled
T051  放置 svg 节点
T052  关闭 button 元素，结束该结构的内容
T053  关闭 div 元素，结束该结构的内容
T054  关闭 footer 元素，结束该结构的内容
T055  放置 slot 节点
T056  关闭 aside 元素，结束该结构的内容
T057  进入或结束由 Vue 编译的组件模板
-->
<template>
  <aside id="navigation" class="navigation" aria-label="书籍导航">
    <div class="tabbar" role="tablist" aria-label="导航方式">
      <button v-for="tab in tabs" :key="tab.id" role="tab" :data-nav="tab.id" :aria-selected="selectedTab === tab.id" @click="choose(tab.id)">{{ tab.label }}</button>
    </div>
    <form id="search-form" :hidden="selectedTab !== 'search'" @submit.prevent="search">
      <label class="sr-only" for="search-input">书内全文搜索</label>
      <input id="search-input" ref="input" v-model="query" type="search" placeholder="搜索书内文字…" maxlength="200">
      <button :disabled="loading">搜索</button>
    </form>
    <div id="nav-results" class="nav-results" role="tabpanel" :aria-busy="loading">
      <p v-if="failure" role="alert">{{ failure }}</p>
      <template v-if="selectedTab === 'outline'">
        <p v-if="error" role="alert">{{ error }}</p>
        <div v-for="node in visibleNodes" :key="node.id" class="toc-row" :class="{ active: active.has(node.id) }"
             :data-depth="node.depth" :data-id="node.id"
             :style="{ paddingLeft: Math.min(node.depth, 5) * 12 + 'px', '--toc-title-size': 13.5 - Math.min(node.depth, 4) * 0.5 + 'px', '--toc-fold-size': 15.5 - Math.min(node.depth, 4) * 0.5 + 'px' }">
          <button v-if="childParents.has(node.id)" class="toc-fold" type="button" :aria-expanded="expanded(node)"
                  :aria-label="'折叠或展开 ' + node.title" @click="overrides.set(node.id, !expanded(node))">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="expanded(node) ? 'M6 9l6 6 6-6' : 'M9 6l6 6-6 6'" /></svg>
          </button>
          <span v-else class="toc-fold" />
          <button type="button" :title="node.path.join(' - ')" @click="emit('navigate', { chapterIndex: node.chapter_idx, paragraphIndex: node.paragraph_index })">{{ node.title }}</button>
        </div>
      </template>
      <template v-else-if="selectedTab === 'search'">
        <div v-for="(hit, index) in hits" :key="index" class="search-result">
          <button class="search-hit" type="button" @click="emit('navigate', hit, true)">
            <span v-if="hit.matchStart !== null && hit.matchLength > 0" class="search-excerpt">{{ hit.excerpt.slice(0, hit.matchStart) }}<mark>{{ hit.excerpt.slice(hit.matchStart, hit.matchStart + hit.matchLength) }}</mark>{{ hit.excerpt.slice(hit.matchStart + hit.matchLength) }}</span>
            <span v-else class="search-excerpt">{{ hit.excerpt }}</span>
          </button>
        </div>
        <p v-if="searched && !hits.length" class="muted">没有找到匹配文字</p>
        <p v-if="truncated" class="muted">结果较多，请缩小搜索范围</p>
      </template>
      <template v-else>
        <p v-if="loadedBookmarks && !bookmarks.length" class="muted">在阅读位置点击“添加书签”。</p>
        <div v-for="item in bookmarks" :key="item.id" class="bookmark-row">
          <button type="button" @click="visitBookmark(item)">{{ item.valid ? item.label : '引用失效 · ' + item.label }}</button>
          <button type="button" @click="removeBookmark(item)">删除</button>
        </div>
      </template>
    </div>
    <footer class="nav-footer">
      <div class="chapter-pager">
        <button id="previous" class="pager-button" aria-label="上一章" :disabled="chapterIndex === undefined || chapterIndex === 0" @click="step(-1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-9 7 9 7z" fill="currentColor" stroke="none" /></svg>
        </button>
        <span id="chapter-counter">{{ chapterIndex === undefined ? '' : (chapterIndex + 1) + ' / ' + chapterCount + ' 章' }}</span>
        <button id="next" class="pager-button" aria-label="下一章" :disabled="chapterIndex === undefined || chapterIndex + 1 >= chapterCount" @click="step(1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l9 7-9 7z" fill="currentColor" stroke="none" /></svg>
        </button>
      </div>
    </footer>
    <slot name="resize" />
  </aside>
</template>
