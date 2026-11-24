/* 阅读页最后加载的脚本，绑定模板控件与功能模块并启动工作区。 */
'use strict';
// 统一接管笔记或对话的段落坐标链接，以及正文中可识别的书内锚点。
document.addEventListener('click',e=>{
    // 使用事件委托处理动态渲染的正文和 Markdown 链接。
    const a=e.target.closest('a');if(!a)return;
    const href=a.getAttribute('href')||'';
    // #source 使用零起始的章索引和段落索引，匹配后用阅读区内部跳转。
    const match=href.match(/^#source=(\d+):(\d+)$/);
    if(match){e.preventDefault();goto(Number(match[1]),Number(match[2])).catch(err=>toast(err.message));return;}
    // 其余链接仅在属于正文且含锚点时检查书内锚点表。
    if(!a.closest('#chapter-content')||!href.includes('#'))return;
    const raw=href.slice(href.indexOf('#')+1);
    // 解码转义字符。解码失败时仍可用原字符尝试查表。
    let anchor=raw;try{anchor=decodeURIComponent(raw);}catch(e){}
    const ci=cfg.anchorMap?.[anchor];
    // 仅命中已知章节的锚点时接管跳转，其他链接沿用浏览器行为。
    if(!Number.isInteger(ci))return;
    e.preventDefault();
    jumpToAnchor(ci,anchor).catch(err=>toast(err.message));
});

// 通过按钮的 data 属性切换面板。从其他面板打开对话时刷新列表，首次打开笔记时进入全书层。
document.querySelectorAll('[data-panel]').forEach(b=>b.onclick=()=>{const previous=state.panel;panel(b.dataset.panel);if(b.dataset.panel==='chat'&&previous!=='chat'){showSessionList();sessions().catch(e=>toast(e.message));}if(b.dataset.panel==='note'&&!state.note)openNoteLayer('L1').catch(e=>toast(e.message));});document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>nav(b.dataset.nav).catch(e=>toast(e.message)));
// 点击菜单外、按 Escape 或改变布局时关闭浮动会话菜单。
document.addEventListener('click',e=>{if(!e.target.closest('#session-menu'))closeSessionMenu();});
document.addEventListener('contextmenu',e=>{if(!e.target.closest('.session-item')&&!e.target.closest('#session-menu'))closeSessionMenu();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSessionMenu();});
window.addEventListener('resize',closeSessionMenu);$('session-list').addEventListener('scroll',closeSessionMenu,{passive:true});
on('toggle-nav','click',()=>toggleSidebar('nav'));
on('toggle-panel','click',()=>toggleSidebar('inspector'));
// 上下章按钮用当前索引加减一，首末章禁用状态在正文加载时更新。
on('previous','click',()=>goto(state.chapter-1));on('next','click',()=>goto(state.chapter+1));
// 搜索结果使用接口给出的文本偏移构造高亮片段，点击后按章段坐标跳转。
on('search-form','submit',async e=>{e.preventDefault();const q=$('search-input').value.trim();if(!q)return;const data=await api(base+'/search?q='+encodeURIComponent(q));const box=$('nav-results');box.replaceChildren();data.items.forEach(item=>{const row=el('div','search-result'),hit=button('',()=>goto(item.chapter_idx,item.paragraph_index,true,'top',false),'search-hit'),excerpt=el('span','search-excerpt'),start=Number.isInteger(item.match_start)?item.match_start:-1,end=start+(item.match_length||0);if(start>=0&&end>start){excerpt.append(document.createTextNode(item.excerpt.slice(0,start)),el('mark','',item.excerpt.slice(start,end)),document.createTextNode(item.excerpt.slice(end)));}else excerpt.textContent=item.excerpt;hit.append(excerpt);row.append(hit);box.append(row);});if(!data.items.length)box.append(el('p','muted','没有找到匹配文字'));if(data.truncated)box.append(el('p','muted','结果较多，请缩小搜索范围'));});
// 书签保存当前可见段落的坐标和指纹，名称取原文前 50 字。
on('add-bookmark','click',async()=>{const ref=currentPosition();if(ref){await api(base+'/bookmarks',{reference:ref,label:ref.quote.slice(0,50)});toast('已添加书签');}});
// 目录跟随与进度写入分别防抖，避免滚动期间反复重绘或发送请求。
on('reader-scroll','scroll',()=>{
    // 从章节边缘回到中间位置时取消等待中的翻章手势。
    if(edgeBounce.direction||edgeBounce.armed){const s=$('reader-scroll');if(s.scrollTop>4&&s.scrollTop+s.clientHeight<s.scrollHeight-4){resetEdgeBounce(false);disarmEdgeBounce();}}
    // 目录随滚动停顿 80ms 更新，进度在停顿 500ms 后发 PUT。
    clearTimeout(tocTimer);tocTimer=setTimeout(updateTocFromScroll,80);
    clearTimeout(progressTimer);progressTimer=setTimeout(()=>{const ref=currentPosition();if(ref)api(base+'/state',ref,'PUT').catch(e=>toast(e.message));},500);
});
{
    // 到达章首或章末后，二次滚动或持续滚动达到阈值才翻章。
    const scroller=$('reader-scroll');
    scroller.addEventListener('wheel',e=>{
        // 翻章请求期间忽略新滚动，横向滚动也无需参与判断。
        if(state.chapterNavLock||!e.deltaY)return;
        // 用 4px 余量判断章首和章尾，兼容滚动坐标的舍入误差。
        const atTop=scroller.scrollTop<=4,atBottom=scroller.scrollTop+scroller.clientHeight>=scroller.scrollHeight-4;
        const direction=e.deltaY>0?1:-1, atEdge=direction>0?atBottom:atTop;
        // 未向当前边缘用力或反向滚动时重置旧手势。
        if(!atEdge){if(edgeBounce.direction)resetEdgeBounce(false);disarmEdgeBounce();return;}
        if(edgeBounce.direction&&edgeBounce.direction!==direction){resetEdgeBounce(false);disarmEdgeBounce();}
        // 将按行、按页或按像素的滚轮输入换算到同一尺度。
        const magnitude=Math.abs(e.deltaY)*(e.deltaMode===1?16:e.deltaMode===2?scroller.clientHeight:1);
        applyEdgePull(direction,magnitude);
        // 书首和书尾没有邻章，但仍可显示边缘回弹。
        const target=direction>0?(state.chapter<cfg.total-1?state.chapter+1:null):(state.chapter>0?state.chapter-1:null);
        // 短时间内再推或单次持续重推，两者各有独立的阈值。
        const secondPush=edgeBounce.armed&&edgeBounce.events>=2&&edgeBounce.pull>=EDGE_BOUNCE_TRIGGER;
        const hardPush=edgeBounce.events>=EDGE_HARD_EVENTS&&edgeBounce.pull>=EDGE_HARD_PULL;
        if(target===null||(!secondPush&&!hardPush))return;
        disarmEdgeBounce();resetEdgeBounce(false);
        // 请求期间锁住翻章，向下进入下一章章首，向上进入上一章章末。
        state.chapterNavLock=true;
        goto(target,0,true,direction>0?'top':'bottom').catch(err=>toast(err.message)).finally(()=>setTimeout(()=>state.chapterNavLock=false,400));
    },{passive:true});
}
// 章节批量生成补齐缺失的 L3 解释，笔记区另有覆盖当前段落的生成入口。
on('generate-semantic','click',()=>generate({layer:'L3',chapter_idx:state.chapter,mode:'fill_missing',spec_type:$('agent-spec').value}));
on('toggle-semantic-rail','click',()=>setSemanticVisible(document.body.classList.contains('hide-semantic')));
// 选择笔记层级后移走按钮焦点，让 focus-within 控制的菜单收起。
document.querySelectorAll('[data-note-layer]').forEach(b => b.onclick = () => { document.querySelectorAll('.tab-dropdown button').forEach(el => el.blur()); openNoteLayer(b.dataset.noteLayer).catch(e => toast(e.message)); });
// 进入编辑态后聚焦输入框，输入修改时标记未保存。
on('edit-note','click',()=>{state.editing=true;renderNote();$('note-editor').focus();});
on('note-editor','input',()=>{state.dirty=true;$('note-save-state').textContent='未保存';});on('save-note','click',saveNote);
// 取消编辑时先确认是否放弃修改，再用已保存内容覆盖输入框。
on('cancel-note','click',()=>{if(!state.note||!state.editing)return;if(state.dirty&&!confirm('放弃未保存的修改？'))return;$('note-editor').value=state.note.content||'';state.dirty=false;state.editing=false;$('note-save-state').textContent='';renderNote();});
// 下载编辑框中的原始 Markdown，以笔记键命名。
on('export-note','click',()=>download($('note-editor').value,(state.note?.key||'笔记')+'.md'));
// 生成使用选中的规范，L3 重新生成当前段落，其他层按各自目标提交。
on('generate-note','click',async()=>{if(!state.note)return;if(state.dirty){toast('请先保存当前笔记，再生成 AI 候选稿');return;}const n=state.note;if(n.layer==='L3')await generate({layer:'L3',paragraph_ref:n.target,mode:'overwrite',spec_type:$('agent-spec').value});else await generate({layer:n.layer,target:n.target,spec_type:$('agent-spec').value});});

on('note-list-toggle','click',toggleNoteList);
on('refresh-runs','click',refreshRuns);on('back-to-sessions','click',async()=>{showSessionList();await sessions();});
on('chat-session-title','dblclick',()=>state.session?renameSessionInline(state.session):null);
// 菜单关闭会清空 ID，因此先复制菜单目标再调用重命名。
on('rename-session','click',()=>{const id=menuSessionId;closeSessionMenu();return renameSession(id);});
// 删除当前对话时先关闭其流并清掉视图，后端删除成功后刷新列表。
on('delete-session','click',async()=>{const id=menuSessionId;closeSessionMenu();if(!id||!confirm('删除此对话及其历史？'))return;if(state.session===id){if(chatStream)chatStream.close();state.session='';state.messages=[];state.activeMessage='';setChatActive(false);renderMessages();}await api(chatBase+'/sessions/'+id,undefined,'DELETE');await sessions();showSessionList();toast('对话已删除');});
// 导出走服务端下载路由，发送由 chat.js 管理。
on('export-chat','click',()=>{if(state.session)location.href=chatBase+'/sessions/'+state.session+'/export';});on('send-chat','click',send);
// 停止按钮请求服务端取消正在生成的消息。
on('stop-chat','click',async()=>{if(state.activeMessage)await api(chatBase+'/sessions/'+state.session+'/messages/'+state.activeMessage+'/cancel',{});});

on('session-new-input','input',()=>{$('session-new-send').disabled=!$('session-new-input').value.trim();});
// 列表快捷输入与正文对话都用 Enter 发送、Shift+Enter 换行。
on('session-new-input','keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submitFromList().catch(error=>toast(error.message));}});
on('session-new-send','click',submitFromList);
// 文本变化生成新的提交身份，并重新检查光标前的 @ 补全。
on('chat-input','input',()=>{delete $('chat-input').dataset.requestId;updateMentions();});
// 中文输入法选字期间保留回车，补全列表打开时优先处理候选导航。
on('chat-input','keydown',e=>{if(e.isComposing)return;if(mention){if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();mention.index=(mention.index+(e.key==='ArrowDown'?1:-1)+mention.matches.length)%Math.max(1,mention.matches.length);renderMentions();return;}if(e.key==='Escape'){e.preventDefault();closeMentions();return;}if(e.key==='Enter'&&mention.matches.length){e.preventDefault();chooseMention(mention.index);return;}}if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();if(!state.activeMessage)return send();}});
// 鼠标和键盘都能产生正文选区，点选区按钮时阻止焦点变化清掉选区。
on('chapter-content','mouseup',captureSelection);on('chapter-content','keyup',captureSelection);
$('selection-actions').addEventListener('mousedown',e=>e.preventDefault());
on('selection-chat','click',async()=>{
    // 复制当前选区引用后隐藏浮层，当前有线程时直接追加引用。
    const refs=state.selected.slice();$('selection-actions').hidden=true;
    if(!refs.length)return;
    if(!$('chat-thread-view').hidden){panel('chat');showThreadView();addReferences(refs);return;}
    // 列表页/无会话时另起新对话，避免把上一个会话未发送的引用带进来。
    state.references=[];renderChips();
    await newSession();
    addReferences(refs);
});
// L3 只使用选区首段，章段坐标和指纹用于读取该段解释。
on('selection-semantic','click',()=>{const r=state.selected[0];$('selection-actions').hidden=true;if(r)return openNote('L3',{chapter_idx:r.chapter_idx,paragraph_index:r.paragraph_index,fingerprint:r.fingerprint});});
// L4 概念从单段选区建立带指纹的定位，术语有歧义时按后端候选重新提交。
on('selection-concept','click',async()=>{
    if(state.selected.length!==1){toast('解释概念时请只选一个段落内的术语');return;}
    const r=state.selected[0],target={chapter_idx:r.chapter_idx,paragraph_index:r.paragraph_index,fingerprint:r.fingerprint,term:r.quote};
    // 先打开该术语的笔记，再按当前规范提交生成。
    $('selection-actions').hidden=true;await openNote('L4',target);
    try { await generate({layer:'L4',target,spec_type:$('agent-spec').value}); }
    catch(error) {
        const envelope=error.detail;
        // 支持详情直接返回或包在 details 中两种结构。
        const decision=envelope?.details&&!Array.isArray(envelope.details)?{...envelope.details,message:envelope.message}:envelope;
        if(decision?.action==='confirm'&&decision.candidates?.length){
            const term=prompt(decision.message+'\n'+decision.candidates.join(' / '),decision.candidates[0]);
            // 确认候选后只替换术语，保留原段落坐标。其他错误继续向外传递。
            if(term){await openNote('L4',{...target,term});await generate({layer:'L4',target:{...target,term},spec_type:$('agent-spec').value});}
        } else throw error;
    }
});
// 离开页面时若笔记未保存，交给浏览器显示离开确认。
window.addEventListener('beforeunload',e=>{if(state.dirty){e.preventDefault();e.returnValue='';}});

// 安装阅读排版菜单，并默认显示段落旁注。
initReadingCycles();
setSemanticVisible(true);
// 加载书籍元数据和定位目录，按 URL 恢复正文位置，再初始化对话与笔记。
// 设置链接携带当前完整地址。完成正文与会话初始化后设置 ready，供外部检测页面已就绪。
async function init(){const settingsLink=$('open-settings');if(settingsLink)settingsLink.href='/settings?from='+encodeURIComponent(location.pathname+location.search+location.hash);initSidebars();applyResponsiveLayout(true);const bookInfo=await api('/api/v1/books/'+book);cfg.title=bookInfo.title;cfg.total=bookInfo.chapter_count;cfg.anchorMap=bookInfo.anchor_map||{};document.title=cfg.title+' · Gnosys';const data=await api(base+'/outline');state.nodes=data.items;await nav('outline');const match=location.hash.match(/source=(\d+):(\d+)/);await goto(match?Number(match[1]):state.chapter,match?Number(match[2]):0,false);await sessions();showSessionList();if(cfg.noteMode)await openNote('L1');window.GNOSYS.ready=true;}
init().catch(e=>toast(e.message));
