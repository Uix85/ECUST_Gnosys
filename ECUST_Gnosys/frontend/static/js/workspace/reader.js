/* 正文加载与定位、目录跟随、书签、章节边缘翻页及原文选区。 */
'use strict';
// 回弹位移、二次推动阈值和滚动累计量上限采用不同的尺度。
const EDGE_BOUNCE_LIMIT = 34, EDGE_BOUNCE_TRIGGER = 180, EDGE_BOUNCE_MAX_PULL = 1200;
// 持续推动需同时满足距离和事件数，二次推动只在回弹后的短窗口内有效。
const EDGE_HARD_PULL = 720, EDGE_HARD_EVENTS = 5, EDGE_ARM_WINDOW = 1400;
// direction 表示方向，pull 和 events 记录累计量，三个计时器控制回弹、清理和等待窗口。
const edgeBounce = {direction:0, pull:0, events:0, armed:false, idleTimer:null, cleanupTimer:null, armTimer:null};

// 目录接口返回扁平节点数组，层级关系由 id 和 parent_id 串联。
function tocNode(id) { return state.nodes.find(n => n.id === id); }
function tocHasChildren(id) { return state.nodes.some(n => n.parent_id === id); }
// 手动折叠或展开优先于自动展开，自动展开依据当前段落所在的目录路径。
function tocExpanded(id) {
    if (state.tocClosed.has(id)) return false;
    if (state.tocPinned.has(id)) return true;
    return state.tocActive.has(id);
}
function tocVisible(node) {
    // 从直属父节点向上检查，任意祖先折叠都会隐藏当前条目。
    let parentId = node.parent_id;
    while (parentId) {
        const parent = tocNode(parentId);
        if (!parent || !tocExpanded(parentId)) return false;
        parentId = parent.parent_id;
    }
    return true;
}
function nodeButton(node) {
    // active 标记当前阅读路径，深度留给样式和缩进计算。
    const row = el('div', 'toc-row' + (state.tocActive.has(node.id) ? ' active' : '')); row.dataset.depth = node.depth; row.dataset.id = node.id;
    // 缩进最多计算五层，字号和折叠图标最多缩小四档。
    row.style.paddingLeft = Math.min(node.depth, 5) * 12 + 'px';
    const level = Math.min(node.depth, 4);
    row.style.setProperty('--toc-title-size', (13.5 - level * 0.5) + 'px');
    row.style.setProperty('--toc-fold-size', (15.5 - level * 0.5) + 'px');
    row.hidden = !tocVisible(node);
    // 仅有子节点的条目显示折叠按钮，叶节点保留等宽占位。
    if (tocHasChildren(node.id)) {
        const expanded = tocExpanded(node.id);
        const fold = button('', () => toggleToc(node.id), 'toc-fold');
        fold.setAttribute('aria-label', '折叠或展开 ' + node.title);
        fold.setAttribute('aria-expanded', String(expanded));
        fold.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${expanded ? 'M6 9l6 6 6-6' : 'M9 6l6 6-6 6'}"/></svg>`;
        row.append(fold);
    } else row.append(el('span', 'toc-fold', ''));
    // 点击标题按章段坐标定位，鼠标悬停可看到完整层级路径。
    const link = button(node.title, () => goto(node.chapter_idx, node.paragraph_index)); link.title = node.path.join(' - '); row.append(link); return row;
}
function renderOutline() {
    const box = $('nav-results'); if (!box) return;
    // 在临时片段中组装目录，整体替换后恢复侧栏滚动位置。
    const top = box.scrollTop, fragment = document.createDocumentFragment();
    state.nodes.forEach(n => fragment.append(nodeButton(n)));
    box.replaceChildren(fragment); box.scrollTop = top;
}
function toggleToc(id) {
    // 折叠和固定展开互斥，点击时更新这两个手动状态。
    if (tocExpanded(id)) { state.tocPinned.delete(id); state.tocClosed.add(id); }
    else { state.tocClosed.delete(id); state.tocPinned.add(id); }
    renderOutline();
}
function updateTocActive(pi) {
    if (!Number.isInteger(pi)) return;
    // end 是目录节点覆盖范围的排他上界，同一段可命中多个父子节点。
    const next = new Set(state.nodes.filter(n => n.chapter_idx === state.chapter && n.paragraph_index <= pi && pi < n.end).map(n => n.id));
    // 对比集合成员，只有当前目录路径变化时才重画。
    let same = next.size === state.tocActive.size;
    if (same) for (const id of next) { if (!state.tocActive.has(id)) { same = false; break; } }
    if (same) return;
    // 进入新的章/标题区间时，清除该区间的手动固定状态，恢复自动收展。
    for (const id of next) if (!state.tocActive.has(id)) { state.tocPinned.delete(id); state.tocClosed.delete(id); }
    state.tocActive = next;
    if (state.nav === 'outline') renderOutline();
}
function updateTocFromScroll() {
    const ref = currentPosition();
    if (ref) updateTocActive(ref.paragraph_index);
}
async function nav(name) {
    // 搜索表单仅在搜索模式下出现，三种导航结果共用 nav-results。
    state.nav = name; $('search-form').hidden = name !== 'search';
    document.querySelectorAll('[data-nav]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.nav === name)));
    $('nav-results').replaceChildren();
    if (name === 'outline') { updateTocFromScroll(); renderOutline(); }
    if (name === 'search') $('search-input').focus();
    if (name === 'bookmarks') {
        const data = await api(base + '/bookmarks');
        // 等待书签接口期间可能已切换导航，此处拦截过期结果。
        if (state.nav !== name) return;
        if (!data.items.length) $('nav-results').append(el('p', 'muted', '在阅读位置点击“添加书签”。'));
        data.items.forEach(item => {
            const row = el('div', 'bookmark-row');
            // 失效标记来自后端，阅读时仍通过引用核验入口跳转。
            row.append(button((item.valid ? '' : '引用失效 · ') + item.label, () => jumpReference(item.reference)),
                button('删除', async () => { await api(base + '/bookmarks/' + item.id, undefined, 'DELETE'); nav('bookmarks'); }));
            $('nav-results').append(row);
        });
    }
}
// 将阅读区顶部附近的首个可见段落转换成坐标，供进度、书签和笔记共用。
function currentPosition() {
    const rect = $('reader-scroll').getBoundingClientRect();
    // 从正文元素的底边判断是否仍处于顶部参考线以下，30px 提供定位余量。
    const visible = [...document.querySelectorAll('.source[data-pi]')].find(n => n.getBoundingClientRect().bottom > rect.top + 30);
    // 没找到可见元素时回退到本章首段，无正文时返回空坐标。
    const p = state.paragraphs[visible ? Number(visible.dataset.pi) : 0];
    return p ? {chapter_idx: state.chapter, paragraph_index: p.paragraph_index, fingerprint: p.fingerprint, quote: p.text} : null;
}
// 与 backend/reader/auxiliary_reading.needs_semantic 保持同一判据：
// 太短、没有句末标点、或像标题/目录行的段落不显示“生成段落解释”。
function needsSemanticNote(text) {
    const raw = (text || '').trim();
    // 用 NFKC 统一全角等字符，去掉空白后再判断有效长度。
    const normalized = raw.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
    if (normalized.length < 25) return false;
    // 含汉字时检查中文句末标点，其他文本检查英文句末标点。
    const term = /[\u4e00-\u9fff]/.test(raw) ? /[。！？]/ : /[.!?]/;
    if (!term.test(raw)) return false;
    // 识别常见章节号与列表编号，长度上限用于保留较长的正文。
    const heading = /^(?:[\[［【(（]?第[一二三四五六七八九十百零两0-9]+[章节篇部分卷]|[一二三四五六七八九十]+[、．.]|[0-9]+[、．.)）])/;
    if (normalized.length <= 60 && heading.test(normalized)) return false;
    return true;
}
function jumpReaderScroll(top) {
    // 暂时覆盖平滑滚动，立即完成章首或章尾的初始定位后恢复原设置。
    const scroller = $('reader-scroll'), previous = scroller.style.scrollBehavior;
    scroller.style.scrollBehavior = 'auto';
    scroller.scrollTop = top;
    scroller.style.scrollBehavior = previous;
}
function disarmEdgeBounce() {
    clearTimeout(edgeBounce.armTimer); edgeBounce.armTimer = null; edgeBounce.armed = false;
}
function resetEdgeBounce(animate = true) {
    // 停止旧计时器，再清空本轮拖动方向、累计距离和事件次数。
    clearTimeout(edgeBounce.idleTimer); edgeBounce.idleTimer = null;
    clearTimeout(edgeBounce.cleanupTimer); edgeBounce.cleanupTimer = null;
    edgeBounce.direction = 0; edgeBounce.pull = 0; edgeBounce.events = 0;
    const view = $('chapter-view'); if (!view) return;
    if (!animate) { view.style.transition = ''; view.style.transform = ''; return; }
    // 通过 transform 回弹，动画结束后清理行内样式。
    view.style.transition = 'transform 180ms cubic-bezier(.2,.7,.3,1)';
    view.style.transform = 'translateY(0)';
    edgeBounce.cleanupTimer = setTimeout(() => { view.style.transition = ''; view.style.transform = ''; edgeBounce.cleanupTimer = null; }, 190);
}
// 边缘滚动停顿后回弹，短时间内再次向同一边缘滚动可触发翻章。
function armEdgeBounce() {
    edgeBounce.idleTimer = null;
    resetEdgeBounce(true);
    edgeBounce.armed = true;
    // 重新开始二次推动的有效时间。
    clearTimeout(edgeBounce.armTimer);
    edgeBounce.armTimer = setTimeout(disarmEdgeBounce, EDGE_ARM_WINDOW);
}
function applyEdgePull(direction, magnitude) {
    edgeBounce.direction = direction;
    // 限制累计滚动量与视觉位移，拉动方向与正文平移方向相反。
    edgeBounce.pull = Math.min(EDGE_BOUNCE_MAX_PULL, edgeBounce.pull + magnitude);
    edgeBounce.events += 1;
    const distance = Math.min(EDGE_BOUNCE_LIMIT, 4 + edgeBounce.pull * .12);
    const view = $('chapter-view');
    // 暂停过渡动画，让继续滚动时的位移即时更新。
    clearTimeout(edgeBounce.cleanupTimer); edgeBounce.cleanupTimer = null;
    view.style.transition = 'none';
    view.style.transform = 'translateY(' + (direction > 0 ? -distance : distance) + 'px)';
    // 每次推动都重设停顿计时，到期后开始回弹。
    clearTimeout(edgeBounce.idleTimer);
    edgeBounce.idleTimer = setTimeout(armEdgeBounce, 260);
}
// 用零起始的章、段索引定位正文。同章优先复用已有 DOM，强制刷新时重新取数。
async function goto(ci, pi = 0, updateHistory = true, edge = 'top', smooth = true, force = false) {
    // 允许把数字字符串转为索引，过滤负数和非整数。
    ci = Number(ci); pi = Number(pi);
    if (!Number.isInteger(ci) || !Number.isInteger(pi) || ci < 0 || pi < 0) return;
    // 跳转使旧的边缘手势和选区失效，同时隐藏浮动按钮。
    resetEdgeBounce(false); disarmEdgeBounce();
    state.selected = []; $('selection-actions').hidden = true;
    const chapterChanged = ci !== state.chapter;
    if (!chapterChanged && !force && state.paragraphs.some(p => p.paragraph_index === pi)) {
        // 即使复用当前章节，也要淘汰之前尚未返回的加载请求。
        state.generation++;
        $('chapter-content').setAttribute('aria-busy', 'false');
        updateTocActive(pi); locate(pi, smooth);
        // 用 replaceState 更新可分享的段落地址，笔记模式保留自己的路由。
        if (updateHistory && !cfg.noteMode) history.replaceState({}, '', '/read/' + book + '/' + ci + '#source=' + ci + ':' + pi);
        return;
    }
    // 用请求序号丢弃迟到的章节响应，避免连续跳转时被旧页面覆盖。
    const version = ++state.generation;
    $('chapter-content').setAttribute('aria-busy', 'true');
    let data;
    try {
        data = await api(base + '/chapter/' + ci);
    } catch (error) {
        // 仅由仍有效的请求清除加载标记，避免打断更新的请求。
        if (version === state.generation) $('chapter-content').setAttribute('aria-busy', 'false');
        throw error;
    }
    if (version !== state.generation) return;
    cfg.total = data.total;
    state.chapter = ci; state.paragraphs = data.paragraphs;
    // 页眉显示人类习惯的从一开始的章序号，内部仍用零起始索引。
    $('chapter-title').textContent = data.title; $('chapter-counter').textContent = (ci + 1) + ' / ' + data.total + ' 章';
    // 首章与末章分别禁用越界的翻页按钮。
    $('previous').disabled = ci === 0; $('next').disabled = ci + 1 === data.total;
    const fragment = document.createDocumentFragment(), titleKey = data.title.replace(/\s+/g, '');
    // 每行将正文与 L3 旁注并排渲染，段落索引同时用于 DOM 定位和 API 请求。
    data.paragraphs.forEach(p => {
        const row = el('section', 'paragraph-row'), source = el('div', 'source');
        // data-pi 供滚动与选区换算回段落数据，ID 供指定段落跳转。
        source.dataset.pi = p.paragraph_index; source.id = 'paragraph-' + p.paragraph_index; source.tabIndex = -1;
        // 首段重复章节标题时标记该行，由 CSS 隐藏。
        if (p.paragraph_index === 0 && p.text.replace(/\s+/g, '') === titleKey) row.classList.add('chapter-heading-row');
        // 保留受支持的标题和引文标签，其余段落统一用 p。
        const tag = /^h[1-6]$/.test(p.tag) ? p.tag : p.tag === 'blockquote' ? 'blockquote' : 'p';
        // 正文 HTML 先清洗再插入，以保留书籍排版并过滤危险标记。
        const inner = el(tag); inner.innerHTML = DOMPurify.sanitize(p.html); source.append(inner);
        // 将 EPUB 相对图片路径的文件名交给本书的图片接口。
        source.querySelectorAll('img').forEach(image => { const src = image.getAttribute('src'); if (src && !/^(https?:|\/)/i.test(src)) image.src = '/api/v1/books/' + book + '/images/' + encodeURIComponent(src.split('/').pop()); });
        const side = el('aside', 'semantic-note'); side.setAttribute('aria-label', '段落解释');
        // 已生成时显示简短解释和详情按钮，符合条件的段落提供生成入口。
        if (p.note) {
            side.append(el('div', 'short', p.note.short || '查看解释'));
            side.append(button('详细 / 逐句', () => openSemantic(p)));
        } else if (needsSemanticNote(p.text)) side.append(button('生成段落解释', () => generate({layer:'L3', paragraph_ref:{chapter_idx:ci, paragraph_index:p.paragraph_index, fingerprint:p.fingerprint}, spec_type:$('agent-spec').value})));
        row.append(source, side); fragment.append(row);
    });
    // 接口单独返回的图片经过同样的清洗与本地 URL 转换后加入正文。
    data.images.forEach(markup => { const holder = el('div'); holder.innerHTML = DOMPurify.sanitize(markup); holder.querySelectorAll('img').forEach(img => { img.classList.add('book-image'); const src = img.getAttribute('src'); if (src && !/^(https?:|\/)/i.test(src)) img.src = '/api/v1/books/' + book + '/images/' + encodeURIComponent(src.split('/').pop()); }); fragment.append(holder); });
    $('chapter-content').replaceChildren(fragment); $('chapter-content').setAttribute('aria-busy', 'false');
    // 向前翻页可以落在上一章章末，指定了段落时仍按精确坐标跳转。
    const landingAtBottom = chapterChanged && pi === 0 && edge === 'bottom';
    if (chapterChanged) jumpReaderScroll(landingAtBottom ? $('reader-scroll').scrollHeight : 0);
    else $('reader-scroll').scrollTop = 0;
    // 从章末落点反查实际段落，供目录和 URL 使用。
    const landingPi = landingAtBottom ? (currentPosition()?.paragraph_index ?? 0) : pi;
    updateTocActive(landingPi);
    if (pi > 0 && state.paragraphs.some(p => p.paragraph_index === pi)) locate(pi, smooth);
    if (updateHistory && !cfg.noteMode) history.replaceState({}, '', '/read/' + book + '/' + ci + '#source=' + ci + ':' + landingPi);
    // 替换章节后立即记录当前位置，并清除先前的进度写入计时器。
    clearTimeout(progressTimer); const ref = currentPosition(); if (ref) api(base + '/state', ref, 'PUT').catch(e => toast(e.message));
}
function locate(pi, smooth = true) {
    const target = $('paragraph-' + pi), scroller = $('reader-scroll');
    if (!target) return;
    // 将元素相对视口的距离换成阅读容器内的滚动坐标。
    const top = scroller.scrollTop + target.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    scroller.scrollTo({top, behavior: smooth ? 'smooth' : 'auto'});
    // 清除旧高亮，给新定位加上定时移除的视觉标记。
    document.querySelectorAll('.located').forEach(n => n.classList.remove('located')); target.classList.add('located'); setTimeout(() => target.classList.remove('located'), 2600);
}
function refreshChapter() {
    // Agent 内容刷新后强制重取当前章，尽量保留原来的可见段落。
    return goto(state.chapter, currentPosition()?.paragraph_index || 0, false, 'top', true, true);
}
// 跳转书签或引用前，由服务端根据坐标和内容指纹核验引用。
async function jumpReference(ref) { const r = await api(base + '/reference/check', {references:[ref]}); const valid = r.items[0]; await goto(valid.chapter_idx, valid.paragraph_index); }

// 跨段选区按段裁切，只有能在段落原文中找到的引文才加入引用列表。
function captureSelection() {
    const selection=window.getSelection();if(!selection.rangeCount||selection.isCollapsed){$('selection-actions').hidden=true;return;}
    const range=selection.getRangeAt(0),refs=[];
    for(const source of document.querySelectorAll('.source[data-pi]')){
        // 跳过不与选区交叠的段落。交叠段落先取全文，再按首尾偏移裁切。
        if(!range.intersectsNode(source))continue;
        const local=document.createRange();local.selectNodeContents(source);
        if(source.contains(range.startContainer))local.setStart(range.startContainer,range.startOffset);
        if(source.contains(range.endContainer))local.setEnd(range.endContainer,range.endOffset);
        const quote=local.toString();const p=state.paragraphs[Number(source.dataset.pi)];
        // 引文必须匹配后端提供的段落文本，坐标和指纹用于后续核验。
        if(quote.trim()&&p.text.includes(quote))refs.push({kind:'selection',chapter_idx:state.chapter,paragraph_index:p.paragraph_index,fingerprint:p.fingerprint,quote,label:quote.slice(0,60)});
    }
    if(!refs.length){$('selection-actions').hidden=true;return;}
    // 将有效引用保存到共享状态，并在选区附近限制浮层的坐标范围。
    state.selected=refs;const rect=range.getBoundingClientRect(),box=$('selection-actions');box.hidden=false;box.style.top=Math.min(window.innerHeight-50,Math.max(70,rect.bottom+8))+'px';box.style.left=Math.min(window.innerWidth-300,Math.max(8,rect.left))+'px';
}

// 导入书籍自带的 HTML 锚点先通过锚点表找到章节，再定位到原始元素。
async function jumpToAnchor(ci,anchor){
    // 等目标章加载完成后才按原 HTML 的 ID 找锚点。
    await goto(ci,0,true);
    const target=document.getElementById(anchor);if(!target)return;
    // 若锚点嵌在正文段落中，高亮整个段落以提示落点。
    const source=target.closest('.source');
    if(source){source.classList.add('located');setTimeout(()=>source.classList.remove('located'),2600);}
    const scroller=$('reader-scroll');
    const top=scroller.scrollTop+target.getBoundingClientRect().top-scroller.getBoundingClientRect().top;
    scroller.scrollTo({top,behavior:'smooth'});
}
