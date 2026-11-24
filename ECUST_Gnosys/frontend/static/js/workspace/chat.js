/* 管理按书保存的对话、未发送草稿、章节引用补全及 Agent 回复流。 */
'use strict';
function renderChips() {
    // 引用变化后清除请求 ID，下一次发送将被视为新的提交。
    delete $('chat-input').dataset.requestId;
    // 根据引用数组重建标签。删除时按当前标签索引移除并重新渲染。
    $('reference-chips').replaceChildren(); state.references.forEach((ref,index) => $('reference-chips').append(refChip(ref, () => { state.references.splice(index,1); renderChips(); })));
}
// 切换会话前保存输入、引用和请求 ID，返回时恢复对应草稿。
function stashDraft() {
    // 复制引用数组，后续修改当前会话的引用时不会改掉已暂存的数组。
    chatDrafts.set(state.session || '', {text:$('chat-input').value, references:state.references.slice(), requestId:$('chat-input').dataset.requestId || ''});
}
function restoreDraft(id) {
    // 没有服务端 ID 的草稿统一从空字符串键恢复。
    const draft = chatDrafts.get(id || '');
    $('chat-input').value = draft?.text || '';
    state.references = (draft?.references || []).slice();
    // 渲染引用时会清除请求 ID，因此在关掉补全列表之后再恢复 ID。
    renderChips(); closeMentions();
    if (draft?.requestId) $('chat-input').dataset.requestId = draft.requestId;
}
function refChip(ref, remove) {
    // 服务端标记失效时，为标签加状态样式和文字前缀。
    const n = el('span','reference-chip' + (ref.valid === false ? ' invalid' : ''));
    const label = (ref.valid === false ? '已失效 · ' : '') + (ref.label || ref.quote || ref.path?.join(' - ') || '原文');
    n.append(button(label, () => jumpReference(ref))); n.title = label;
    // 草稿的引用可以拆除，历史消息的引用只提供来源跳转。
    if (remove) { const b = button('×', remove, 'reference-remove'); b.setAttribute('aria-label','移除引用 ' + label); n.append(b); } return n;
}
// 按序列化后的引用对象去重，最多保留 20 条，随后切到对话输入。
function addReferences(refs) { for (const ref of refs) { if (!state.references.some(x => JSON.stringify(x) === JSON.stringify(ref))) state.references.push(ref); } state.references = state.references.slice(0,20); renderChips(); panel('chat'); $('chat-input').focus(); }
// 关闭补全时同步清除候选状态与无障碍选中项。
function closeMentions() { mention = null; $('mention-list').hidden = true; $('chat-input').setAttribute('aria-expanded','false'); $('chat-input').removeAttribute('aria-activedescendant'); }
// 只读取光标前正在输入的 @ 片段，按目录完整路径查找章、节和子节。
function updateMentions() {
    // 仅匹配行首或空白之后、尚未被换行或另一个 @ 打断的输入。
    const input = $('chat-input'), before = input.value.slice(0,input.selectionStart), match = before.match(/(?:^|\s)@([^@\n]*)$/);
    if (!match) { closeMentions(); return; }
    // 保存 @ 及查询串的起止偏移，供选择候选时替换相应片段。
    const query = match[1].toLowerCase(), start = input.selectionStart - query.length - 1;
    // 按不区分大小写的目录路径匹配，候选结果最多取 60 个。
    const matches = state.nodes.filter(n => n.path.join(' - ').toLowerCase().includes(query)).slice(0,60);
    mention = {start, end:input.selectionStart, matches, index:0}; renderMentions();
}
function renderMentions() {
    const box = $('mention-list'); box.replaceChildren(); box.hidden = false; $('chat-input').setAttribute('aria-expanded','true');
    if (!mention.matches.length) box.append(el('p','muted','没有匹配目录'));
    // 阻止鼠标按下抢走输入框焦点，点击才提交候选。
    mention.matches.forEach((n,index) => { const option = el('div','',n.path.join(' - ')); option.role='option'; option.id='mention-'+index; option.setAttribute('aria-selected',String(index===mention.index)); option.onmousedown=e=>e.preventDefault(); option.onclick=()=>chooseMention(index); box.append(option); });
    // aria-activedescendant 告诉辅助技术当前候选，滚动让候选可见。
    $('chat-input').setAttribute('aria-activedescendant','mention-'+mention.index); $('mention-'+mention.index)?.scrollIntoView({block:'nearest'});
}
// 选中候选后移除输入框中的 @ 文本，把带坐标和指纹的章节引用存入引用条。
function chooseMention(index) {
    const node = mention.matches[index]; if (!node) return;
    const input = $('chat-input'), position = mention.start;
    // 删除光标前匹配的片段，保留其余输入并把光标放回插入点。
    input.value = input.value.slice(0,position) + input.value.slice(mention.end); input.setSelectionRange(position,position);
    // 节点引用同时包含节点 ID、正文坐标和指纹。
    addReferences([{kind:'node',node_id:node.id,chapter_idx:node.chapter_idx,paragraph_index:node.paragraph_index,fingerprint:node.fingerprint,label:node.path.join(' - ')}]); closeMentions();
}
function sessionTime(value) {
    // 无法解析的服务端日期显示为空，今天显示时间，当年显示月日，其他显示完整日期。
    const date = new Date(value); if (Number.isNaN(date.getTime())) return '';
    const now = new Date();
    if (date.toDateString() === now.toDateString()) return String(date.getHours()).padStart(2,'0') + ':' + String(date.getMinutes()).padStart(2,'0');
    if (date.getFullYear() === now.getFullYear()) return (date.getMonth()+1) + '月' + date.getDate() + '日';
    return date.getFullYear() + '年' + (date.getMonth()+1) + '月' + date.getDate() + '日';
}
function showSessionList() {
    closeSessionMenu();
    $('chat-sessions-view').hidden = false;
    $('chat-thread-view').hidden = true;
}
function showThreadView() {
    closeSessionMenu();
    $('chat-sessions-view').hidden = true;
    $('chat-thread-view').hidden = false;
}
// 支持鼠标、键盘打开会话，以及右键菜单中的重命名和删除。
function renderSessionList() {
    const list = $('session-list');
    list.replaceChildren();
    // 列表为空时渲染引导文案，已有会话则显示总数。
    $('session-count').textContent = state.sessions.length ? state.sessions.length + ' 个对话 · 右键管理' : '尚无对话';
    if (!state.sessions.length) {
        list.append(el('p', 'session-list-state muted', '还没有对话，在下方输入并发送即可开始。'));
        return;
    }
    for (const session of state.sessions) {
        // 当前会话额外加高亮，每行都能通过键盘获得焦点。
        const row = el('div', 'session-item' + (session.id === state.session ? ' active' : ''));
        row.setAttribute('role', 'listitem'); row.tabIndex = 0; row.dataset.sessionId = session.id;
        row.title = '打开对话；右键可重命名或删除';
        const main = el('div', 'session-item-main');
        main.append(el('span', 'session-item-title', session.title || '新对话'), el('span', 'session-item-time', sessionTime(session.updated_at)));
        row.append(main);
        row.addEventListener('click', () => { closeSessionMenu(); openSession(session.id).catch(error => toast(error.message)); });
        // 拦截浏览器默认右键菜单，在点击坐标打开会话操作。
        row.addEventListener('contextmenu', event => { event.preventDefault(); event.stopPropagation(); openSessionMenu(event.clientX, event.clientY, session.id); });
        row.addEventListener('keydown', event => {
            // Enter 或空格复用点击行为，菜单键或 Shift+F10 在行旁打开操作。
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); row.click(); return; }
            if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
                event.preventDefault(); const rect = row.getBoundingClientRect(); openSessionMenu(rect.right - 12, rect.top + 14, session.id);
            }
        });
        list.append(row);
    }
}
function closeSessionMenu() {
    const menu = $('session-menu'); if (!menu || menu.hidden) return;
    // 清空菜单目标，避免后续操作沿用上一次的会话 ID。
    menu.hidden = true; menuSessionId = '';
}
function openSessionMenu(x, y, id) {
    menuSessionId = id;
    const menu = $('session-menu');
    // 显示后才能测量菜单尺寸，再压到视口边缘以内并将焦点交给首项。
    menu.hidden = false; menu.style.left = '0px'; menu.style.top = '0px';
    const rect = menu.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8)) + 'px';
    $('rename-session').focus();
}
async function sessions() {
    // 从后端读取本书会话摘要，列表根据最新结果重建。
    const data = await api(chatBase + '/sessions');
    state.sessions = data.items || [];
    renderSessionList();
}
async function renameSession(id) {
    closeSessionMenu();
    if (!id) return;
    const item = state.sessions.find(session => session.id === id);
    // 对话框取消时返回 null，纯空白名称则给出提示。
    const title = prompt('对话名称', item?.title || '新对话');
    if (title === null) return;
    const value = title.trim();
    if (!value) { toast('对话名称不能为空'); return; }
    // PATCH 仅改会话标题，然后重新读取列表，同步当前会话标题。
    await api(chatBase + '/sessions/' + id, {title: value}, 'PATCH');
    await sessions();
    if (state.session === id) $('chat-session-title').textContent = value;
    toast('已重命名');
}
function renameSessionInline(id) {
    if (!id) return;
    const title = $('chat-session-title');
    // 标题已处在编辑态时忽略重复进入，并保存原文字用于恢复。
    if (!title || title.isContentEditable) return;
    const original = (title.textContent || '').trim() || '新对话';
    let done = false;
    const stopEditing = () => {
        title.contentEditable = 'false';
        title.classList.remove('editing');
    };
    // 回车和失焦可能先后发生，done 保证只提交一次。
    const finish = async save => {
        if (done) return;
        done = true;
        // 将多个连续空白压成一个空格，移除本次编辑临时绑定的监听。
        const value = title.textContent.replace(/\s+/g, ' ').trim();
        title.removeEventListener('keydown', onKey);
        title.removeEventListener('blur', onBlur);
        // 取消或清空时还原原始标题，输入未改变时也无需提交。
        if (!save || !value) {
            stopEditing(); title.textContent = original;
            if (save && !value) toast('对话名称不能为空');
            return;
        }
        if (value === original) { stopEditing(); title.textContent = original; return; }
        // 先退出编辑态并显示输入标题，保存失败时恢复原值。
        stopEditing(); title.textContent = value;
        try {
            await api(chatBase + '/sessions/' + id, {title: value}, 'PATCH');
            await sessions();
            if (state.session === id) title.textContent = value;
            toast('已重命名');
        } catch (error) {
            title.textContent = original;
            toast(error.message);
        }
    };
    // Enter 保存，Escape 放弃，失焦尝试保存。
    const onKey = event => {
        if (event.key === 'Enter') { event.preventDefault(); finish(true); }
        else if (event.key === 'Escape') { event.preventDefault(); finish(false); }
    };
    const onBlur = () => finish(true);
    title.contentEditable = 'true';
    title.classList.add('editing');
    title.focus();
    // 创建覆盖标题文字的选区，让下一次输入直接替换原名称。
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(title);
    selection.removeAllRanges();
    selection.addRange(range);
    title.addEventListener('keydown', onKey);
    title.addEventListener('blur', onBlur);
}
async function openSession(id) {
    // 先暂存离开的会话，再切换 ID、恢复目标草稿及右栏视图。
    stashDraft();
    state.session = id;
    restoreDraft(id);
    panel('chat'); showThreadView();
    const current = state.sessions.find(session => session.id === id);
    $('chat-session-title').textContent = current?.title || '对话';
    $('chat-session-meta').textContent = current ? '最后更新 ' + sessionTime(current.updated_at) : '';
    // 加载时替换旧消息，避免等待期间误显示另一会话的回复。
    $('messages').replaceChildren(el('p', 'muted', '正在载入对话…'));
    await loadSession();
}
function newSession() {
    // 这里只切换到前端草稿。首次发送时才尝试创建服务端会话。
    stashDraft();
    // 关闭旧事件流，切到无服务端 ID 的新对话草稿。
    if (chatStream) chatStream.close();
    state.session=''; state.messages=[]; state.activeMessage=''; restoreDraft('');
    panel('chat'); showThreadView();
    $('chat-session-title').textContent='新对话';
    $('chat-session-meta').textContent='尚未保存';
    $('chat-status').textContent=''; setChatActive(false); renderMessages(); $('chat-input').focus();
}
// 先载入已持久化的消息，再从服务端给出的事件游标续接正在生成的回复。
async function loadSession() {
    // 先结束当前流，再按会话来源加载历史。
    if (chatStream) chatStream.close(); state.activeMessage=''; setChatActive(false);
    if (!state.session) { state.messages=[]; renderMessages(); return; }
    // 请求发出前捕获会话 ID。到达时若已切换，丢弃该响应。
    const sid=state.session, data=await api(chatBase + '/sessions/' + sid); if(sid!==state.session)return;
    $('chat-session-title').textContent = data.title || '对话';
    $('chat-session-meta').textContent = '最后更新 ' + sessionTime(data.updated_at);
    state.messages=data.messages; renderMessages();
    // 仅 queued 或 running 的助手消息需要续接，游标缺省从零开始。
    const active=data.messages.find(m=>m.role==='assistant' && ['queued','running'].includes(m.status));
    if(active) streamAnswer(active.id,active.event_cursor || 0); else setChatActive(false);
}
// 生成时显示停止按钮并禁用发送，结束后清除活动消息和状态文案。
function setChatActive(active) { $('stop-chat').hidden=!active; $('send-chat').disabled=active; if(!active){state.activeMessage='';$('chat-status').textContent='';} }
function traceArgs(args) {
    if(!args||typeof args!=='object')return '';
    // 工具参数压成单行短摘要，长值截断以适应窄侧栏。
    return Object.entries(args).map(([key,value])=>{let text=typeof value==='string'?value:JSON.stringify(value);if(text===undefined||text===null)text='';text=String(text).replace(/\s+/g,' ').trim();if(text.length>90)text=text.slice(0,87)+'…';return key+'='+text;}).filter(item=>!item.endsWith('=')).join(', ');
}
// 历史消息和流式事件复用工具调用行，以工具 ID 对应同一次调用的状态更新。
function traceToolRow(tool) {
    // 工具调用 ID 放入 data 属性，后续事件据此找到同一条记录。
    const item=el('li','chat-trace-tool '+(tool.status||'running'));if(tool.id!==undefined&&tool.id!==null)item.dataset.toolId=String(tool.id);
    item.append(el('span','chat-trace-tool-name',tool.tool||'工具'));
    const args=traceArgs(tool.args);if(args)item.append(el('span','chat-trace-tool-args',args));
    // 将内部状态映射为可读文字，并在失败时附上错误消息。
    item.append(el('span','chat-trace-tool-status',{running:'进行中',ok:'完成',error:'失败',blocked:'已拦截'}[tool.status]||''));
    if(tool.error)item.append(el('span','chat-trace-tool-error',tool.error));
    return item;
}
function traceLabel(details) {
    // 折叠块标题依据已收到的执行文本和工具数量更新。
    const hasReasoning=!!details.querySelector('.chat-trace-reasoning')?.textContent.trim(),count=details.querySelectorAll('.chat-trace-tool').length;
    if(hasReasoning&&count)return `思考过程与工具调用（${count} 次）`;
    if(hasReasoning)return '思考过程';if(count)return `工具调用（${count} 次）`;return '执行过程';
}
function refreshTraceLabel(details) { const summary=details.querySelector('summary');if(summary)summary.textContent=traceLabel(details); }
function traceBox(trace,open) {
    const details=el('details','chat-trace');details.open=!!open;details.append(el('summary','chat-trace-summary'));
    const body=el('div','chat-trace-body');
    // 将执行文本当普通文字展示，工具列表用结构化记录生成。
    if(trace?.reasoning){const pre=el('pre','chat-trace-reasoning');pre.textContent=trace.reasoning;body.append(pre);}
    const list=el('ol','chat-trace-tools');(trace?.tools||[]).forEach(tool=>list.append(traceToolRow(tool)));if(list.children.length)body.append(list);
    details.append(body);refreshTraceLabel(details);return details;
}
function ensureTrace(messageId,open=true) {
    // 事件第一次到达时按消息 ID 懒建折叠块，放在回答正文之前。
    const row=$('message-'+messageId);if(!row)return null;let details=row.querySelector('.chat-trace');
    if(!details){details=traceBox({reasoning:'',tools:[]},open);row.insertBefore(details,row.querySelector('.message-content'));}
    if(open)details.open=true;return details;
}
function ensureTraceReasoning(details) {
    // 执行文本和工具调用可以先后到达，各自按需补建容器。
    let pre=details.querySelector('.chat-trace-reasoning');if(!pre){pre=el('pre','chat-trace-reasoning');const body=details.querySelector('.chat-trace-body');body.insertBefore(pre,body.querySelector('.chat-trace-tools'));}return pre;
}
function ensureTraceTools(details) {
    let list=details.querySelector('.chat-trace-tools');if(!list){list=el('ol','chat-trace-tools');details.querySelector('.chat-trace-body').append(list);}return list;
}
// 只在读者还靠近消息底部时跟随增量，回看旧消息时保留位置。
function keepChatBottom() { const box=$('messages');if(box.scrollHeight-box.scrollTop-box.clientHeight<200)box.scrollTop=box.scrollHeight; }
function renderMessages() {
    const box=$('messages'); box.replaceChildren();
    if(!state.messages.length) { const empty=el('div','empty-state'); empty.append(el('span','empty-mark','G'),el('h2','','从原文开始思考'),el('p','','划选原文，或用 @ 引用章、节、子节。对话随书保存。'));box.append(empty); }
    for(const m of state.messages) {
        // 每条消息用唯一 DOM ID，流式更新可以只替换目标消息。
        const row=el('section','message '+m.role); row.id='message-'+m.id;
        row.append(el('div','message-role',m.role==='user'?'读者':'Gnosys Agent · '+m.status));
        // 活跃消息的执行过程默认展开，历史消息折叠展示。
        if(m.role==='assistant'&&m.trace&&(m.trace.reasoning||(m.trace.tools||[]).length))row.append(traceBox(m.trace,['queued','running'].includes(m.status)));
        // 正文走 Markdown 渲染，引用单独渲染成可跳转标签。
        const content=mdBox(m.content);content.classList.add('message-content');row.append(content);
        const refs=el('div','reference-chips');(m.references||[]).forEach(ref=>refs.append(refChip(ref)));row.append(refs);
        if(m.error)row.append(el('p','message-error',m.error));
        // 完成或失败后的回复才展示操作栏。
        if(m.role==='assistant'&&!['queued','running'].includes(m.status)){
            const actions=el('div','message-actions');
            // 复制保留 Markdown 原文。保存为笔记时先处理当前笔记的未保存编辑，再按消息 ID 打开摘记并保存。
            if(m.content.trim())actions.append(button('复制',()=>navigator.clipboard.writeText(m.content)),button('保存为笔记',async()=>{if(!canLeaveNote())return;state.dirty=false;await openNote('chat',{message_id:m.id});$('note-editor').value=m.content;state.dirty=true;state.editing=true;renderNote();await saveNote();}));
            // 失败、取消或中断可重试，重试请求带新 ID，成功后重新加载会话。
            if(['failed','canceled','interrupted'].includes(m.status))actions.append(button('重试',async()=>{const r=await api(chatBase+'/sessions/'+state.session+'/messages/'+m.id+'/retry',{request_id:crypto.randomUUID()});await loadSession();}));
            if(actions.children.length)row.append(actions);
        }
        box.append(row);
    }
    box.scrollTop=box.scrollHeight;
}
// SSE 分别传送正文增量、执行过程和状态，结束后重新读取服务端保存的完整消息。
function streamAnswer(id, cursor=0) {
    // 关闭旧订阅并锁住发送按钮，记录这次正在生成的消息。
    if(chatStream)chatStream.close(); state.activeMessage=id;setChatActive(true);
    // after 由已有事件游标给出，请求游标之后的事件。
    const sid=state.session;chatStream=new EventSource(chatBase+'/sessions/'+sid+'/messages/'+id+'/events?after='+cursor);
    chatStream.addEventListener('update',e=>{
        // 切换会话后忽略旧流的更新，再按消息 ID 找到内存中的回复。
        if(sid!==state.session)return;const x=JSON.parse(e.data),m=state.messages.find(m=>m.id===id);
        // 将正文增量拼接到完整文本上重新渲染，使跨增量的 Markdown 能闭合。
        if(x.kind==='delta'&&m){m.content+=x.data.text;const content=$('message-'+id)?.querySelector('.message-content');if(content)content.innerHTML=renderMarkdown(m.content);keepChatBottom();}
        // 执行文本以文本节点追加，保留接收顺序。
        if(x.kind==='reasoning'&&m){const details=ensureTrace(id,true);if(details){ensureTraceReasoning(details).append(document.createTextNode(x.data.text||''));refreshTraceLabel(details);keepChatBottom();}}
        // 相同工具 ID 的事件替换已有工具行，首次出现则追加。
        if(x.kind==='tool'&&m){const details=ensureTrace(id,true);if(details){const list=ensureTraceTools(details),row=traceToolRow(x.data),old=[...list.children].find(n=>n.dataset.toolId===String(x.data.id));if(old)old.replaceWith(row);else list.append(row);refreshTraceLabel(details);keepChatBottom();}}
        // 状态条显示进度文案，若带工具名则一并显示。
        if(x.kind==='status')$('chat-status').textContent=x.data.message+(x.data.tool?' · '+x.data.tool:'');
        // completed 事件使执行过程折叠并退出生成态。
        if(x.kind==='completed'){const details=$('message-'+id)?.querySelector('.chat-trace');if(details)details.open=false;setChatActive(false);}
    });
    // end 事件关闭流并重载历史，最终内容、引用和状态来自服务端。
    chatStream.addEventListener('end',()=>{chatStream.close();setChatActive(false);loadSession().catch(e=>toast(e.message));});
    // 网络断开时保留 EventSource 的重连行为，并提示读者回复仍在本机保存。
    chatStream.onerror=()=>{$('chat-status').textContent='连接中断，正在重接；回答会继续保存在本机';};
}
async function send() {
    // 发送锁过滤重复提交，消息有文字或引用才允许发送。
    if(chatSending)return;
    const content=$('chat-input').value;if(!content.trim()&&!state.references.length)return;
    chatSending=true;
    // 尚未建会话时先创建，再用服务端返回的 ID 发送第一条消息。
    let createdHere=!state.session;
    let sid=state.session;
    try {
        if(createdHere){
            const created=await api(chatBase+'/sessions',{});
            sid=created.id; state.session=sid;
            $('chat-session-title').textContent=created.title||'新对话';
            $('chat-session-meta').textContent='刚刚';
        }
        // 同一草稿复用请求 ID 以便重试，修改文本或引用后由输入处理逻辑重置。
        const requestId=$('chat-input').dataset.requestId||crypto.randomUUID();$('chat-input').dataset.requestId=requestId;
        try {
            // 消息请求包括 Markdown 文字、结构化引用和用于去重的请求 ID。
            await api(chatBase+'/sessions/'+sid+'/messages',{content,references:state.references,request_id:requestId});
        } catch(error) {
            // 首条消息收到明确的 HTTP 失败时，尝试删掉刚建的空会话，并恢复未保存视图。
            if(createdHere&&error.status){
                try{await api(chatBase+'/sessions/'+sid,undefined,'DELETE');}catch(_){}
                chatDrafts.delete(sid);
                await sessions().catch(()=>{});
                if(state.session===sid){
                    state.session='';state.messages=[];state.activeMessage='';
                    $('chat-session-title').textContent='新对话';$('chat-session-meta').textContent='尚未保存';renderMessages();setChatActive(false);
                }
            }
            throw error;
        }
        // 提交成功后删除对应草稿，仍停留在同一会话时才清空输入并载入消息。
        if(createdHere)chatDrafts.delete('');
        chatDrafts.delete(sid);
        if(state.session===sid){
            $('chat-input').value='';delete $('chat-input').dataset.requestId;state.references=[];renderChips();closeMentions();await loadSession();
        }
        // 刷新会话列表的标题和时间，finally 保证发送锁释放。
        await sessions();
    } finally { chatSending=false; }
}

let submittingFromList=false;
async function submitFromList(){
    // 列表的快捷输入有独立提交锁，拒绝空白输入或连续发送。
    if(submittingFromList)return;
    const value=$('session-new-input').value;
    if(!value.trim())return;
    submittingFromList=true;
    $('session-new-send').disabled=true;
    try{
        // 将列表里的文字搬入新对话输入框，复用正式发送流程。
        $('session-new-input').value='';
        newSession();
        const input=$('chat-input');
        input.value=value;
        // 主动触发输入事件，让请求 ID 与补全状态走同一套逻辑。
        input.dispatchEvent(new Event('input',{bubbles:true}));
        input.focus();
        input.setSelectionRange(value.length,value.length);
        await send();
    }finally{
        // 无论发送成功或失败，都恢复列表快捷输入按钮的状态。
        submittingFromList=false;
        $('session-new-send').disabled=!$('session-new-input').value.trim();
    }
}
