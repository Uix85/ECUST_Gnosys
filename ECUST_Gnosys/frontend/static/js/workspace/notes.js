/* 负责 L1–L4 笔记和对话摘记的定位、预览、编辑、保存及列表。 */
'use strict';
async function openNote(layer, target = {}) {
    // 脏笔记在读取另一个目标前先确认是否放弃本地改动。
    if (!canLeaveNote()) return null;
    // 快速切换笔记时，只有最近一次读取可以更新编辑区。
    const id = ++noteRequest;
    // 请求包含层级和目标。接口返回后需通过序号检查才写回页面。
    const data = await api(base + '/note/read', {layer, target});
    if (id !== noteRequest) return null;
    // 替换整份笔记数据，回到只读预览，并将原始 Markdown 放入编辑器。
    state.note = data; state.dirty = false; state.editing = false; setNoteLayerUI(layer); $('note-editor').value = data.content;
    // 全书笔记显示书名，其他目标用章名、从一开始的段号和术语组合标签。
    const targetLabel = layer === 'L1' ? cfg.title : layer === 'chat' ? '对话摘记' : (state.nodes.find(n => n.id === 'c' + target.chapter_idx)?.title || '') + (target.paragraph_index !== undefined ? ' · 段落 ' + (target.paragraph_index + 1) : '') + (target.term ? ' · ' + target.term : '');
    $('note-target').textContent = targetLabel; $('note-target').title = targetLabel;
    // 对话摘记可以编辑和保存，生成按钮在这一层禁用。
    $('note-save-state').textContent = ''; $('generate-note').disabled = layer === 'chat'; renderNote(); panel('note');
    return data;
}
function setNoteLayerUI(layer) {
    document.querySelectorAll('[data-note-layer]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.noteLayer === layer)));
}
async function openSemantic(p) {
    // L3 使用当前章、段落索引及指纹一起标识来源。
    const target = {chapter_idx:state.chapter, paragraph_index:p.paragraph_index, fingerprint:p.fingerprint};
    const data = await openNote('L3', target);
    if (!data || data.target.chapter_idx !== target.chapter_idx || data.target.paragraph_index !== target.paragraph_index) return;
}
// L1 对应全书，L2 对应当前章，L3 对应段落，L4 在段落坐标上再附加术语。
async function openNoteLayer(layer) {
    if (layer === 'L1') return openNote(layer);
    if (layer === 'L2') return openNote(layer, {chapter_idx:state.chapter});
    // 有划选时使用首条引用，否则取当前可见段落。
    const ref = state.selected[0] || currentPosition(); if (!ref) return;
    const target = {chapter_idx:ref.chapter_idx, paragraph_index:ref.paragraph_index, fingerprint:ref.fingerprint};
    // L4 优先用选区原文作为术语，未划选时询问读者。
    if (layer === 'L4') { const term = state.selected[0]?.quote || prompt('输入当前位置要解释的术语'); if (!term) return; target.term = term; }
    await openNote(layer, target);
}
// 按二级标题拆分 L3 Markdown，简短解释用于正文旁注，其余内容在笔记栏预览。
function splitL3Note(content) {
    const lines = String(content || '').split(/\r?\n/), short = [], body = [];
    let inShort = false;
    for (const line of lines) {
        const trimmed = line.trim();
        // 遇到简短解释标题后开始收集短文，后续二级标题结束该区块。
        if (/^##\s*简短解释\s*$/.test(trimmed)) { inShort = true; continue; }
        if (inShort && /^##\s+/.test(trimmed)) inShort = false;
        (inShort ? short : body).push(line);
    }
    return {short: short.join('\n').trim(), body: body.join('\n').trim()};
}
// 保存当前章的 L3 笔记后直接同步旁注，读者可留在原阅读位置。
function applyL3Short(content) {
    // 只有当前章的语义笔记能更新屏幕上已渲染的旁注。
    if (state.note?.layer !== 'L3') return;
    const target = state.note.target || {};
    if (Number(target.chapter_idx) !== state.chapter) return;
    const paragraph = state.paragraphs.find(p => p.paragraph_index === target.paragraph_index);
    if (!paragraph) return;
    const short = splitL3Note(content).short;
    // 更新内存中的段落笔记，同时保留 note 上已有的其他属性。
    paragraph.note = {...(paragraph.note || {}), short};
    // 从段落正文向上找所在行，再定位同一行的旁注容器。
    const source = $('paragraph-' + target.paragraph_index);
    const side = source?.closest('.paragraph-row')?.querySelector('.semantic-note');
    if (!side) return;
    let node = side.querySelector('.short');
    // 若原来没有短解释节点就补建，并填入文本或默认提示。
    if (!node) { node = el('div', 'short'); side.prepend(node); }
    node.textContent = short || '查看解释';
}
function renderNote() {
    const editing = state.editing;
    // 编辑态显示输入框与保存、取消，预览态显示渲染结果与编辑入口。
    $('note-editor').hidden = !editing; $('note-preview').hidden = editing;
    $('edit-note').hidden = editing; $('save-note').hidden = !editing; $('cancel-note').hidden = !editing;
    const preview = $('note-preview'), content = $('note-editor').value;
    // L3 的简短解释由正文旁注展示，右栏预览使用拆分后的正文。
    preview.innerHTML = renderMarkdown(state.note?.layer === 'L3' ? splitL3Note(content).body : content);
}
// 带初始版本保存。发生 409 冲突时保留编辑内容，并下载 Markdown 备份。
async function saveNote() {
    // 保存锁同时挡住重复请求并禁用按钮。
    if (!state.note || noteSaving) return;
    noteSaving = true; $('save-note').disabled = true;
    try {
        // PUT 请求包含当前内容和读取时的基线数据，便于服务端比较版本。
        const data = await api(base + '/note', {layer:state.note.layer, target:state.note.target, content:$('note-editor').value, baseline:baseline(state.note)}, 'PUT');
        // 保存成功采用服务端的新版本，同步旁注、清除列表缓存，然后回到预览。
        state.note = data; state.dirty = false; state.editing = false; $('note-save-state').textContent = '已保存'; applyL3Short(data.content); delete $('note-list').dataset.loaded; toast('笔记已保存'); renderNote();
    } catch (e) {
        if (e.status === 409) { $('note-save-state').textContent = '保存冲突 · 输入已保留'; download($('note-editor').value, '冲突笔记备份.md'); }
        // 将错误继续传给调用方的提示逻辑，finally 统一解除保存锁。
        throw e;
    } finally {
        noteSaving = false; $('save-note').disabled = false;
    }
}

function noteListLabel(note) {
    const content = note.content || '';
    let label = note.target.term || note.key;
    // 语义层列表项优先用简短解释，其余笔记优先用术语或正文。
    if (note.layer === 'L3') {
        const parts = splitL3Note(content);
        label = note.target.term || parts.short || parts.body || note.key;
    } else if (content) {
        label = note.target.term || content;
    }
    const layerName = note.layer === 'chat' ? '对话摘记' : note.layer;
    // 用首个非空行的前 45 个字符生成列表标题。
    return layerName + ' · ' + ((label.split(/\r?\n/).find(Boolean) || note.key).slice(0,45));
}
// 首次展开时合并已保存笔记与既有概念记录，成功保存笔记后会使列表缓存失效。
async function toggleNoteList() {
    const box = $('note-list');
    box.hidden = !box.hidden;
    // 收起或已有缓存时无需读取接口。
    if (box.hidden) return;
    if (box.dataset.loaded === '1') return;
    box.textContent = '正在载入笔记…'; box.setAttribute('aria-busy', 'true');
    try {
        // 并行读取当前笔记摘要及旧接口中的概念数据。
        const [saved, legacy] = await Promise.all([api(base + '/notes?summary=1'), api('/api/v1/layer/concept_list/' + book)]);
        const fragment = document.createDocumentFragment();
        // 新笔记以按钮打开指定目标，旧概念以可展开的 Markdown 块展示。
        (saved.items || []).forEach(n => fragment.append(button(noteListLabel(n), () => openNote(n.layer, n.target))));
        (legacy.items || []).forEach(n => { const d = el('details'); d.append(el('summary','','原有概念 · ' + n.term), mdBox(n.content)); fragment.append(d); });
        if (!fragment.children.length) fragment.append(el('p','muted','尚无笔记'));
        // 两组数据均完成后再替换列表，出错时下次展开可重试。
        box.replaceChildren(fragment); box.dataset.loaded = '1';
    } catch (error) {
        box.textContent = '载入失败：' + error.message; throw error;
    } finally {
        box.removeAttribute('aria-busy');
    }
}
