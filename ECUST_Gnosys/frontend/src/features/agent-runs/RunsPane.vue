<!-- 职责：显示运行任务与待核稿，提供取消、重试、采用和跳转入口。 -->
<script setup lang="ts">
import type { Position } from '../../entities/source'  // 注：类型检查时引入 ../../entities/source
import { downloadMarkdown } from '../../shared/content/download'  // 注：引入此文件依赖的模块 ../../shared/content/download
import MarkdownContent from '../../shared/content/MarkdownContent.vue'  // 注：引入此文件依赖的模块 ../../shared/content/MarkdownContent.vue
import type { RunsController } from './useRuns'  // 注：类型检查时引入 ./useRuns

const props = defineProps<{ model: RunsController }>()  // 注：声明组件输入，数据由使用此组件的父层传入
const emit = defineEmits<{ navigate: [position: Position] }>()  // 注：声明组件向父层报告的事件及载荷
const { runs, pending, statuses } = props.model  // 注：从现有数据或控制器取出本处需要的字段
const active = (status: string) => ['queued', 'running', 'canceling'].includes(status)  // 注：初始化「当前活动项」
</script>

<!--
模板逐行注释。T001 对应下方 <template>，空行占用行号。
T001  进入或结束由 Vue 编译的组件模板
T002  放置 section（runs-panel） 节点
T003  div（note-toolbar），绑定 click → model.refresh，显示「生成进度与候选稿」
T004  放置 div（runs-list） 节点
T005  p（muted），按条件切换，显示「所有 AI 生成均由你主动触发。」
T006  div（run-card），逐项生成，动态设置 id、key
T007  header，插入当前页面或组件数据
T008  p（run-status），插入当前页面或组件数据
T009  details，按条件切换，动态设置 text，显示「查看候选稿」
T010  button，按条件切换，绑定 click → model.cancel(run.id)，显示「取消」
T011  button，按条件切换，绑定 click → model.retry(run.id)，显示「重试」
T012  关闭 div 元素，结束该结构的内容
T013  关闭 div 元素，结束该结构的内容
T014  放置 div（pending-list） 节点
T015  div（run-card），逐项生成，动态设置 key
T016  header，插入当前页面或组件数据
T017  MarkdownContent，动态设置 text
T018  button，按条件切换，绑定 click → emit('navigate', item.paragraph)，显示「原文」
T019  button，绑定 click → model.adopt(item)，显示「采纳」
T020  button，按条件切换，绑定 click → downloadMarkdown(item.content, '候选稿.md')，显示「导出候选稿」
T021  关闭 div 元素，结束该结构的内容
T022  关闭 div 元素，结束该结构的内容
T023  关闭 section 元素，结束该结构的内容
T024  进入或结束由 Vue 编译的组件模板
-->
<template>
  <section id="runs-panel" class="panel" role="tabpanel" aria-label="任务与待核稿">
    <div class="note-toolbar"><span>生成进度与候选稿</span><button id="refresh-runs" @click="model.refresh">刷新</button></div>
    <div id="runs-list" class="runs-list">
      <p v-if="!runs.length" class="muted">所有 AI 生成均由你主动触发。</p>
      <div v-for="run in runs" :id="'run-' + run.id" :key="run.id" class="run-card">
        <header>{{ run.layer }} · {{ run.status }}</header>
        <p class="run-status">{{ statuses[run.id] || run.error || (run.coverage ? '已覆盖 ' + run.coverage + ' 个原文块' : JSON.stringify(run.counts)) }}</p>
        <details v-if="run.candidate"><summary>查看候选稿</summary><MarkdownContent :text="run.candidate" /></details>
        <button v-if="active(run.status)" @click="model.cancel(run.id)">取消</button>
        <button v-else-if="run.status !== 'completed'" @click="model.retry(run.id)">重试</button>
      </div>
    </div>
    <div id="pending-list" class="runs-list">
      <div v-for="item in pending" :key="item.id" class="run-card">
        <header>{{ item.paragraph ? '语义层待核稿 · 第 ' + (item.paragraph.chapterIndex + 1) + ' 章' : item.layer + ' 待核稿 · ' + item.state }}</header>
        <MarkdownContent :text="item.content" />
        <button v-if="item.paragraph" @click="emit('navigate', item.paragraph)">原文</button>
        <button @click="model.adopt(item)">采纳</button>
        <button v-if="!item.paragraph" @click="downloadMarkdown(item.content, '候选稿.md')">导出候选稿</button>
      </div>
    </div>
  </section>
</template>
