/* 提交分层笔记的后台生成任务，并管理进度、失败重试和待核稿采纳。 */
'use strict';
async function generate(body) {
    // 由调用方传入层级、目标或补齐模式，服务端返回任务 ID。
    const response = await api(agentBase, body);
    // 无任务 ID 表示无需创建这次补齐任务，保留当前页面。
    if (!response.id) { toast('所选范围已有解释，无需补齐'); return; }
    // 服务端可能规范化 L4 术语，按返回的目标重新读取笔记。
    if (response.layer === 'L4' && response.target && state.note?.layer === 'L4') {
        state.note = await api(base + '/note/read', {layer:'L4', target:response.target});
        $('note-editor').value = state.note.content;
    }
    // 创建成功后展示任务面板，订阅新任务并刷新列表。
    panel('runs'); watchRun(response.id); await refreshRuns();
}
// 任务进度由 SSE 推送，结束时重新读取任务、正文和可安全刷新的笔记。
function watchRun(id) {
    // 页面只保留一条任务事件流，切换订阅时关闭上一条。
    if (runStream) runStream.close();
    runStream = new EventSource(agentBase + '/' + id + '/events');
    // update 事件只更新相应任务卡片中的状态行。
    runStream.addEventListener('update', e => { const x = JSON.parse(e.data); const card = $('run-' + id); if (card) { let status = card.querySelector('.run-status'); if (status) status.textContent = x.message; } });
    // end 事件后读取服务端最终结果，笔记有未保存编辑时跳过笔记刷新。
    runStream.addEventListener('end', () => { runStream.close(); refreshRuns().catch(e => toast(e.message)); if (!state.dirty && state.note) openNote(state.note.layer, state.note.target).then(() => panel('runs')).catch(e => toast(e.message)); refreshChapter().catch(e => toast(e.message)); });
}
async function refreshRuns() {
    // 并行获取运行记录和待核稿，每次基于新数据重建两份列表。
    const [data, pending] = await Promise.all([api(agentBase), api(agentBase + '/pending')]); $('runs-list').replaceChildren(); $('pending-list').replaceChildren();
    if (!data.items.length) $('runs-list').append(el('p', 'muted', '所有 AI 生成均由你主动触发。'));
    for (const run of data.items) {
        // 卡片 ID 与任务 ID 对应，事件回调按此找到卡片。
        const card = el('div', 'run-card'); card.id = 'run-' + run.id;
        // 状态行优先显示错误，再显示覆盖数或各状态的计数。
        card.append(el('header', '', (run.layer || 'L3') + ' · ' + run.status), el('p', 'run-status', run.error || (run.coverage ? '已覆盖 ' + run.coverage.length + ' 个原文块' : JSON.stringify(run.counts))));
        // 候选内容通过共享 Markdown 渲染器放在折叠块里。
        if (run.layer && run.candidate) { const details = el('details'); details.append(el('summary', '', '查看候选稿')); details.append(mdBox(run.candidate.content)); card.append(details); }
        // 活跃任务提供取消入口。若当前没有可用流，则开始监听此任务。
        if (['queued','running','canceling'].includes(run.status)) { card.append(button('取消', async () => { await api(agentBase + '/' + run.id + '/cancel', {}); refreshRuns(); })); if (!runStream || runStream.readyState === 2) watchRun(run.id); }
        // 其他未完成状态提供重试，重试返回新 ID 时订阅新的运行。
        else if (run.status !== 'completed') card.append(button('重试', async () => { const next = await api(agentBase + '/' + run.id + '/retry', {}); if (next.id) watchRun(next.id); refreshRuns(); }));
        $('runs-list').append(card);
    }
    // 分层待核稿以 draft_id 采纳，旧的语义层待核条目以下方的 task_id 采纳。
    for (const draft of pending.drafts || []) {
        // 分层待核稿卡片显示层级、审核状态和完整结果。
        const card = el('div','run-card'); card.append(el('header','',draft.layer + ' 待核稿 · ' + draft.state), mdBox(draft.result.content));
        // 采纳后重读列表和章节，导出则下载候选稿的原始 Markdown。
        card.append(button('采纳', async () => { await api(agentBase + '/' + draft.run_id + '/adopt', {draft_id:draft.id}); await refreshRuns(); await refreshChapter(); toast('已采纳'); }), button('导出候选稿', () => download(draft.result.content,'候选稿.md'))); $('pending-list').append(card);
    }
    for (const draft of pending.items || []) {
        // 段落待核稿优先显示详细内容，并提供按原文坐标跳回的操作。
        const card = el('div','run-card'); card.append(el('header','','语义层待核稿 · 第 ' + (draft.chapter_idx+1) + ' 章'), mdBox(draft.detail || draft.short));
        card.append(button('原文', () => goto(draft.chapter_idx,draft.paragraph_index)), button('采纳', async () => { await api(agentBase + '/' + draft.run_id + '/adopt',{task_id:draft.task_id}); await refreshRuns(); await refreshChapter(); })); $('pending-list').append(card);
    }
}
