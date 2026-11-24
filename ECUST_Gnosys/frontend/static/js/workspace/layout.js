/* 管理两侧面板、响应式布局、拖拽宽度和阅读排版偏好。 */
'use strict';
// 将左右栏各自的 DOM、CSS 变量和本地存储键汇总，供开关与拖拽使用。
const SIDEBARS = {
    nav: {panel:'navigation',handle:'nav-resize',css:'--nav-width',store:'gnosys-navigation-width',cls:'no-navigation',toggle:'toggle-nav'},
    inspector: {panel:'inspector',handle:'panel-resize',css:'--panel-width',store:'gnosys-inspector-width',cls:'no-inspector',toggle:'toggle-panel'}
};
// 计算侧栏上限时为正文保留最小宽度，各栏单独记录其最近宽度。
const READING_MIN_WIDTH = 320;
const sidebarWidths = {nav:0, inspector:0};
// 媒体查询与 CSS 使用相同的 800px 断点，记录上一次匹配状态。
const mobileLayoutQuery = window.matchMedia('(max-width: 800px)');
let mobileLayout = mobileLayoutQuery.matches;
function pageWidth() { return document.documentElement.clientWidth || window.innerWidth; }
// 侧栏最小宽度按视口的五十分之一变化。
function sidebarMinWidth() { return Math.max(1,Math.ceil(pageWidth()/50)); }
function sidebarMaxWidth() {
    const page=pageWidth();
    // 读取 CSS 中功能栏的实际宽度，先从侧栏可分配空间中扣除。
    const rail=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rail-width'))||0;
    // 硬上限：页宽 1/3；同时给左侧功能区、中间阅读区留出最小宽度。
    return Math.max(0,Math.min(Math.floor(page/3),Math.floor((page-rail-READING_MIN_WIDTH)/2)));
}
function applySidebarWidth(kind,width,persist) {
    const cfg=SIDEBARS[kind],panel=$(cfg.panel);if(!panel)return 0;
    // 空间无法容纳有效的宽度区间时直接结束。
    const min=sidebarMinWidth(),max=sidebarMaxWidth();if(max<=min)return 0;
    // 将滑动结果取整并限制在上下界之间，桌面端用 CSS 变量应用宽度。
    const value=Math.max(min,Math.min(max,Math.round(width)));
    if(pageWidth()>800){document.documentElement.style.setProperty(cfg.css,value+'px');sidebarWidths[kind]=value;}
    const handle=$(cfg.handle);
    // 把当前宽度和边界写到可聚焦分隔条的 ARIA 属性。
    if(handle){handle.setAttribute('aria-valuemin',String(min));handle.setAttribute('aria-valuemax',String(max));handle.setAttribute('aria-valuenow',String(value));}
    // 拖拽结束或键盘调整时才持久化宽度。
    if(persist)localStorage.setItem(cfg.store,String(value));
    return value;
}
function syncSidebarHandles() {
    const min=sidebarMinWidth(),max=sidebarMaxWidth(),mobile=pageWidth()<=800;
    for(const kind of Object.keys(SIDEBARS)){
        const cfg=SIDEBARS[kind],handle=$(cfg.handle),panel=$(cfg.panel);if(!handle||!panel)continue;
        // 只在桌面且有可调空间时显示拖拽条，已关闭的栏跳过宽度更新。
        const enabled=!mobile&&max>min;handle.hidden=!enabled;if(!enabled)continue;
        if(!document.body.classList.contains(cfg.cls)){
            const width=sidebarWidths[kind]||panel.getBoundingClientRect().width;
            applySidebarWidth(kind,width,false);
        }
    }
}
// 跨过窄屏断点时重置两侧面板的展开状态，并同步拖拽手柄。
function applyResponsiveLayout(force = false) {
    const mobile = mobileLayoutQuery.matches;
    // 普通 resize 只在跨过断点时重置开关，初始化可强制执行一次。
    if (!force && mobile === mobileLayout) return;
    mobileLayout = mobile;
    if (mobile) {
        document.body.classList.add('no-navigation', 'no-inspector');
        $('toggle-nav').setAttribute('aria-expanded', 'false');
        $('toggle-panel').setAttribute('aria-expanded', 'false');
    } else {
        document.body.classList.remove('no-navigation', 'no-inspector');
        $('toggle-nav').setAttribute('aria-expanded', 'true');
        $('toggle-panel').setAttribute('aria-expanded', 'true');
    }
    syncSidebarHandles();
}
function setSidebarVisible(kind,visible) {
    const cfg=SIDEBARS[kind],panel=$(cfg.panel),toggle=$(cfg.toggle);if(!panel)return;
    if(!visible){
        // 收起前记录可见宽度，避免之后只能测得隐藏元素的零宽度。
        const width=panel.getBoundingClientRect().width;if(width>0)sidebarWidths[kind]=Math.round(width);
        document.body.classList.add(cfg.cls);
    }else{
        document.body.classList.remove(cfg.cls);
        // 展开时优先恢复用户保存的值，再回退到本次页面测得的宽度。
        const stored=parseFloat(localStorage.getItem(cfg.store));
        const width=Number.isFinite(stored)?stored:(sidebarWidths[kind]||panel.getBoundingClientRect().width);
        applySidebarWidth(kind,width,false);
    }
    if(toggle)toggle.setAttribute('aria-expanded',String(visible));
    syncSidebarHandles();
}
function toggleSidebar(kind) { const cfg=SIDEBARS[kind];setSidebarVisible(kind,document.body.classList.contains(cfg.cls)); }
// 左右栏的增宽方向相反。向内拖过最小宽度时收起面板。
function startSidebarDrag(kind,event) {
    // 只接受桌面主键拖动，阻止浏览器默认操作以避免误选正文。
    const cfg=SIDEBARS[kind],panel=$(cfg.panel);if(!panel||event.button!==0||pageWidth()<=800)return;
    const min=sidebarMinWidth(),max=sidebarMaxWidth();if(max<=min)return;
    event.preventDefault();
    const startX=event.clientX,startWidth=panel.getBoundingClientRect().width,direction=kind==='nav'?1:-1;
    let done=false;
    // 结束函数加一次性保护，统一解除指针和失焦监听。
    const finish=save=>{
        if(done)return;done=true;
        document.body.classList.remove('panel-resizing');
        document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',up);document.removeEventListener('pointercancel',up);window.removeEventListener('blur',up);
        if(save)applySidebarWidth(kind,panel.getBoundingClientRect().width,true);
    };
    const move=ev=>{
        if(done)return;
        // 根据起始坐标和侧栏方向计算目标宽度，拖过下限则收起。
        const width=startWidth+(ev.clientX-startX)*direction;
        if(width<min){finish(false);setSidebarVisible(kind,false);return;}
        applySidebarWidth(kind,width,false);
    };
    const up=()=>finish(true);
    document.body.classList.add('panel-resizing');
    // 拖拽监听挂在整个文档，指针离开手柄后仍可跟踪。
    document.addEventListener('pointermove',move);document.addEventListener('pointerup',up);document.addEventListener('pointercancel',up);window.addEventListener('blur',up);
}
function initSidebars() {
    for(const kind of Object.keys(SIDEBARS)){
        const cfg=SIDEBARS[kind],panel=$(cfg.panel),handle=$(cfg.handle);if(!panel||!handle)continue;
        // 先记录样式表所给的宽度，再应用历史偏好。
        sidebarWidths[kind]=Math.round(panel.getBoundingClientRect().width);
        const stored=parseFloat(localStorage.getItem(cfg.store));
        if(Number.isFinite(stored))applySidebarWidth(kind,stored,false);
        handle.addEventListener('pointerdown',e=>startSidebarDrag(kind,e));
        handle.addEventListener('keydown',e=>{
            // 分隔条支持方向键，每次调整 16px，左右两栏的增宽方向相反。
            if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
            e.preventDefault();
            const current=panel.getBoundingClientRect().width,min=sidebarMinWidth();
            const grow=kind==='nav'?(e.key==='ArrowRight'?1:-1):(e.key==='ArrowLeft'?1:-1);
            const next=current+grow*16;
            if(next<min){setSidebarVisible(kind,false);return;}
            applySidebarWidth(kind,next,true);
        });
    }
    // 视口变化时校正宽度，另监听断点变化以同步面板开关。
    window.addEventListener('resize',syncSidebarHandles);
    window.addEventListener('resize',()=>applyResponsiveLayout());
    if(mobileLayoutQuery.addEventListener)mobileLayoutQuery.addEventListener('change',()=>applyResponsiveLayout());
    else if(mobileLayoutQuery.addListener)mobileLayoutQuery.addListener(()=>applyResponsiveLayout());
    syncSidebarHandles();
}
// 字号和行距从本地偏好恢复，通过 CSS 变量应用到正文。

function initReadingCycles(){
    // 公共关闭函数同时清理显示类和按钮的展开属性。
    const closeMenus=()=>document.querySelectorAll('.reading-pref.open').forEach(wrap=>{
        wrap.classList.remove('open');
        wrap.querySelector('.reading-pref-button')?.setAttribute('aria-expanded','false');
    });
    // 每个排版选项定义允许值、默认值、CSS 变量和显示格式。
    const controls=[
        {id:'font-size-cycle',key:'font-size',css:'--reading-size',values:['16','18','20','22','24'],fallback:'18',unit:'px',label:'字号',format:v=>v+'px'},
        {id:'line-height-cycle',key:'line-height',css:'--reading-line',values:['1.6','1.9','2.2'],fallback:'1.9',unit:'',label:'行距',format:v=>v}
    ];
    controls.forEach(cfg=>{
        const btn=$(cfg.id);if(!btn)return;
        const wrap=btn.closest('.reading-pref'),menu=wrap?.querySelector('.reading-pref-menu');
        if(!wrap||!menu)return;
        // 存储中的旧值需仍在当前选项列表内，否则使用默认值。
        let value=localStorage.getItem('gnosys-'+cfg.key)||cfg.fallback;
        if(!cfg.values.includes(value))value=cfg.fallback;
        const options=new Map();
        // 应用选项时一起更新本地存储、正文样式、按钮标签和选中态。
        const apply=v=>{
            value=v;localStorage.setItem('gnosys-'+cfg.key,v);
            document.documentElement.style.setProperty(cfg.css,v+cfg.unit);
            btn.textContent=cfg.label+' '+cfg.format(v);
            btn.title=cfg.label+'：'+cfg.format(v);
            btn.setAttribute('aria-label',cfg.label+'：'+cfg.format(v));
            options.forEach((opt,val)=>opt.setAttribute('aria-selected',String(val===v)));
        };
        cfg.values.forEach(v=>{
            // 每项都是可点击按钮，点击后收起列表并把焦点还给触发按钮。
            const opt=el('button','reading-pref-option',cfg.format(v));opt.type='button';
            opt.setAttribute('role','option');opt.dataset.value=v;
            opt.onclick=e=>{e.stopPropagation();apply(v);closeMenus();btn.focus();};
            options.set(v,opt);menu.append(opt);
        });
        apply(value);
        btn.onclick=e=>{
            e.stopPropagation();
            // 先记住当前菜单是否打开，关闭所有菜单后只按需重新打开它。
            const wasOpen=wrap.classList.contains('open');
            closeMenus();
            if(!wasOpen){wrap.classList.add('open');btn.setAttribute('aria-expanded','true');}
        };
    });
    document.addEventListener('click',closeMenus);
    document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenus();});
}
function setSemanticVisible(visible){
    // 通过 body 的类控制旁注布局，按钮同步表明当前开关状态。
    document.body.classList.toggle('hide-semantic',!visible);
    const btn=$('toggle-semantic-rail');
    if(btn){btn.setAttribute('aria-pressed',String(visible));btn.title='段落旁注：'+(visible?'开':'关');btn.setAttribute('aria-label','段落旁注：'+(visible?'开':'关'));}
}
