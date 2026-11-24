<script setup lang="ts">
import type { Position } from '../../entities/source'
import { downloadMarkdown } from '../../shared/content/download'
import MarkdownContent from '../../shared/content/MarkdownContent.vue'
import type { RunsController } from './useRuns'

const props = defineProps<{ model: RunsController }>()
const emit = defineEmits<{ navigate: [position: Position] }>()
const { runs, pending, statuses } = props.model
const active = (status: string) => ['queued', 'running', 'canceling'].includes(status)
</script>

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
