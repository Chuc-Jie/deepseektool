    // ==================== AI思考区域自动折叠逻辑 ====================
    // v5.7.3 重写。旧实现的两个硬伤（均已实机复现）：
    //  ① 注入全局 `.ds-think-content{display:none!important}` 预隐藏，靠 capture 点击「一次性」移除；
    //     移除后新思考不再受保护，且流式期间标题是「正在思考」扫不到 → 新思考永远不折叠；
    //     若页面没有可折叠的历史思考区，CSS 会一直存在 → 新思考正文不可见，用户点击反而把它折叠。
    //  ② CSS 回退模式写 inline display:none + data 标记，用户点击、关闭开关都无法恢复。
    // 现方案：不预隐藏；只处理「有正文节点 = 展开态」的思考区（DeepSeek 折叠后会卸载正文，天然幂等）；
    // 标题栏文本变化（正在思考 → 已思考）也触发重扫；用户手动展开后在该消息上打豁免标记。
    const THINK_TITLE_SELECTOR = 'div[class*="_5ab5d64"]';
    const THINK_TITLE_RE = /已思考|正在思考|思考中|Thinking|Thought/i;
    const THINK_USER_ATTR = 'dsUserThinkExpanded';
    const THINK_USER_SELECTOR = '[data-ds-user-think-expanded]';
    let _thinkCssStyle = null;
    let _thinkClickBound = false;
    let _scriptClickTarget = null;

    function isThinkTitleBar(el) {
        return !!(el && el.textContent && THINK_TITLE_RE.test(el.textContent));
    }

    // 标题栏 → 同一条消息内的思考正文。限定在 .ds-message 内，避免向上 querySelector 捞到别的消息。
    function findThinkContent(titleBar) {
        let parent = titleBar.parentElement;
        while (parent && parent !== document.body) {
            const tc = parent.querySelector('.ds-think-content');
            if (tc) return tc;
            if (parent.matches && parent.matches('.ds-message')) break;
            parent = parent.parentElement;
        }
        return null;
    }

    // 正文 → 标题栏。当前 DOM 里两者同属 ._74c0879 容器，向上逐层找最近的思考标题栏。
    function findThinkTitleBar(thinkContent) {
        let parent = thinkContent.parentElement;
        while (parent && parent !== document.body) {
            const bar = parent.querySelector(THINK_TITLE_SELECTOR);
            if (bar && isThinkTitleBar(bar)) return bar;
            if (parent.matches && parent.matches('.ds-message')) break;
            parent = parent.parentElement;
        }
        return null;
    }

    // 用户已手动展开的消息不再自动折叠；标记放在 .ds-message 上，标题栏重渲染也不会丢。
    function thinkUserExpanded(titleBar) {
        const msg = titleBar.closest && titleBar.closest('.ds-message');
        return !!(msg && msg.dataset[THINK_USER_ATTR] === 'true');
    }
    function setThinkUserExpanded(titleBar, on) {
        const msg = titleBar.closest && titleBar.closest('.ds-message');
        if (!msg) return;
        if (on) msg.dataset[THINK_USER_ATTR] = 'true';
        else delete msg.dataset[THINK_USER_ATTR];
    }

    // CSS 回退模式：只隐藏带脚本标记的正文，避免旧版全局 !important 规则殃及新思考区。
    function ensureThinkCssStyle() {
        if (_thinkCssStyle && _thinkCssStyle.isConnected) return;
        _thinkCssStyle = document.createElement('style');
        _thinkCssStyle.id = 'ds-think-css-mode';
        _thinkCssStyle.textContent = '.ds-think-content[data-ds-script-collapsed="true"] { display: none !important; }';
        document.head.appendChild(_thinkCssStyle);
    }
    function removeThinkCssStyle() {
        const st = document.getElementById('ds-think-css-mode');
        if (st) st.remove();
        _thinkCssStyle = null;
    }

    // 清理旧版本残留：全局预隐藏样式、inline display:none、data 标记、用户豁免。
    function cleanupThinkState() {
        const legacy = document.getElementById('ds-think-hide');
        if (legacy) legacy.remove();
        document.querySelectorAll('.ds-think-content[data-ds-script-collapsed]').forEach(tc => {
            delete tc.dataset.dsScriptCollapsed;
            tc.style.removeProperty('display');
        });
        document.querySelectorAll('[data-thinking-collapsed]').forEach(el => el.removeAttribute('data-thinking-collapsed'));
        document.querySelectorAll(THINK_USER_SELECTOR).forEach(el => { delete el.dataset[THINK_USER_ATTR]; });
    }

    function collapseThinkingSection(titleBar, thinkContent) {
        if (!autoCollapseThinking || !titleBar || !thinkContent) return false;
        if (thinkUserExpanded(titleBar)) return false;
        if (simulateClickThinking) {
            // 实测：思考进行中 / 已完成都能通过点击标题栏收起，且收起状态能保持到思考结束。
            // 用 _scriptClickTarget 区分脚本点击，避免 capture 里的「用户展开豁免」误判。
            _scriptClickTarget = titleBar;
            try { titleBar.click(); } finally { _scriptClickTarget = null; }
        } else {
            ensureThinkCssStyle();
            thinkContent.dataset.dsScriptCollapsed = 'true';
        }
        return true;
    }

    // 用户点击思考标题栏：CSS 模式下拦截并显示正文；模拟点击模式下记录「用户已展开」豁免。
    function onThinkClickCapture(e) {
        const bar = e.target && e.target.closest ? e.target.closest(THINK_TITLE_SELECTOR) : null;
        if (!bar || !isThinkTitleBar(bar)) return;
        if (bar === _scriptClickTarget) return;
        const thinkContent = findThinkContent(bar);
        // CSS 回退模式：正文只是视觉隐藏，DeepSeek 内部仍是展开态。
        // 这里拦截点击并直接显示，避免「用户想展开、DeepSeek 却切到折叠」的反向行为。
        if (thinkContent && thinkContent.dataset.dsScriptCollapsed === 'true') {
            e.preventDefault();
            e.stopPropagation();
            delete thinkContent.dataset.dsScriptCollapsed;
            setThinkUserExpanded(bar, true);
            return;
        }
        // 点击前有可见正文 = 用户正在收起 → 撤销豁免；否则用户正在展开 → 豁免自动折叠。
        const expanded = !!(thinkContent && thinkContent.isConnected
            && getComputedStyle(thinkContent).display !== 'none'
            && thinkContent.getClientRects().length > 0);
        setThinkUserExpanded(bar, !expanded);
    }

    function bindThinkClickWatcher() {
        if (_thinkClickBound) return;
        _thinkClickBound = true;
        document.addEventListener('click', onThinkClickCapture, true);
    }

    function processAllThinkingSections(contents = document.querySelectorAll('.ds-think-content')) {
        if (!autoCollapseThinking) return;
        bindThinkClickWatcher();
        // 同一条消息可能因流式输出产生多个 .ds-think-content，它们共享同一个标题栏；
        // 用 handled 去重，避免对同一标题栏点两次（第一次折叠、第二次又展开）。
        const handled = new Set();
        // 基于稳定的 .ds-think-content 类名定位「仍展开」的思考区域
        contents.forEach(thinkContent => {
            // 排除代码块内的文本（避免脚本源码中的"已思考"文字误匹配）
            if (thinkContent.closest('pre, .md-code-block')) return;
            if (thinkContent.dataset.dsScriptCollapsed === 'true') return;
            const titleBar = findThinkTitleBar(thinkContent);
            if (!titleBar || handled.has(titleBar)) return;
            if (collapseThinkingSection(titleBar, thinkContent)) handled.add(titleBar);
        });
    }

    const pendingThoughts = new Set();
    let thoughtTimer = null;
    function queueThought(content) {
        if (!content || content.closest('pre, .md-code-block')) return;
        pendingThoughts.add(content);
        if (thoughtTimer !== null) return;
        thoughtTimer = setTimeout(() => {
            thoughtTimer = null;
            const batch = [...pendingThoughts].filter(node => node.isConnected);
            pendingThoughts.clear();
            if (batch.length) processAllThinkingSections(batch);
        }, 150);
    }

    function stopLegacyThinking() {
        clearTimeout(thoughtTimer);
        thoughtTimer = null;
        pendingThoughts.clear();
        document.removeEventListener('click', onThinkClickCapture, true);
        _thinkClickBound = false;
    }
    function stopThinking() {
        stopLegacyThinking();
        thinkPreview.stop();
        removeThinkCssStyle();
        cleanupThinkState();
    }
    runtime.register({
        id: 'thinking',
        init() { cleanupThinkState(); reapplyThinkingSections(); },
        onSettingsChange(has) {
            if (has(STORAGE_SIMULATE_CLICK_THINKING)) cleanupThinkState();
            if (has(STORAGE_AUTO_COLLAPSE_THINKING, STORAGE_SIMULATE_CLICK_THINKING,
                STORAGE_THINK_DISPLAY, STORAGE_THINK_PREVIEW_HEIGHT, STORAGE_THINK_PREVIEW_MIN)) reapplyThinkingSections();
        },
        onMutation({ records, added }) {
            if (thinkDisplayMode !== 'legacy') {
                thinkPreview.onMutation(records, added);
                return;
            }
            if (!autoCollapseThinking) return;
            for (const record of records) {
                const target = record.type === 'characterData' ? record.target.parentElement : record.target;
                const bar = target?.closest(THINK_TITLE_SELECTOR);
                if (bar && isThinkTitleBar(bar)) queueThought(findThinkContent(bar));
            }
            for (const node of added) {
                if (node.matches('.ds-think-content')) queueThought(node);
                if (node.childElementCount) node.querySelectorAll('.ds-think-content').forEach(queueThought);
            }
        },
        destroy: stopThinking,
    });
