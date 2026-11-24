/* 阅读工作区的共享入口，集中定义服务端配置、页面状态、API 请求和 DOM 辅助函数。 */
'use strict';
// reader.html 注入初始书籍与章节。各 workspace 脚本按模板中的顺序共享这些变量。
// 书籍 ID 编码为单个 URL 路径片段，避免名称中的空格等字符改变请求路径。
const cfg = window.GNOSYS, book = encodeURIComponent(cfg.bookId);
// workspace 提供阅读数据，agent 管后台任务，chat 管会话与回复。
const base = '/api/v1/workspace/' + book, agentBase = '/api/v1/agent/' + book + '/runs', chatBase = '/api/v1/chat/' + book;
const $ = id => document.getElementById(id);
// 目录和正文按书加载，右栏的会话、笔记和选区状态随页面交互更新。
const state = {chapter: cfg.chapter, nodes: [], paragraphs: [], references: [], session: '', sessions: [], messages: [], activeMessage: '',
    // dirty 记录未保存编辑，generation 用于识别过期的章节响应。
    note: null, dirty: false, editing: false, selected: [], nav: 'outline', panel: 'chat', generation: 0,
    // 手动展开、手动折叠和自动展开分别存入三个集合。翻章锁防止滚轮连续触发请求。
    tocPinned: new Set(), tocClosed: new Set(), tocActive: new Set(), chapterNavLock: false};
// 两个流分别负责对话和任务。计时器用于提示、进度与目录，独立的请求状态用于防重或丢弃过期响应。
let chatStream, toastTimer, progressTimer, tocTimer, runStream, mention = null, noteRequest = 0, menuSessionId = '', chatSending = false, noteSaving = false;
// 以会话 ID 暂存未发送的输入，空字符串对应尚未创建的新会话。
const chatDrafts = new Map();

// 每次弹出新提示时重置隐藏计时器，让新消息显示满 5.5 秒。
function toast(text) { $('toast').textContent = text; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').hidden = true, 5500); }
// 保留 HTTP 状态和结构化错误，供笔记冲突、概念确认等交互判断。
async function api(url, body, method) {
    // 有请求体时默认发 JSON POST，无请求体时默认使用 GET。
    const options = body === undefined ? {} : {method: method || 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)};
    // PATCH、PUT 或 DELETE 等方法由调用方指定。这里处理显式指定方法但没有请求体的情况。
    if (method && body === undefined) options.method = method;
    const r = await fetch(url, options), data = await r.json();
    // 兼容接口的 error 和 detail 两种错误字段，将原始详情挂在异常上。
    if (!r.ok) { const detail = data.error || data.detail; const error = new Error(typeof detail === 'string' ? detail : detail?.message || JSON.stringify(detail)); error.detail = detail; error.status = r.status; throw error; }
    return data;
}
// 将异步控件处理函数拒绝的错误交给页面提示。
function on(id, type, fn) { $(id).addEventListener(type, e => Promise.resolve(fn(e)).catch(error => toast(error.message))); }
// 用 textContent 写普通文字，浏览器会把它作为文本处理。
function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
// 动态按钮显式设为 button 类型，在表单内部也只执行绑定的操作。
function button(text, action, cls) { const n = el('button', cls, text); n.type = 'button'; n.onclick = e => Promise.resolve(action(e)).catch(error => toast(error.message)); return n; }
// 这里接收共享渲染器返回的清洗结果。
function mdBox(text) { const n = el('div', 'markdown'); n.innerHTML = renderMarkdown(text); return n; }
// 将 Markdown 转成临时文件 URL 触发下载，稍后释放 URL。
function download(text, name) { const a = document.createElement('a'); const u = URL.createObjectURL(new Blob([text], {type: 'text/markdown;charset=utf-8'})); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
// 保存时随请求提交读取时的版本和内容，供服务端检测修改冲突。
function baseline(note) { return {revision: note.revision, content: note.content, legacy_version: note.legacy_version || ''}; }
// 没有未保存改动时可直接切换，有改动时交给读者确认。
function canLeaveNote() { return !state.dirty || confirm('笔记有未保存修改。确定放弃这些修改吗？'); }
// 右栏共用一组容器，切换标签时同步可见性并按需刷新任务列表。
function panel(name) {
    // 从快捷操作打开右栏时，同时恢复侧栏可见性和展开状态。
    state.panel = name; document.body.classList.remove('no-inspector'); $('toggle-panel').setAttribute('aria-expanded', 'true');
    // 根据按钮的 data-panel 设置当前选中项，供样式和辅助技术识别。
    document.querySelectorAll('[data-panel]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.panel === name)));
    ['chat', 'note', 'runs'].forEach(p => $(p + '-panel').hidden = p !== name);
    if (name === 'runs') refreshRuns().catch(e => toast(e.message));
}
