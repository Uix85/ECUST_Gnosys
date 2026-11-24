/* 流式回复、历史消息、笔记及候选稿共用的 Markdown 渲染器，依赖由本地静态资源提供。 */
(function () {
    'use strict';
    const md = window.markdownit({
        // 禁用原始 HTML，让纯文本 URL 自动变成链接，普通换行按标准 Markdown 处理。
        html: false, linkify: true, breaks: false,
        highlight(code, language) {
            // 只有声明了已知语言的代码块才交给语法高亮，其余由解析器按普通代码输出。
            if (language && window.hljs.getLanguage(language)) {
                return window.hljs.highlight(code, {language, ignoreIllegals: true}).value;
            }
            return '';
        }
    });
    // 用 texmath 识别公式分隔符，再交给 KaTeX 排版。
    md.use(window.texmath, {engine: window.katex, delimiters: ['dollars', 'brackets'],
        // 公式渲染失败时保留可展示的输出，限制宏展开并关闭受信任指令。
        katexOptions: {throwOnError: false, strict: 'ignore', trust: false, maxExpand: 1000}});
    window.renderMarkdown = function (text) {
        // Markdown 转成 HTML 后通过 DOMPurify 清洗，同时保留公式需要的 MathML。
        const html = DOMPurify.sanitize(md.render(String(text == null ? '' : text)), {
            // 允许普通 HTML、数学标记和链接 target，过滤可嵌入页面、表单或脚本的元素与属性。
            USE_PROFILES: {html: true, mathMl: true}, ADD_ATTR: ['target'],
            FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form'],
            FORBID_ATTR: ['srcdoc']
        });
        // 用临时 DOM 容器逐个处理链接和列表项，最后取出它的 HTML。
        const box = document.createElement('div');
        box.innerHTML = html;
        // 外链在新标签页打开，书内锚点交给页面的点击处理。
        box.querySelectorAll('a').forEach(a => {
            const href = a.getAttribute('href') || '';
            if (/^(https?:|mailto:)/i.test(href)) {
                // noopener 隔离新页面与阅读页，noreferrer 避免向外站发送来源。
                a.target = '_blank'; a.rel = 'noopener noreferrer';
            // 保留井号锚点和以斜杠开头的地址，移除其他未通过前一分支的链接目标。
            } else if (href && !href.startsWith('#') && !href.startsWith('/')) {
                a.removeAttribute('href');
            }
        });
        // 将任务列表的 [ ] 和 [x] 渲染为只读复选框。
        box.querySelectorAll('li').forEach(li => {
            // 只识别列表项首个文本节点的任务前缀，避免影响普通正文中的方括号。
            const node = li.firstChild;
            if (node && node.nodeType === Node.TEXT_NODE && /^\[[ xX]\] /.test(node.textContent)) {
                const checked = /^\[[xX]\]/.test(node.textContent);
                // 去掉原标记，将禁用的复选框插到文本前并写入辅助标签。
                node.textContent = node.textContent.slice(4);
                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox'; checkbox.disabled = true;
                if (checked) checkbox.setAttribute('checked', '');
                checkbox.setAttribute('aria-label', checked ? '已完成' : '未完成');
                li.prepend(checkbox);
            }
        });
        return box.innerHTML;
    };
})();
