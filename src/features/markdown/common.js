    function createMdCommon() {
        // ---------- 选择器（取真实页面实测结构） ----------
        const SEL = {
            MESSAGE: '.ds-message',
            AI_CONTENT: '.ds-markdown',              // AI 答案根；用户消息不含此元素 → 角色判据
            THINK_CONTENT: '.ds-think-content',      // 思考过程正文（语义类名）
            COLLAPSIBLE: '.ds-collapsible-text',     // 用户文本容器（语义类名）
            CODE_BLOCK: '.md-code-block',
            CODE_BANNER: '.md-code-block-banner-wrap', // 语言文案所在（"语言\n复制\n下载\n展开"）
            KATEX_DISPLAY: '.katex-display',
            KATEX: '.katex',
            SCROLL_AREA: '.ds-scroll-area',          // 表格外层滚动壳，需脱壳
            VIRTUAL_LIST: '.ds-virtual-list-items',        // 虚拟列表容器（存在即说明对话被虚拟化）
            VIRTUAL_ITEM: '[data-virtual-list-item-key]',  // 虚拟列表项（消息的稳定键来源）
        };
        const ATTR = {
            NODE: 'data-ds-md-node',   // 节点类型标记（同时作为"自有属性"参与 stripNoise 保护判定）
            LEVEL: 'data-ds-md-level',
            SECTION: 'data-ds-md-section', // question | answer —— 模板装饰的定位锚点
            LANG: 'data-ds-md-lang',
            TEX: 'data-ds-md-tex',
            MATH: 'data-ds-md-math',
        };
        const OWN_ATTR_PREFIX = 'data-ds-md-';

        // ---------- 基础工具 ----------
        const isEl = (n) => !!n && n.nodeType === Node.ELEMENT_NODE;
        const tag = (n) => (isEl(n) ? String(n.tagName || '').toLowerCase() : '');
        const isInside = (el, tags) => { const set = new Set(tags.map(t => t.toLowerCase())); let p = el.parentElement; while (p) { if (set.has(tag(p))) return true; p = p.parentElement; } return false; };
        const headingLevel = (t) => { const m = /^h([1-6])$/.exec(t); return m ? Number(m[1]) : 0; };
        // ---------- 选择模式 ----------
        // 勾选态：复选框注入 + 控制条 + 选中高亮。
        const CLS = {
            ACTIVE: 'ds-md-selection-active',
            SCANNING: 'ds-md-selection-scanning',
            CB_WRAP: 'ds-md-cb-wrap',
            CB_USER: 'ds-md-cb-user',
            CB_AI: 'ds-md-cb-ai',
            CB: 'ds-md-checkbox',
            SELECTED: 'ds-md-msg-selected',
            SEL_USER: 'ds-md-msg-user',
            SEL_AI: 'ds-md-msg-ai',
            CONTROLS: 'ds-md-controls',
            SELECT_ALL: 'ds-md-select-all',
            SELECT_USER: 'ds-md-select-user',
            SELECT_AI: 'ds-md-select-ai',
            EXPORT_SEL: 'ds-md-export-selected',
            CANCEL: 'ds-md-cancel-sel',
            HINT: 'ds-md-sel-hint',
            MODAL: 'ds-md-modal',
            DIALOG: 'ds-md-dialog',
            STEP_CONTENT: 'ds-md-step-content',
            STEP_TEMPLATE: 'ds-md-step-template',
            FMT_BTN: 'ds-md-fmt-btn',
            TPL_CARD: 'ds-md-template-card',
            REMEMBER: 'ds-md-remember',
            BACK: 'ds-md-back',
            ACTIONS: 'ds-md-dlg-actions',
            CANCEL_DLG: 'ds-md-dlg-cancel',
            TITLE: 'ds-md-dlg-title',
            SUB: 'ds-md-dlg-sub',
        };

        return { SEL, ATTR, OWN_ATTR_PREFIX, CLS, isEl, tag, isInside, headingLevel };
    }
