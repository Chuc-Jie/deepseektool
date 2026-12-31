// ==UserScript==
// @name         DeepSeek 功能增强工具箱
// @namespace    https://github.com/Chuc-Jie/deepseektool
// @version      5.11.0
// @description  为 DeepSeek 对话页提供统一控制面板：代码块折叠与外观、代码块导出为图片（8 项样式可调）、表格放大与列宽自适应、长表表头跟随与 PNG/CSV/Markdown 导出（列宽方式 / 表格宽度 / 溢出策略 / 表头对齐可调）、对话导出为 Markdown / JSON（勾选 + 9 套模板）、AI 思考预览与折叠、可选后台回复完成提醒、对话文件夹分组、宽屏模式（滑轨或聊天区两侧拖动调宽）与 Ctrl+Enter 发送。设置即时生效、无需刷新。
// @tag          工具
// @tag          优化
// @tag          DeepSeek
// @author       友野YouyEr
// @icon         https://fe-static.deepseek.com/chat/favicon.svg
// @match        https://chat.deepseek.com/*
// @match        https://www.deepseek.com/*
// @match        https://deepseek.com/*
// @grant        GM_notification
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @require      https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js
// @run-at       document-end
// @license      MIT
// ==/UserScript==

(function() {
    'use strict';

    // ==================== 存储键与全局变量 ====================
    const STORAGE_FOLD_THRESHOLD = 'deepseek_fold_threshold';
    const STORAGE_PREVIEW_LINES = 'deepseek_fold_preview_lines';
    const STORAGE_TABLE_BUTTONS_ENABLED = 'deepseek_table_buttons_enabled';
    const STORAGE_TABLE_BUTTONS_ALWAYS = 'deepseek_table_buttons_always';  // 导出按钮恒定显示（默认关）
    const STORAGE_AUTO_COLLAPSE_THINKING = 'deepseek_auto_collapse_thinking';
    const STORAGE_SIMULATE_CLICK_THINKING = 'deepseek_simulate_click_thinking';
    const STORAGE_TABLE_THEME_MODE = 'deepseek_table_theme_mode';
    const STORAGE_TABLE_HEAD_ALIGN = 'deepseek_table_head_align';   // 表头对齐：auto（跟随内容）/ center
    const STORAGE_TABLE_WIDTH_ALGO = 'deepseek_table_width_algo';   // 列宽算法：smart / equal
    const STORAGE_TABLE_FILL = 'deepseek_table_fill';               // 铺满整行 / 内容紧凑
    const STORAGE_TABLE_OVERFLOW = 'deepseek_table_overflow';       // 列过多时：scroll / squeeze
    const LEGACY_TABLE_WIDTH_MODE = 'deepseek_table_width_mode';    // 旧键：只做一次性迁移，之后不再读取
    const STORAGE_WIDE_SCREEN = 'deepseek_wide_screen';
    const STORAGE_WIDE_LEVEL = 'deepseek_wide_screen_level';        // 旧键：三档枚举，只做一次性迁移，之后不再读取
    const STORAGE_WIDE_WIDTH = 'deepseek_wide_screen_width';        // 宽屏宽度（px，连续值，默认 1000）
    // 宽屏宽度：以「官方默认 840px」为基线，滑轨从 840（等于不改）到 1320 连续可调。
    // 数值是**绝对上限**，可用宽度不足时会被 100% 封顶（窄窗口下两端观感差别很小）。
    const WIDE_WIDTH_MIN = 840;
    const WIDE_WIDTH_MAX = 1320;
    const WIDE_WIDTH_STEP = 20;
    const WIDE_WIDTH_DEFAULT = 1000;
    // 旧三档 → 新 px：标准 1000 / 较宽 1160 / 最宽 1320，仅供 loadSettings 一次性迁移使用
    const LEGACY_WIDE_LEVEL_PX = { standard: 1000, wide: 1160, wider: 1320 };
    const STORAGE_FOLDER_MANAGER = 'deepseek_folder_manager_enabled';   // 对话文件夹管理总开关（默认关）
    const STORAGE_FOLDER_DATA = 'deepseek_folder_manager_data_v2';      // 文件夹+归属数据（新键，不与旧独立脚本互相干扰）
    const STORAGE_CTRL_ENTER = 'deepseek_ctrl_enter';                   // 发送快捷键：Ctrl+Enter（默认关）
    const STORAGE_PIN_COLLAPSED = 'deepseek_pin_group_collapsed';       // 原生「置顶」分组折叠态（默认展开）
    const STORAGE_PIN_COLLAPSIBLE = 'deepseek_pin_group_collapsible';   // 原生「置顶」分组折叠能力开关（默认关，opt-in）
    const STORAGE_CODE_BG = 'deepseek_code_bg_enhance';                 // 代码块背景加深（默认开）
    const STORAGE_CODE_BG_LEVEL = 'deepseek_code_bg_level';             // 加深强度档位：light / medium / strong
    const STORAGE_TABLE_EXPORT_ROUNDED = 'deepseek_table_export_rounded'; // PNG 导出表格四角圆角（默认开）
    const STORAGE_MD_EXPORT_ENABLED = 'deepseek_md_export_enabled';       // 对话导出总开关（Markdown / JSON，默认开）
    const STORAGE_CODE_EXPORT_ENABLED = 'deepseek_code_export_enabled';   // 代码块「导出为图片」按钮总开关（默认开）
    const STORAGE_CODE_IMAGE_PREFS = 'deepseek_code_image_prefs';         // 代码块导图样式偏好（JSON，记住上次选择）
    // 说明：v4.12 起「含思考过程 / 仅导出 AI 回答」不再作为设置项，改为在导出弹窗里每次询问。
    // 因此**不得**再把旧键 deepseek_md_export_reasoning / _answer_only 读作默认值 ——
    // 那会形成一个「用户在设置里看不见、也关不掉」的隐形开关（曾导致「全选后只导出回答」的事故）。
    const STORAGE_MD_EXPORT_PREFS = 'deepseek_md_export_prefs';             // 弹窗「记住我的选择」落库（JSON）
    const STORAGE_MD_EXPORT_APPEND_DATE = 'deepseek_md_export_append_date'; // 文件名附加日期（默认开，避免重名覆盖）
    const LEGACY_MD_KEYS = ['deepseek_md_export_reasoning', 'deepseek_md_export_answer_only'];

    // 启动、跨页同步和本页写入都通过设置定义更新内存镜像。
    let foldThreshold;
    let previewLines;
    let enablePreviewLines;
    let tableButtonsEnabled;
    let tableButtonsAlways;
    const STORAGE_THINK_DISPLAY = 'deepseek_think_display_mode';
    const STORAGE_THINK_PREVIEW_HEIGHT = 'deepseek_think_preview_height';
    const STORAGE_THINK_PREVIEW_MIN = 'deepseek_think_preview_min';
    const STORAGE_TABLE_KEEP_CITATIONS = 'deepseek_export_keep_cites';
    const STORAGE_NOTIFY_DONE = 'deepseek_notify_done';
    let thinkDisplayMode;
    let thinkPreviewHeight;
    let thinkPreviewMin;
    let tableKeepCitations;
    let notifyOnDone;
    let autoCollapseThinking;
    let simulateClickThinking;
    let tableThemeMode;
    let tableHeadAlign;
    let tableWidthAlgo;
    let tableFill;
    let tableOverflow;
    let wideScreen;
    let wideScreenWidth;
    let folderManagerEnabled;
    let ctrlEnterEnabled;
    let pinGroupCollapsible;
    let codeBgEnhance;
    let codeBgLevel;
    let tableExportRounded;
    let mdExportEnabled;
    let mdExportAppendDate;
    let codeExportEnabled;
    let codeImagePrefs;

    // 宽屏宽度归一：夹到 [840, 1320] 并对齐 20px 网格 —— 滑轨只能落在网格上，
    // 而旧值可能是任意整数（或迁移前的档位 px）。四舍五入而非截断，脏值不会单向漂移。
    function normalizeWideWidth(value) {
        const n = Number(value);
        if (!isFinite(n)) return WIDE_WIDTH_DEFAULT;
        const clamped = Math.min(WIDE_WIDTH_MAX, Math.max(WIDE_WIDTH_MIN, n));
        const steps = Math.round((clamped - WIDE_WIDTH_MIN) / WIDE_WIDTH_STEP);
        return Math.min(WIDE_WIDTH_MAX, WIDE_WIDTH_MIN + steps * WIDE_WIDTH_STEP);
    }

    // 默认值同时用于首次读取和恢复默认。文件夹数据和置顶展开状态不参与重置。
    const settings = new Map([
        [STORAGE_FOLD_THRESHOLD, { fallback: 20, assign(value) { foldThreshold = value; } }],
        [STORAGE_PREVIEW_LINES, { fallback: 0, assign(value) { previewLines = value; enablePreviewLines = value > 0; } }],
        [STORAGE_TABLE_BUTTONS_ENABLED, { fallback: true, assign(value) { tableButtonsEnabled = value; } }],
        [STORAGE_TABLE_BUTTONS_ALWAYS, { fallback: false, assign(value) { tableButtonsAlways = value; } }],
        [STORAGE_THINK_DISPLAY, { fallback: 'legacy', assign(value) { thinkDisplayMode = value; }, allowed: ['legacy', 'preview', 'title', 'native'] }],
        [STORAGE_THINK_PREVIEW_HEIGHT, { fallback: 200, assign(value) { thinkPreviewHeight = value; }, normalize: n => Number.isFinite(n) ? Math.max(80, Math.min(500, Math.round(n))) : undefined }],
        [STORAGE_THINK_PREVIEW_MIN, { fallback: 300, assign(value) { thinkPreviewMin = value; }, normalize: n => Number.isFinite(n) ? Math.max(0, Math.round(n)) : undefined }],
        [STORAGE_TABLE_KEEP_CITATIONS, { fallback: true, assign(value) { tableKeepCitations = value !== false; } }],
        [STORAGE_NOTIFY_DONE, { fallback: false, assign(value) { notifyOnDone = value === true; } }],
        [STORAGE_AUTO_COLLAPSE_THINKING, { fallback: true, assign(value) { autoCollapseThinking = value; } }],
        [STORAGE_SIMULATE_CLICK_THINKING, { fallback: true, assign(value) { simulateClickThinking = value; } }],
        [STORAGE_TABLE_THEME_MODE, { fallback: 'auto', assign(value) { tableThemeMode = value; }, allowed: ['auto', 'dual'] }],
        [STORAGE_TABLE_HEAD_ALIGN, { fallback: 'auto', assign(value) { tableHeadAlign = value; }, allowed: ['auto', 'center'] }],
        [STORAGE_TABLE_WIDTH_ALGO, { fallback: 'smart', assign(value) { tableWidthAlgo = value; }, allowed: ['smart', 'equal'] }],
        [STORAGE_TABLE_FILL, { fallback: 'fill', assign(value) { tableFill = value; }, allowed: ['fill', 'compact'] }],
        [STORAGE_TABLE_OVERFLOW, { fallback: 'scroll', assign(value) { tableOverflow = value; }, allowed: ['scroll', 'squeeze'] }],
        [STORAGE_WIDE_SCREEN, { fallback: false, assign(value) { wideScreen = value; } }],
        [STORAGE_WIDE_WIDTH, { fallback: WIDE_WIDTH_DEFAULT, assign(value) { wideScreenWidth = value; }, normalize: normalizeWideWidth }],
        [STORAGE_FOLDER_MANAGER, { fallback: false, assign(value) { folderManagerEnabled = value; } }],
        [STORAGE_CTRL_ENTER, { fallback: false, assign(value) { ctrlEnterEnabled = value; } }],
        [STORAGE_PIN_COLLAPSIBLE, { fallback: false, assign(value) { pinGroupCollapsible = value; } }],
        [STORAGE_CODE_BG, { fallback: true, assign(value) { codeBgEnhance = value; } }],
        [STORAGE_CODE_BG_LEVEL, { fallback: 'light', assign(value) { codeBgLevel = value; }, allowed: ['light', 'medium', 'strong'] }],
        [STORAGE_TABLE_EXPORT_ROUNDED, { fallback: true, assign(value) { tableExportRounded = value; } }],
        [STORAGE_MD_EXPORT_ENABLED, { fallback: true, assign(value) { mdExportEnabled = value; } }],
        [STORAGE_MD_EXPORT_APPEND_DATE, { fallback: true, assign(value) { mdExportAppendDate = value; } }],
        [STORAGE_CODE_EXPORT_ENABLED, { fallback: true, assign(value) { codeExportEnabled = value; } }],
        [STORAGE_CODE_IMAGE_PREFS, { fallback: null, assign(value) { codeImagePrefs = value; } }],
    ]);

    function normalizeSetting(def, value) {
        if (def.allowed && !def.allowed.includes(value)) return def.fallback;
        return def.normalize ? def.normalize(value) ?? def.fallback : value;
    }

    function loadSettings(keys = settings.keys()) {
        for (const key of keys) {
            const def = settings.get(key);
            if (!def) continue;
            const migrate = key === STORAGE_TABLE_WIDTH_ALGO || key === STORAGE_WIDE_WIDTH;
            const saved = GM_getValue(key, migrate ? null : def.fallback);
            let value = saved;
            if (key === STORAGE_TABLE_WIDTH_ALGO && !def.allowed.includes(saved)) {
                value = GM_getValue(LEGACY_TABLE_WIDTH_MODE, null) === 'equal' ? 'equal' : def.fallback;
            } else if (key === STORAGE_WIDE_WIDTH && !Number.isFinite(saved)) {
                value = LEGACY_WIDE_LEVEL_PX[GM_getValue(STORAGE_WIDE_LEVEL, '')] || def.fallback;
            } else if (key === STORAGE_THINK_DISPLAY && saved === 'hidden') {
                value = 'title';
            }
            const normalized = normalizeSetting(def, value);
            def.assign(normalized);
            if ((migrate && normalized !== saved) || (def.allowed && normalized !== value)) {
                GM_setValue(key, normalized);
            }
        }
    }

    loadSettings();

    // 功能只声明自身需要的钩子。先注册，待所有模块就绪后再按顺序启动。
    function createRuntime() {
        const features = new Map();
        let active = null;
        function register(feature) {
            if (active || !feature.id || features.has(feature.id)) {
                throw new Error(`无效或重复注册：${feature.id}`);
            }
            features.set(feature.id, feature);
        }
        function call(feature, hook, arg) {
            try {
                const result = feature[hook]?.(arg);
                result?.catch?.(error => console.error(`[DS Toolbox] ${feature.id}.${hook}`, error));
            }
            catch (error) { console.error(`[DS Toolbox] ${feature.id}.${hook}`, error); }
        }
        function dispatch(hook, arg) {
            if (!active) return;
            for (const feature of features.values()) call(feature, hook, arg);
        }
        function start() {
            if (active) return;
            active = new AbortController();
            dispatch('init', active.signal);
        }
        function stop() {
            if (!active) return;
            active.abort();
            active = null;
            for (const feature of [...features.values()].reverse()) call(feature, 'destroy');
        }
        return { register, start, stop, dispatch };
    }
    const runtime = createRuntime();

    // 来源由构建闭包提供，页面标记只用于检测另一个实例。
    const IS_EXTENSION_INSTANCE = typeof DS_EXTENSION_BUILD !== 'undefined' && DS_EXTENSION_BUILD === true;
    const runtimeFlags = document.documentElement.dataset;
    const RUNTIME_CONFLICT = IS_EXTENSION_INSTANCE
        ? runtimeFlags.dsRuntime === 'userscript'
        : runtimeFlags.dsExtension === '1';
    if (IS_EXTENSION_INSTANCE) runtimeFlags.dsExtension = '1';
    else runtimeFlags.dsRuntime = 'userscript';

    const btnTextFold = '折叠';
    const btnTextUnfold = '展开';

    // ==================== SVG 图标 (代码块折叠) ====================
    const ICON_CHEVRON_DOWN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="20" height="20" fill="currentColor"><path d="M297.4 470.6C309.9 483.1 330.2 483.1 342.7 470.6L534.7 278.6C547.2 266.1 547.2 245.8 534.7 233.3C522.2 220.8 501.9 220.8 489.4 233.3L320 402.7L150.6 233.4C138.1 220.9 117.8 220.9 105.3 233.4C92.8 245.9 92.8 266.2 105.3 278.7L297.3 470.7z"/></svg>`;
    const ICON_CHEVRON_UP = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="20" height="20" fill="currentColor"><path d="M297.4 169.4C309.9 156.9 330.2 156.9 342.7 169.4L534.7 361.4C547.2 373.9 547.2 394.2 534.7 406.7C522.2 419.2 501.9 419.2 489.4 406.7L320 237.3L150.6 406.6C138.1 419.1 117.8 419.1 105.3 406.6C92.8 394.1 92.8 373.8 105.3 361.3L297.3 169.3z"/></svg>`;
    // 「导出为图片」按钮图标（内联 SVG，fill=currentColor 以随按钮文字色；与折叠按钮同为 20px）
    const ICON_EXPORT_IMAGE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M19,19H5V5H19M19,3H5A2,2 0 0,0 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V5A2,2 0 0,0 19,3M13.96,12.29L11.21,15.83L9.25,13.47L6.5,17H17.5L13.96,12.29Z"/></svg>`;

    // ==================== 通用 Toast ====================
    function showToast(message, duration = 2000) {
        const existingToast = document.getElementById('ds-fold-toast');
        if (existingToast) existingToast.remove();
        const toast = document.createElement('div');
        toast.id = 'ds-fold-toast';
        toast.textContent = message;
        toast.style.cssText = `
            position: fixed; bottom: 30px; left: 50%; transform: translateX(-50%);
            background: rgba(0,0,0,0.8); backdrop-filter: blur(8px); color: white;
            padding: 10px 20px; border-radius: 8px; font-size: 14px;
            font-family: system-ui, -apple-system, sans-serif; z-index: 10001;
            opacity: 0; transition: opacity 0.2s; pointer-events: none;
            max-width: min(560px, calc(100vw - 32px)); white-space: normal;
            text-align: center; line-height: 1.5;
            box-shadow: 0 2px 8px rgba(0,0,0,0.2);
        `;
        document.body.appendChild(toast);
        setTimeout(() => toast.style.opacity = '1', 10);
        setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => toast.remove(), 200); }, duration);
    }

    // ==================== 发送快捷键：Ctrl+Enter 发送 / Enter 换行（可开关，默认关） ====================
    // 来自社区 PR（wha4up）并在 v4.7.0 复核。DeepSeek 原生为“Enter 发送、Shift+Enter 换行”；
    // 开启后：纯 Enter → stopPropagation 让官方改用“仅换行”；Ctrl/Cmd+Enter → 以不带修饰的 Enter 事件
    // 再次触发，让官方按 Enter(发送/换行)处理，从而在打字区按【Ctrl+Enter】等效发送。
    function createShortcut(target) {
        let enabled = false;
        function setEnabled(next) {
            if (enabled === next) return;
            enabled = next;
            if (enabled) target.addEventListener('keydown', onKey, true);
            else target.removeEventListener('keydown', onKey, true);
        }
        let forwarded = null;
        function onKey(e) {
            if (e === forwarded || e.target?.tagName !== 'TEXTAREA' || e.key !== 'Enter') return;
            if (e.isComposing || e.keyCode === 229) return;
            if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                e.stopPropagation();
                forwarded = new KeyboardEvent('keydown', {
                    key: 'Enter', code: 'Enter', keyCode: 13, which: 13,
                    bubbles: true, cancelable: true, composed: true,
                    ctrlKey: false, metaKey: false, shiftKey: false,
                });
                try { e.target.dispatchEvent(forwarded); } finally { forwarded = null; }
            } else if (!e.shiftKey) e.stopPropagation();
        }
        return { setEnabled };
    }
    const shortcut = createShortcut(document);
    runtime.register({
        id: 'shortcut',
        init() { shortcut.setEnabled(ctrlEnterEnabled); },
        onSettingsChange(has) { if (has(STORAGE_CTRL_ENTER)) shortcut.setEnabled(ctrlEnterEnabled); },
        destroy() { shortcut.setEnabled(false); },
    });

    runtime.register({
        id: 'settings',
        onExternalSettingsChange(changed) {
            if (!document.getElementById('ds-control-panel-overlay')) return;
            for (const key of changed) {
                if (key !== STORAGE_CODE_IMAGE_PREFS && settings.has(key)) { openControlPanel(); return; }
            }
        },
    });

    // ==================== 统一控制面板 ====================
    function openControlPanel() {
        let renderWideWidth;
        // 手动重开时取消上次重置安排的重建，避免替换正在操作的新面板。
        clearTimeout(openControlPanel._reopenTimer);
        const isExtensionRuntime = typeof IS_EXTENSION_INSTANCE !== 'undefined' && IS_EXTENSION_INSTANCE;
        const existingOverlay = document.getElementById('ds-control-panel-overlay');
        if (existingOverlay) existingOverlay.remove();
        _panelDepWatchers.length = 0;

        const overlay = document.createElement('div');
        overlay.id = 'ds-control-panel-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-label', 'DeepSeekTool 设置');

        const panel = document.createElement('div');
        panel.className = 'ds-panel';

        const closeOverlay = () => {
            if (document.getElementById(overlay.id) !== overlay) return;
            overlay.remove();
            _panelDepWatchers.length = 0;
            runtime.dispatch('onPanelVisibilityChange', false);
        };

        /* ===== 左侧导航 ===== */
        const sidebar = document.createElement('aside');
        sidebar.className = 'ds-p-sidebar';

        // 分区标题、图标及控件由下方 sections 统一注册。

        // 面板图标：内联 MDI path（Apache-2.0，见 THIRD_PARTY_NOTICES.md），
        // 生成本地矢量遮罩，颜色直接继承当前主题。
        const MDI_ICON_BODIES = {
            "brain": "<path fill=\"currentColor\" d=\"M21.33 12.91c.09 1.55-.62 3.04-1.89 3.95l.77 1.49c.23.45.26.98.06 1.45c-.19.47-.58.84-1.06 1l-.79.25a1.69 1.69 0 0 1-1.86-.55L14.44 18c-.89-.15-1.73-.53-2.44-1.1c-.5.15-1 .23-1.5.23c-.88 0-1.76-.27-2.5-.79c-.53.16-1.07.23-1.62.22c-.79.01-1.57-.15-2.3-.45a4.1 4.1 0 0 1-2.43-3.61c-.08-.72.04-1.45.35-2.11c-.29-.75-.32-1.57-.07-2.33C2.3 7.11 3 6.32 3.87 5.82c.58-1.69 2.21-2.82 4-2.7c1.6-1.5 4.05-1.66 5.83-.37c.42-.11.86-.17 1.3-.17c1.36-.03 2.65.57 3.5 1.64c2.04.53 3.5 2.35 3.58 4.47c.05 1.11-.25 2.2-.86 3.13c.07.36.11.72.11 1.09m-5-1.41c.57.07 1.02.5 1.02 1.07a1 1 0 0 1-1 1h-.63c-.32.9-.88 1.69-1.62 2.29c.25.09.51.14.77.21c5.13-.07 4.53-3.2 4.53-3.25a2.59 2.59 0 0 0-2.69-2.49a1 1 0 0 1-1-1a1 1 0 0 1 1-1c1.23.03 2.41.49 3.33 1.3c.05-.29.08-.59.08-.89c-.06-1.24-.62-2.32-2.87-2.53c-1.25-2.96-4.4-1.32-4.4-.4c-.03.23.21.72.25.75a1 1 0 0 1 1 1c0 .55-.45 1-1 1c-.53-.02-1.03-.22-1.43-.56c-.48.31-1.03.5-1.6.56c-.57.05-1.04-.35-1.07-.9a.97.97 0 0 1 .88-1.1c.16-.02.94-.14.94-.77c0-.66.25-1.29.68-1.79c-.92-.25-1.91.08-2.91 1.29C6.75 5 6 5.25 5.45 7.2C4.5 7.67 4 8 3.78 9c1.08-.22 2.19-.13 3.22.25c.5.19.78.75.59 1.29c-.19.52-.77.78-1.29.59c-.73-.32-1.55-.34-2.3-.06c-.32.27-.32.83-.32 1.27c0 .74.37 1.43 1 1.83c.53.27 1.12.41 1.71.4q-.225-.39-.39-.81a1.038 1.038 0 0 1 1.96-.68c.4 1.14 1.42 1.92 2.62 2.05c1.37-.07 2.59-.88 3.19-2.13c.23-1.38 1.34-1.5 2.56-1.5m2 7.47l-.62-1.3l-.71.16l1 1.25zm-4.65-8.61a1 1 0 0 0-.91-1.03c-.71-.04-1.4.2-1.93.67c-.57.58-.87 1.38-.84 2.19a1 1 0 0 0 1 1c.57 0 1-.45 1-1c0-.27.07-.54.23-.76c.12-.1.27-.15.43-.15c.55.03 1.02-.38 1.02-.92\"/>",
            "code-tags": "<path fill=\"currentColor\" d=\"m14.6 16.6l4.6-4.6l-4.6-4.6L16 6l6 6l-6 6zm-5.2 0L4.8 12l4.6-4.6L8 6l-6 6l6 6z\"/>",
            "folder-outline": "<path fill=\"currentColor\" d=\"M20 18H4V8h16m0-2h-8l-2-2H4c-1.11 0-2 .89-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2\"/>",
            "format-color-fill": "<path fill=\"currentColor\" d=\"M19 11.5s-2 2.17-2 3.5a2 2 0 0 0 2 2a2 2 0 0 0 2-2c0-1.33-2-3.5-2-3.5M5.21 10L10 5.21L14.79 10m1.77-1.06L7.62 0L6.21 1.41l2.38 2.38l-5.15 5.15c-.59.56-.59 1.53 0 2.12l5.5 5.5c.29.29.68.44 1.06.44s.77-.15 1.06-.44l5.5-5.5c.59-.59.59-1.56 0-2.12\"/>",
            "help-circle-outline": "<path fill=\"currentColor\" d=\"M11 18h2v-2h-2zm1-16A10 10 0 0 0 2 12a10 10 0 0 0 10 10a10 10 0 0 0 10-10A10 10 0 0 0 12 2m0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8s8 3.59 8 8s-3.59 8-8 8m0-14a4 4 0 0 0-4 4h2a2 2 0 0 1 2-2a2 2 0 0 1 2 2c0 2-3 1.75-3 5h2c0-2.25 3-2.5 3-5a4 4 0 0 0-4-4\"/>",
            "image-multiple-outline": "<path fill=\"currentColor\" d=\"M21 17H7V3h14m0-2H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V3a2 2 0 0 0-2-2M3 5H1v16a2 2 0 0 0 2 2h16v-2H3m12.96-10.71l-2.75 3.54l-1.96-2.36L8.5 15h11z\"/>",
            "information-outline": "<path fill=\"currentColor\" d=\"M11 9h2V7h-2m1 13c-4.41 0-8-3.59-8-8s3.59-8 8-8s8 3.59 8 8s-3.59 8-8 8m0-18A10 10 0 0 0 2 12a10 10 0 0 0 10 10a10 10 0 0 0 10-10A10 10 0 0 0 12 2m-1 15h2v-6h-2z\"/>",
            "language-markdown": "<path fill=\"currentColor\" d=\"M20.56 18H3.44C2.65 18 2 17.37 2 16.59V7.41C2 6.63 2.65 6 3.44 6h17.12c.79 0 1.44.63 1.44 1.41v9.18c0 .78-.65 1.41-1.44 1.41M6.81 15.19v-3.66l1.92 2.35l1.92-2.35v3.66h1.93V8.81h-1.93l-1.92 2.35l-1.92-2.35H4.89v6.38zM19.69 12h-1.92V8.81h-1.92V12h-1.93l2.89 3.28z\"/>",
            "monitor": "<path fill=\"currentColor\" d=\"M21 16H3V4h18m0-2H3c-1.11 0-2 .89-2 2v12a2 2 0 0 0 2 2h7v2H8v2h8v-2h-2v-2h7a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2\"/>",
            "send": "<path fill=\"currentColor\" d=\"m2 21l21-9L2 3v7l15 2l-15 2z\"/>",
            "table-large": "<path fill=\"currentColor\" d=\"M4 3h16a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2m0 4v3h4V7zm6 0v3h4V7zm10 3V7h-4v3zM4 12v3h4v-3zm0 8h4v-3H4zm6-8v3h4v-3zm0 8h4v-3h-4zm10 0v-3h-4v3zm0-8h-4v3h4z\"/>",
            "cog": "<path fill=\"currentColor\" d=\"M12 15.5A3.5 3.5 0 0 1 8.5 12A3.5 3.5 0 0 1 12 8.5a3.5 3.5 0 0 1 3.5 3.5a3.5 3.5 0 0 1-3.5 3.5m7.43-2.53c.04-.32.07-.64.07-.97s-.03-.66-.07-1l2.11-1.63c.19-.15.24-.42.12-.64l-2-3.46c-.12-.22-.39-.31-.61-.22l-2.49 1c-.52-.39-1.06-.73-1.69-.98l-.37-2.65A.506.506 0 0 0 14 2h-4c-.25 0-.46.18-.5.42l-.37 2.65c-.63.25-1.17.59-1.69.98l-2.49-1c-.22-.09-.49 0-.61.22l-2 3.46c-.13.22-.07.49.12.64L4.57 11c-.04.34-.07.67-.07 1s.03.65.07.97l-2.11 1.66c-.19.15-.25.42-.12.64l2 3.46c.12.22.39.3.61.22l2.49-1.01c.52.4 1.06.74 1.69.99l.37 2.65c.04.24.25.42.5.42h4c.25 0 .46-.18.5-.42l.37-2.65c.63-.26 1.17-.59 1.69-.99l2.49 1.01c.22.08.49 0 .61-.22l2-3.46c.12-.22.07-.49-.12-.64z\"/>",
            "github": "<path fill=\"currentColor\" d=\"M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5c.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34c-.46-1.16-1.11-1.47-1.11-1.47c-.91-.62.07-.6.07-.6c1 .07 1.53 1.03 1.53 1.03c.87 1.52 2.34 1.07 2.91.83c.09-.65.35-1.09.63-1.34c-2.22-.25-4.55-1.11-4.55-4.92c0-1.11.38-2 1.03-2.71c-.1-.25-.45-1.29.1-2.64c0 0 .84-.27 2.75 1.02c.79-.22 1.65-.33 2.5-.33s1.71.11 2.5.33c1.91-1.29 2.75-1.02 2.75-1.02c.55 1.35.2 2.39.1 2.64c.65.71 1.03 1.6 1.03 2.71c0 3.82-2.34 4.66-4.57 4.91c.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2\"/>",
            "web": "<path fill=\"currentColor\" d=\"M16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2m-5.15 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8.03 8.03 0 0 1-4.33 3.56M14.34 14H9.66c-.1-.66-.16-1.32-.16-2s.06-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2M12 19.96c-.83-1.2-1.5-2.53-1.91-3.96h3.82c-.41 1.43-1.08 2.76-1.91 3.96M8 8H5.08A7.92 7.92 0 0 1 9.4 4.44C8.8 5.55 8.35 6.75 8 8m-2.92 8H8c.35 1.25.8 2.45 1.4 3.56A8 8 0 0 1 5.08 16m-.82-2C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2M12 4.03c.83 1.2 1.5 2.54 1.91 3.97h-3.82c.41-1.43 1.08-2.77 1.91-3.97M18.92 8h-2.95a15.7 15.7 0 0 0-1.38-3.56c1.84.63 3.37 1.9 4.33 3.56M12 2C6.47 2 2 6.5 2 12a10 10 0 0 0 10 10a10 10 0 0 0 10-10A10 10 0 0 0 12 2\"/>",
            "shield-check-outline": "<path fill=\"currentColor\" d=\"M21 11c0 5.55-3.84 10.74-9 12c-5.16-1.26-9-6.45-9-12V5l9-4l9 4zm-9 10c3.75-1 7-5.46 7-9.78V6.3l-7-3.12L5 6.3v4.92C5 15.54 8.25 20 12 21m-2-4l-4-4l1.41-1.41L10 14.17l6.59-6.59L18 9\"/>",
        };
        function mdiIconDataUrl(name, color) {
            const body = MDI_ICON_BODIES[name];
            if (!body) return '';
            const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" color="'
                + color + '" fill="' + color + '">' + body + '</svg>';
            return 'data:image/svg+xml,' + encodeURIComponent(svg);
        }
        function makeIconImg(name, cls) {
            const icon = document.createElement('span');
            icon.className = cls;
            icon.setAttribute('aria-hidden', 'true');
            icon.style.backgroundColor = 'currentColor';
            const mask = `url("${mdiIconDataUrl(name, 'black')}") center / contain no-repeat`;
            icon.style.webkitMask = mask;
            icon.style.mask = mask;
            return icon;
        }

        // 外链卡片（帮助/关于页）：整卡可点跳外链，target=_blank
        function createLinkCard(title, desc, href, iconName) {
            const a = document.createElement('a');
            a.className = 'ds-link-card';
            a.href = href;
            a.target = '_blank';
            a.rel = 'noopener';
            a.appendChild(makeIconImg(iconName, 'ds-link-card-ic'));
            const tx = document.createElement('span');
            tx.className = 'ds-link-card-tx';
            const t = document.createElement('span');
            t.className = 'ds-link-card-title';
            t.textContent = title;
            tx.appendChild(t);
            if (desc) {
                const d = document.createElement('span');
                d.className = 'ds-link-card-desc';
                d.textContent = desc;
                tx.appendChild(d);
            }
            a.appendChild(tx);
            return a;
        }
        function createLinkCardGrid(cards) {
            const g = document.createElement('div');
            g.className = 'ds-link-grid';
            cards.forEach(c => g.appendChild(c));
            return g;
        }

        const logo = document.createElement('div');
        logo.className = 'ds-p-logo';
        const logoIc = document.createElement('span');
        logoIc.className = 'ds-p-logo-ic';
        // 品牌标记：齿轮作为后景，官方鲸鱼完整保留为前景主体。
        // 鲸鱼 path 未做任何修改，仅缩放/平移；与扩展图标 / popup 头图同源。
        const BRAND_ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
            + '<defs><clipPath id="whaleClip"><rect x="0" y="0" width="35" height="26"/></clipPath></defs>'
            + '<g transform="rotate(-18 256 256)">'
            + '<path d="M60 256 A196 62 0 0 1 452 256" fill="none" stroke="#aebfff" stroke-width="12"/>'
            + '<rect x="243" y="168" width="26" height="32" rx="8" fill="#aebfff"/>'
            + '<rect x="46" y="243" width="32" height="26" rx="8" fill="#aebfff"/>'
            + '<rect x="105" y="197" width="24" height="30" rx="8" fill="#aebfff" transform="rotate(-45 117 212)"/>'
            + '<rect x="383" y="197" width="24" height="30" rx="8" fill="#aebfff" transform="rotate(45 395 212)"/>'
            + '</g>'
            + '<g transform="translate(112 149) scale(8.2)">'
            + '<g clip-path="url(#whaleClip)">'
            + '<path fill="#ffffff" d="M33.615 2.598c-.36-.176-.515.16-.726.33-.072.055-.132.127-.193.193-.526.562-1.14.93-1.943.887-1.174-.067-2.176.302-3.062 1.2-.188-1.107-.814-1.767-1.766-2.191-.498-.22-1.002-.441-1.35-.92-.244-.341-.31-.721-.433-1.096-.077-.226-.154-.457-.415-.496-.282-.044-.393.193-.504.391-.443.81-.614 1.702-.598 2.605.04 2.033.898 3.652 2.603 4.803.193.132.243.264.182.457-.116.397-.254.782-.376 1.179-.078.253-.194.308-.465.198-.936-.391-1.744-.97-2.458-1.669-1.213-1.173-2.31-2.467-3.676-3.48a16.254 16.254 0 0 0-.975-.668c-1.395-1.354.183-2.467.548-2.599.382-.138.133-.612-1.102-.606-1.234.005-2.364.42-3.803.97a4.34 4.34 0 0 1-.66.193 13.577 13.577 0 0 0-4.08-.143c-2.667.297-4.799 1.558-6.365 3.712C.116 8.436-.327 11.378.215 14.444c.57 3.233 2.22 5.91 4.755 8.002 2.63 2.17 5.658 3.233 9.113 3.03 2.098-.122 4.434-.403 7.07-2.633.664.33 1.362.463 2.518.562.892.083 1.75-.044 2.414-.182 1.04-.22.97-1.184.593-1.36-3.05-1.421-2.38-.843-2.99-1.311 1.55-1.834 3.918-5.093 4.648-9.531.072-.49.164-1.18.153-1.577-.006-.242.05-.336.326-.364a5.903 5.903 0 0 0 2.187-.672c1.977-1.08 2.774-2.853 2.962-4.978.028-.325-.006-.661-.35-.832ZM16.39 21.73c-2.956-2.324-4.39-3.089-4.982-3.056-.554.033-.454.667-.332 1.08.127.407.293.688.526 1.046.16.237.271.59-.161.854-.952.589-2.607-.198-2.685-.237-1.927-1.134-3.537-2.632-4.673-4.68-1.096-1.972-1.733-4.087-1.838-6.345-.028-.545.133-.738.676-.837A6.643 6.643 0 0 1 5.086 9.5c3.017.441 5.586 1.79 7.74 3.927 1.229 1.217 2.159 2.671 3.116 4.092 1.02 1.509 2.115 2.946 3.51 4.125.494.413.887.727 1.263.958-1.135.127-3.028.154-4.324-.87v-.002Zm1.417-9.114a.434.434 0 0 1 .587-.408c.06.022.117.055.16.105a.426.426 0 0 1 .122.303.434.434 0 0 1-.437.435.43.43 0 0 1-.432-.435Zm4.402 2.257c-.283.116-.565.215-.836.226-.421.022-.88-.149-1.13-.358-.387-.325-.664-.506-.78-1.073-.05-.242-.022-.617.022-.832.1-.463-.011-.76-.338-1.03-.265-.22-.603-.28-.974-.28a.8.8 0 0 1-.36-.11c-.155-.078-.283-.27-.161-.508.039-.077.227-.264.271-.297.504-.286 1.085-.193 1.623.022.498.204.875.578 1.417 1.107.553.639.653.815.968 1.295.25.374.476.76.632 1.2.094.275-.028.5-.354.638Z"/>'
            + '</g>'
            + '</g>'
            + '<g transform="rotate(-18 256 256)">'
            + '<path d="M60 256 A196 62 0 0 0 452 256" fill="none" stroke="#ffffff" stroke-width="14"/>'
            + '<rect x="243" y="312" width="26" height="32" rx="8" fill="#ffffff"/>'
            + '<rect x="434" y="243" width="32" height="26" rx="8" fill="#ffffff"/>'
            + '<rect x="105" y="285" width="24" height="30" rx="8" fill="#ffffff" transform="rotate(45 117 300)"/>'
            + '<rect x="383" y="285" width="24" height="30" rx="8" fill="#ffffff" transform="rotate(-45 395 300)"/>'
            + '</g>'
            + '</svg>';
        const brandImg = document.createElement('img');
        brandImg.className = 'ds-p-logo-ic-img';
        brandImg.alt = '';
        brandImg.draggable = false;
        brandImg.src = 'data:image/svg+xml,' + encodeURIComponent(BRAND_ICON_SVG);
        logoIc.appendChild(brandImg);
        const logoTx = document.createElement('div');
        logoTx.className = 'ds-p-logo-tx';
        logoTx.innerHTML = '<div class="ds-p-logo-t">设置</div><div class="ds-p-logo-s">DeepSeek 功能增强工具箱</div>';
        logo.appendChild(logoIc);
        logo.appendChild(logoTx);
        sidebar.appendChild(logo);

        function createNavButton(item) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'ds-p-nav';
            btn.dataset.target = item.key;

            const bd = document.createElement('span');
            bd.className = 'ds-p-nav-bd';
            bd.appendChild(makeIconImg(item.icon, 'ds-p-nav-ic'));
            const lab = document.createElement('span');
            lab.className = 'ds-p-nav-label';
            lab.textContent = item.label;
            bd.appendChild(lab);

            btn.appendChild(bd);
            btn.addEventListener('click', () => showPage(item.key));
            return btn;
        }
        panel.appendChild(sidebar);

        /* ===== 右侧主区 ===== */
        const main = document.createElement('div');
        main.className = 'ds-p-main';

        const topbar = document.createElement('div');
        topbar.className = 'ds-p-topbar';
        const closeX = document.createElement('button');
        closeX.type = 'button';
        closeX.className = 'ds-p-close';
        closeX.textContent = '✕';
        closeX.setAttribute('aria-label', '关闭设置');
        closeX.addEventListener('click', closeOverlay);
        topbar.appendChild(closeX);
        const scroll = document.createElement('div');
        scroll.className = 'ds-p-scroll';
        scroll.appendChild(topbar);

        /* ===== 分区定义（控件工厂返回完整行式 .ds-setting-item） ===== */
        // 关于页版本：扩展发行线独立（manifest.version），userscript 仍显示脚本版本。
        // 不硬编码扩展版本，避免每次发版漏改；userscript 环境读不到 chrome.runtime 时回退 5.11.0。
        const aboutVersion = (() => {
            if (isExtensionRuntime) {
                try {
                    const v = typeof chrome !== 'undefined' && chrome.runtime
                        && typeof chrome.runtime.getManifest === 'function'
                        ? chrome.runtime.getManifest().version
                        : '';
                    if (v) return v;
                } catch (e) { /* 忽略：回退到脚本版本 */ }
            }
            return '5.11.0';
        })();

        function createExportAction(label, description, action, onClick) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'ds-md-export-run';
            button.textContent = action;
            button.addEventListener('click', onClick);
            return createSettingRow(label, description, button);
        }

        // 数组顺序就是导航顺序；divider 在该分区前插入分隔线。
        const sections = [
            { key: 'fold', icon: 'code-tags', label: '代码块', sub: '折叠 · 外观 · 导出', build: () => [
                createNumberSetting('超过多少行自动折叠', '代码超过这个行数就自动收起；填 0 表示不自动折叠', '行', foldThreshold, value => {
                    if (!saveSetting(STORAGE_FOLD_THRESHOLD, value)) return;
                    showToast(value === 0 ? '已关闭自动折叠' : `超过 ${value} 行会自动折叠`);
                }),
                createNumberSetting('折叠后显示几行', '折叠后保留几行内容；填 0 表示完全隐藏', '行', previewLines, value => {
                    if (!saveSetting(STORAGE_PREVIEW_LINES, value)) return;
                    showToast(value === 0 ? '折叠内容已完全隐藏' : `折叠后保留 ${value} 行`);
                }),
                createToggleSetting('加深代码块背景', '浅色主题下把代码块底色加深一点，和页面区分更明显（深色主题不受影响）', codeBgEnhance, checked => {
                    if (!saveSetting(STORAGE_CODE_BG, checked)) return;
                    showToast(`代码块背景加深已${checked ? '开启' : '关闭'}`);
                }),
                createSelectSetting('加深强度', '选择底色加深的程度（只影响浅色主题）', [
                    { value: 'light', label: '轻微（#F3F4F6）' },
                    { value: 'medium', label: '中等（#EEF1F5）' },
                    { value: 'strong', label: '明显（#E9EDF2）' },
                ], codeBgLevel, value => {
                    if (!saveSetting(STORAGE_CODE_BG_LEVEL, value)) return;
                    showToast('代码块背景强度已更新');
                }, () => !codeBgEnhance),
                createToggleSetting('代码块导出为图片按钮', '在代码块右上角显示「导出」按钮，可以把代码另存为图片，或直接复制图片', codeExportEnabled, checked => {
                    if (!saveSetting(STORAGE_CODE_EXPORT_ENABLED, checked)) return;
                    showToast(`代码块导出按钮已${checked ? '开启' : '关闭'}`);
                }),
            ] },
            { key: 'table', icon: 'table-large', label: '表格优化导出', sub: '宽度修复 · 主题配色 · PNG / CSV / Markdown 导出', build: () => [
                createToggleSetting('表格导出按钮', '鼠标移到表格上时，显示导出按钮', tableButtonsEnabled, checked => {
                    if (!saveSetting(STORAGE_TABLE_BUTTONS_ENABLED, checked)) return;
                    showToast(`表格导出按钮已${checked ? '开启' : '关闭'}`);
                }),
                createToggleSetting('持续显示导出按钮', '不移动鼠标也一直显示按钮（需要先开启上一项）', tableButtonsAlways, checked => {
                    if (!saveSetting(STORAGE_TABLE_BUTTONS_ALWAYS, checked)) return;
                    showToast(`导出按钮已改为${checked ? '常显' : '悬停显示'}`);
                }, () => !tableButtonsEnabled),
                createSelectSetting('表格主题适配', '自动：浅色和深色主题都能用 · 双模式：分别针对浅色/深色优化', [
                    { value: 'auto', label: '自动适应' },
                    { value: 'dual', label: '双模式（浅色 / 深色）' },
                ], tableThemeMode, value => {
                    if (!saveSetting(STORAGE_TABLE_THEME_MODE, value)) return;
                    showToast(`表格主题已切换为${value === 'auto' ? '自动适应' : '双模式'}`);
                }),
                createSelectSetting('表头对齐', '跟随内容：保留表格原来的对齐方式 · 水平居中：所有表头文字居中', [
                    { value: 'auto', label: '跟随内容对齐' },
                    { value: 'center', label: '水平居中' },
                ], tableHeadAlign, value => {
                    if (!saveSetting(STORAGE_TABLE_HEAD_ALIGN, value)) return;
                    showToast(value === 'center' ? '表头已居中' : '表头跟随内容对齐');
                }),
                createSelectSetting('列宽方式', '智能：按内容多少分配宽度 · 均分：每列一样宽，看起来更整齐', [
                    { value: 'smart', label: '智能（推荐）' },
                    { value: 'equal', label: '均分列宽' },
                ], tableWidthAlgo, value => {
                    if (!saveSetting(STORAGE_TABLE_WIDTH_ALGO, value)) return;
                    showToast(value === 'smart'
                        ? '列宽已改为智能分配（「表格宽度 / 列过多时」重新生效）'
                        : '列宽已改为均分（「表格宽度 / 列过多时」暂不生效）');
                }),
                createSelectSetting('表格宽度', '铺满：占满整行 · 紧凑：内容少时表格自动收窄', [
                    { value: 'fill', label: '铺满整行' },
                    { value: 'compact', label: '内容紧凑' },
                ], tableFill, value => {
                    if (!saveSetting(STORAGE_TABLE_FILL, value)) return;
                    showToast(value === 'compact' ? '表格将随内容收窄' : '表格将铺满整行');
                }, () => tableWidthAlgo !== 'smart'),
                createSelectSetting('列过多时', '滚动：列太多时左右滑动查看 · 压缩：把列继续压窄，不出现滚动条', [
                    { value: 'scroll', label: '横向滚动' },
                    { value: 'squeeze', label: '压缩进容器' },
                ], tableOverflow, value => {
                    if (!saveSetting(STORAGE_TABLE_OVERFLOW, value)) return;
                    showToast(value === 'scroll' ? '列过多时将横向滚动' : '列过多时将压缩进容器');
                }, () => tableWidthAlgo !== 'smart'),
                createToggleSetting('导出保留引用角标', 'Markdown 和 CSV 保留角标与链接；PNG 始终隐藏角标', tableKeepCitations, checked => {
                    saveSetting(STORAGE_TABLE_KEEP_CITATIONS, checked);
                }),
                createToggleSetting('导出图片圆角', '导出的图片四角是圆角；关闭后为直角（只影响 PNG 图片）', tableExportRounded, checked => {
                    if (!saveSetting(STORAGE_TABLE_EXPORT_ROUNDED, checked)) return;
                    showToast(`导出图片圆角已${checked ? '开启' : '关闭'}`);
                }),
            ] },
            { key: 'mdexport', icon: 'language-markdown', label: '对话导出', sub: '勾选内容 → 选格式（Markdown / JSON）→ 导出 .md / .json', build: () => [
                createToggleSetting('启用对话导出', '开启后可以勾选消息导出；关闭后相关入口都会隐藏', mdExportEnabled, checked => {
                    if (!saveSetting(STORAGE_MD_EXPORT_ENABLED, checked)) return;
                    showToast(`对话导出已${checked ? '开启' : '关闭'}`);
                }),
                createToggleSetting('文件名附加日期', '在文件名后加上导出时间，避免多次导出重名', mdExportAppendDate, checked => {
                    if (!saveSetting(STORAGE_MD_EXPORT_APPEND_DATE, checked)) return;
                    showToast(checked ? '文件名将附加日期' : '文件名不带日期');
                }, () => !mdExportEnabled),
                createExportAction('选择内容并导出', '进入勾选模式：手动勾选想导出的消息，点「导出选中 (n)」后在弹窗里选择导出格式（Markdown / JSON），Markdown 再选内容模板', '开始选择', () => {
                    if (!mdExportEnabled) { showToast('请先开启「启用对话导出」'); return; }
                    closeOverlay();          // 关掉设置面板，让位给勾选态
                    runtime.dispatch('onConversationExport', { restart: true });
                }),
                createExportAction('已记住的导出偏好', '上次勾选「记住我的选择」后保存的内容选项与模板；清除后弹窗将回到默认值', '清除记忆', () => {
                    runtime.dispatch('onClearConversationExportPrefs');
                }),
            ] },
            { key: 'thinking', icon: 'brain', label: 'AI 思考显示', sub: '预览、标题或原生显示', build: () => [
                createSelectSetting('思考过程', '预览跟随新内容，向上滚动可暂停跟随。兼容模式沿用原有折叠设置。', [
                    { value: 'preview', label: '定高预览' },
                    { value: 'title', label: '只显示标题' },
                    { value: 'native', label: '跟随官网' },
                    { value: 'legacy', label: '兼容模式' },
                ], thinkDisplayMode, value => {
                    saveSetting(STORAGE_THINK_DISPLAY, value);
                }),
                createNumberSetting('预览最小高度', '不超过此高度不限制正文，填 0 表示始终使用预览', 'px', thinkPreviewMin, value => {
                    saveSetting(STORAGE_THINK_PREVIEW_MIN, value);
                }, { disabled: () => thinkDisplayMode !== 'preview' }),
                createNumberSetting('预览窗口最高高度', '可设置为 80–500 px', 'px', thinkPreviewHeight, value => {
                    saveSetting(STORAGE_THINK_PREVIEW_HEIGHT, value);
                }, { min: 80, max: 500, disabled: () => thinkDisplayMode !== 'preview' }),
                createToggleSetting('自动折叠思考区域', 'AI 思考时自动收起「思考过程」；点标题可以展开，展开后本次不会自动收起', autoCollapseThinking, checked => {
                    if (!saveSetting(STORAGE_AUTO_COLLAPSE_THINKING, checked)) return;
                    showToast(`自动折叠思考区域已${checked ? '开启' : '关闭'}${checked ? '' : '；已折叠的区域需手动展开'}`);
                }, () => thinkDisplayMode !== 'legacy'),
                createSettingNote('向上滚动时内容可能轻微跳动：这是 DeepSeek 页面加载更早消息时的正常现象，和本功能无关，目前无法消除。'),
                createToggleSetting('点击标题折叠', '开启后模拟点击标题来折叠，和官网交互一致；关闭后直接隐藏正文，点标题仍然可以展开', simulateClickThinking, checked => {
                    if (!saveSetting(STORAGE_SIMULATE_CLICK_THINKING, checked)) return;
                    showToast(`模拟点击折叠已${checked ? '开启' : '关闭'}`);
                }, () => thinkDisplayMode !== 'legacy' || !autoCollapseThinking),
            ] },
            { key: 'wide', icon: 'monitor', label: '宽屏模式', sub: '消息区加宽，宽度可调', build: () => [
                createToggleSetting('启用宽屏布局', '消息区扩展至全宽，减少左右留白', wideScreen, checked => {
                    if (checked && wideScreenWidth === WIDE_WIDTH_MIN) {
                        commitWideWidth(WIDE_WIDTH_DEFAULT);
                        renderWideWidth(wideScreenWidth);
                        return;
                    }
                    if (!saveSetting(STORAGE_WIDE_SCREEN, checked)) return;
                    showToast(`宽屏模式已${checked ? '开启' : '关闭'}`);
                }),
                createRangeSetting('宽屏宽度', '也可拖动聊天区两侧的短线；调至 840px 仍保持宽屏，双击短线关闭宽屏。实际宽度受窗口限制', {
                    min: WIDE_WIDTH_MIN, max: WIDE_WIDTH_MAX, step: WIDE_WIDTH_STEP, unit: 'px',
                    bindValue: render => { renderWideWidth = render; },
                }, wideScreenWidth, value => {
                    previewWideWidth(value, false);
                }, value => {
                    if (!commitWideWidth(value)) return;
                    overlay.querySelector('[data-page="wide"] input[type="checkbox"]').checked = wideScreen;
                    showToast(`宽屏宽度：${value}px`);
                }, () => !wideScreen),
            ] },
            { key: 'chat', icon: 'send', label: '聊天发送', sub: '回车发送与快捷键', build: () => [
                ...(isExtensionRuntime ? [createSettingNote('回复完成提醒可在浏览器工具栏的扩展菜单中开启，需允许系统通知。')] : [
                    createToggleSetting('回复完成提醒', '仅在后台标签页提醒，不显示会话标题或内容。需脚本管理器支持系统通知。', notifyOnDone, checked => {
                        saveSetting(STORAGE_NOTIFY_DONE, checked);
                    }, () => typeof GM_notification !== 'function'),
                ]),
                createToggleSetting('Ctrl+Enter 发送', '开启后 Ctrl+Enter 发送、Enter 换行；关闭后恢复官网默认（Enter 发送）', ctrlEnterEnabled, checked => {
                    if (!saveSetting(STORAGE_CTRL_ENTER, checked)) return;
                    if (!checked) showToast('已恢复 Enter 发送，Shift+Enter 换行');
                    else showToast('已开启 Ctrl+Enter 发送，Enter 换行');
                }),
            ] },
            { key: 'folder', icon: 'folder-outline', label: '对话文件夹', sub: '左侧历史栏分组管理（可选模块）', build: () => [
                createToggleSetting('启用文件夹分组', '在左侧对话历史里增加文件夹分组，可以通过会话旁的 ⋯ 菜单移动；关闭后会隐藏分组和标签，重新开启时恢复', folderManagerEnabled, checked => {
                    if (!saveSetting(STORAGE_FOLDER_MANAGER, checked)) return;
                    showToast(checked ? '对话文件夹管理已开启' : '对话文件夹管理已关闭');
                }),
                createToggleSetting('置顶分组可折叠', '点击「置顶」分组标题可以收起或展开该组（需要先开启文件夹分组）', pinGroupCollapsible, checked => {
                    if (!saveSetting(STORAGE_PIN_COLLAPSIBLE, checked)) return;
                    showToast(checked ? '置顶分组折叠已开启' : '置顶分组折叠已关闭');
                }, () => !folderManagerEnabled),
            ] },
            {
                key: 'help', icon: 'help-circle-outline', label: '帮助中心', divider: true,
                sub: isExtensionRuntime ? '扩展 · 使用小贴士' : '前置条件 · 使用小贴士',
                build: () => (isExtensionRuntime ? [
                    createInfoIntro('运行方式', '本面板由「DeepSeek 功能增强工具箱」浏览器扩展提供，仅在 chat.deepseek.com 对话页生效。'),
                    createInfoIntro('打开方法', '点击浏览器工具栏的扩展图标，在弹出的窗口里选择「打开设置」。'),
                    createInfoIntro('立即生效 · 自动保存', '改动设置即时生效、无需刷新；配置保存在扩展本地，下次打开页面保持。'),
                    createInfoIntro('多标签同步', '同一浏览器内多个 DeepSeek 标签页会同步设置；在其他标签页修改后，本页会自动应用。'),
                    createInfoIntro('功能失效排查', 'DeepSeek 大版本迭代可能导致个别功能失效；如遇异常欢迎反馈适配。'),
                ] : [
                    createInfoIntro('前置安装条件', '请先安装以下任一用户脚本管理器，再在 DeepSeek 对话页打开本面板：'),
                    createLinkCardGrid([
                        createLinkCard('Tampermonkey（油猴）', '全球最流行的用户脚本管理器', 'https://www.tampermonkey.net/', 'shield-check-outline'),
                        createLinkCard('ScriptCat（脚本猫）', '国产脚本管理器 · 中文界面友好 · 推荐', 'https://scriptcat.org/zh-CN', 'web'),
                    ]),
                    createInfoIntro('打开方法', '点击浏览器工具栏 Tampermonkey / ScriptCat 图标 → 本脚本 →「设置」'),
                    createInfoIntro('立即生效 · 自动保存', '改动设置即时生效、无需刷新；配置自动保存，下次打开页面保持。'),
                    createInfoIntro('功能失效排查', 'DeepSeek 大版本迭代可能导致个别功能失效；如遇异常欢迎反馈适配。'),
                ]),
            },
            {
                key: 'about', icon: 'information-outline', label: '关于', sub: '版本 · 许可 · 相关链接 · 致谢',
                build: () => [
                    createInfoIntro('版本', `DeepSeek 功能增强工具箱 v${aboutVersion}`),
                    createInfoIntro('许可', 'MIT 开源许可 · 可自由使用和修改'),
                    createLinkCardGrid([
                        createLinkCard('GitHub 项目主页', '源码 · 更新日志 · 问题反馈', 'https://github.com/Chuc-Jie/deepseektool', 'github'),
                        createLinkCard('ScriptCat 主页', '安装页 · 评论区', 'https://scriptcat.org/zh-CN/script-show-page/5676', 'web'),
                    ]),
                    createInfoIntro('致谢', '感谢每一位反馈与建议的用户。'),
                ],
            },
        ];
        const pages = [];
        function createPage(sec) {
            const page = document.createElement('section');
            page.className = 'ds-p-page';
            page.dataset.page = sec.key;
            const head = document.createElement('div');
            const titleEl = document.createElement('h2');
            titleEl.appendChild(makeIconImg(sec.icon, 'ds-p-hic'));
            const titleSpan = document.createElement('span');
            titleSpan.className = 'ds-p-title-text';
            titleSpan.textContent = sec.label;
            titleEl.appendChild(titleSpan);
            const subEl = document.createElement('div');
            subEl.className = 'ds-p-sub';
            subEl.textContent = sec.sub;
            head.appendChild(titleEl);
            head.appendChild(subEl);
            page.appendChild(head);
            // 分区内容统一包进主题卡片，设置行/说明块的横向内边距由卡片统一承接
            const card = document.createElement('div');
            card.className = 'ds-p-card';
            sec.build().forEach(item => card.appendChild(item));
            page.appendChild(card);
            return page;
        }

        for (const section of sections) {
            if (section.divider) {
                const divider = document.createElement('div');
                divider.className = 'ds-p-nav-divider';
                sidebar.appendChild(divider);
            }
            const button = createNavButton(section);
            const page = createPage(section);
            sidebar.appendChild(button);
            scroll.appendChild(page);
            pages.push({ key: section.key, button, page });
        }
        main.appendChild(scroll);

        // 底部操作条
        const footer = document.createElement('div');
        footer.className = 'ds-p-footer';
        footer.innerHTML = `
            <button type="button" class="ds-p-reset" id="ds-panel-reset">恢复默认设置</button>
            <button type="button" class="ds-p-btn" id="ds-panel-close-btn">关闭面板</button>
        `;
        main.appendChild(footer);
        panel.appendChild(main);

        /* ===== 分区切换 ===== */
        function showPage(key) {
            const current = pages.find(entry => entry.key === key) || pages[0];
            openControlPanel._lastPage = current.key;
            for (const entry of pages) {
                const active = entry === current;
                entry.page.classList.toggle('active', active);
                entry.button.classList.toggle('active', active);
                entry.button.setAttribute('aria-current', active ? 'page' : 'false');
            }
            scroll.scrollTop = 0;
            if (sidebar.scrollWidth > sidebar.clientWidth) {
                const rect = current.button.getBoundingClientRect();
                sidebar.scrollLeft += rect.left - sidebar.getBoundingClientRect().left - (sidebar.clientWidth - rect.width) / 2;
            }
        }


        footer.querySelector('#ds-panel-close-btn').addEventListener('click', closeOverlay);
        footer.querySelector('#ds-panel-reset').addEventListener('click', () => {
            if (confirm('确定恢复所有设置为默认值？\n\n文件夹分组数据会保留；对话导出的记忆和代码块导出图片的样式会清除。')) {
                if (!resetSettings()) return;
                showToast('已恢复默认设置');
                // 让提示先显示，再重建同一分区。
                closeOverlay();
                openControlPanel._reopenTimer = setTimeout(openControlPanel, 300);
            }
        });

        function mountOverlay() {
            runtime.dispatch('onPanelVisibilityChange', true);
            overlay.appendChild(panel);
            document.body.appendChild(overlay);
            overlay.addEventListener('click', e => {
                if (e.target === overlay) closeOverlay();
            });
            overlay.addEventListener('keydown', e => {
                if (e.key === 'Escape') {
                    e.stopPropagation();
                    closeOverlay();
                }
            });
        }
        mountOverlay();
        showPage(openControlPanel._lastPage);
        closeX.focus({ preventScroll: true });
    }

    // 控件工厂

    /* 依赖置灰（子项依赖父开关）
       判据在每次面板构建时登记一次，控件变更后统一重算 —— 而不是在 build() 时求值一次。
       早期实现在 build() 里传布尔值，导致「关掉父开关后子项仍可点」，只有靠重开面板才刷新；
       现改为传函数，父项变更 → refreshPanelDeps() → 所有已登记项按当前值重算。 */
    const _panelDepWatchers = [];
    function applyDepState(el, off) {
        el.classList.toggle('dsDisabled', !!off);
        el.setAttribute('aria-disabled', off ? 'true' : 'false');
        const ctl = el.querySelector('.ds-switch input, .ds-custom-select-trigger, input[type="number"], input[type="range"]');
        if (ctl) ctl.disabled = !!off;
        const trig = el.querySelector('.ds-custom-select-trigger');
        if (trig) trig.classList.toggle('ds-select-disabled', !!off);
    }
    function refreshPanelDeps() {
        _panelDepWatchers.forEach(w => applyDepState(w.el, w.test()));
    }

    // 行式设置项外壳：label + 描述 在左、控件在右
    // disabled：布尔 = 构建时定值；函数 = 依父开关动态求值（变更后自动重算）
    function createSettingRow(labelText, description, controlEl, disabled) {
        const item = document.createElement('div');
        item.className = 'ds-setting-item';
        const isDynamic = typeof disabled === 'function';
        const resolve = isDynamic ? disabled : () => !!disabled;
        const labelBlock = document.createElement('div');
        labelBlock.className = 'ds-setting-label';
        const t = document.createElement('div');
        t.className = 'ds-setting-title';
        t.textContent = labelText;
        labelBlock.appendChild(t);
        if (description) {
            const d = document.createElement('small');
            d.textContent = description;
            labelBlock.appendChild(d);
        }
        const ctrl = document.createElement('div');
        ctrl.className = 'ds-setting-ctrl';
        ctrl.appendChild(controlEl);
        ctrl.querySelector('input, button')?.setAttribute('aria-label', labelText);
        item.appendChild(labelBlock);
        item.appendChild(ctrl);
        if (isDynamic) _panelDepWatchers.push({ el: item, test: resolve });
        applyDepState(item, resolve());   // 静态/动态统一在此落地初始态
        return item;
    }

    function createNumberSetting(labelText, description, unit, currentValue, onChange, { min = 0, max, disabled } = {}) {
        const wrap = document.createElement('div');
        wrap.className = 'ds-number-field';
        const input = document.createElement('input');
        input.type = 'number'; input.value = currentValue; input.min = min; input.step = 1;
        if (max !== undefined) input.max = max;
        input.className = 'ds-panel-input';
        input.addEventListener('change', () => {
            let val = parseInt(input.value, 10);
            val = Number.isFinite(val) ? Math.min(max ?? Infinity, Math.max(min, val)) : min;
            input.value = val;
            onChange(val);
            refreshPanelDeps();
        });
        wrap.appendChild(input);
        if (unit) {
            const u = document.createElement('span');
            u.className = 'ds-panel-unit';
            u.textContent = unit;
            wrap.appendChild(u);
        }
        return createSettingRow(labelText, description, wrap, disabled);
    }

    function createToggleSetting(labelText, description, checked, onToggle, disabled) {
        const label = document.createElement('label');
        label.className = 'ds-switch';
        const input = document.createElement('input');
        input.type = 'checkbox';
        if (checked) input.checked = true;
        const slider = document.createElement('span');
        slider.className = 'ds-slider';
        label.appendChild(input);
        label.appendChild(slider);
        // 始终绑定；禁用由原生 disabled 拦截点击（置灰态随父开关即时重算，见 refreshPanelDeps）
        input.addEventListener('change', () => { onToggle(input.checked); refreshPanelDeps(); });
        return createSettingRow(labelText, description, label, disabled);
    }

    function createSelectSetting(labelText, description, options, selectedValue, onChange, disabled) {
        const container = document.createElement('div');
        container.className = 'ds-custom-select';
        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'ds-custom-select-trigger';
        const dropdown = document.createElement('div');
        dropdown.className = 'ds-custom-select-dropdown';
        function setOpen(open) {
            trigger.setAttribute('aria-expanded', String(open));
            dropdown.style.display = open ? 'block' : 'none';
        }
        setOpen(false);
        container.addEventListener('focusout', e => {
            if (!container.contains(e.relatedTarget)) setOpen(false);
        });
        container.addEventListener('keydown', e => {
            if (e.key === 'Escape' && dropdown.style.display !== 'none') {
                e.stopPropagation();
                setOpen(false);
                trigger.focus();
            }
            if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
            e.preventDefault();
            if (dropdown.style.display === 'none') trigger.click();
            const items = Array.from(dropdown.children);
            const index = items.indexOf(e.target);
            const step = e.key === 'ArrowDown' ? 1 : -1;
            const next = index < 0 ? dropdown.querySelector('.active') || items[0]
                : items[(index + step + items.length) % items.length];
            next?.focus();
        });
        let selectedLabel = '';
        options.forEach(opt => {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'ds-custom-select-option';
            item.textContent = opt.label;
            item.dataset.value = opt.value;
            if (opt.value === selectedValue) {
                item.classList.add('active');
                selectedLabel = opt.label;
            }
            item.addEventListener('click', (e) => {
                e.stopPropagation();
                // 更新选中态
                dropdown.querySelectorAll('.ds-custom-select-option').forEach(o => o.classList.remove('active'));
                item.classList.add('active');
                trigger.textContent = opt.label;
                setOpen(false);
                trigger.focus();
                onChange(opt.value);
                refreshPanelDeps();
            });
            dropdown.appendChild(item);
        });
        trigger.textContent = selectedLabel;

        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            const opening = dropdown.style.display === 'none';
            setOpen(opening);
            if (!opening) return;
            dropdown.style.maxHeight = '';
            // 展开方向自适应：下方空间不足而上方便够时向上展开。
            // 否则下拉会被 .ds-p-scroll（overflow-y:auto）整块裁掉 —— 实测靠底部的
            // 「表格宽度 / 列过多时」在贴底位置展开时 0 个选项可见，看起来像"点了没反应"。
            const GAP = 6;
            const host = container.getBoundingClientRect();
            const need = dropdown.offsetHeight;
            const scroller = container.closest('.ds-p-scroll');
            const box = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
            const above = host.top - box.top - GAP;
            const below = box.bottom - host.bottom - GAP;
            const up = need > below && above > below;
            dropdown.classList.toggle('drop-up', up);
            dropdown.style.maxHeight = Math.min(210, Math.max(0, up ? above : below)) + 'px';
        });

        container.appendChild(trigger);
        container.appendChild(dropdown);
        return createSettingRow(labelText, description, container, disabled);
    }

    // 滑轨设置项：拖动中只预览（onInput），松手才落盘（onChange）。
    // 读数与轨道填充都由 --ds-range-pct 驱动，避免每帧重建 DOM / 重写文本节点以外的东西。
    // 不用 <output> / datalist：面板会在扩展与油猴两种环境下反复重建，越简单的节点越稳。
    function createRangeSetting(labelText, description, opts, currentValue, onInput, onChange, disabled) {
        const wrap = document.createElement('div');
        wrap.className = 'ds-range';
        const input = document.createElement('input');
        input.type = 'range';
        input.className = 'ds-range-input';
        input.min = opts.min;
        input.max = opts.max;
        input.step = opts.step || 1;
        input.value = currentValue;
        input.setAttribute('aria-label', labelText);
        const out = document.createElement('span');
        out.className = 'ds-range-value';
        const unit = opts.unit || '';
        const span = (opts.max - opts.min) || 1;
        const render = v => {
            out.textContent = v + unit;
            input.style.setProperty('--ds-range-pct', ((v - opts.min) / span * 100).toFixed(2) + '%');
        };
        render(currentValue);
        opts.bindValue?.(value => { input.value = value; render(value); });
        // input：拖动过程（每帧）—— 只做视觉预览，调用方负责传 skipInvalidate 之类的轻路径
        input.addEventListener('input', () => {
            const v = Number(input.value);
            render(v);
            onInput(v);
        });
        // change：松手 / 键盘调整完成后落盘
        input.addEventListener('change', () => {
            const v = Number(input.value);
            render(v);
            onChange(v);
            refreshPanelDeps();
        });
        // —— 拖动「透视」：按住滑轨时把遮罩与面板整体隐形，只留这条滑轨（CSS 的 .ds-peek），
        //    这样调宽度能直接看到对话区真实宽度。松手 / 失焦 / 指针取消 / Esc 都要能复原，
        //    否则面板会永久隐形；挂在 document 上的兜底监听只在拖动期间存在，退出即摘掉。
        let peekTimer = 0;
        const setPeek = on => {
            const ov = document.getElementById('ds-control-panel-overlay');
            if (!ov) return;
            wrap.classList.toggle('ds-peek-target', on);
            ov.classList.toggle('ds-peek', on);
        };
        const stopPeek = () => {
            clearTimeout(peekTimer); peekTimer = 0;
            setPeek(false);
            document.removeEventListener('pointerup', peekUp, true);
            document.removeEventListener('pointercancel', stopPeek, true);
            window.removeEventListener('blur', stopPeek);
        };
        // pointerup 早于 change：先等一小拍再复原，让「松手后的最终宽度」也落在透视状态里，
        // 否则面板先回来、宽度后跳，观感是闪一下。
        const peekUp = () => { clearTimeout(peekTimer); peekTimer = setTimeout(stopPeek, 90); };
        const startPeek = () => {
            if (input.disabled) return;
            setPeek(true);
            document.addEventListener('pointerup', peekUp, true);
            document.addEventListener('pointercancel', stopPeek, true);
            window.addEventListener('blur', stopPeek);
        };
        input.addEventListener('pointerdown', startPeek);
        // 键盘调值同样进透视；Esc 立即复原
        input.addEventListener('keydown', e => {
            if (e.key === 'Escape') { e.stopPropagation(); stopPeek(); return; }
            if (e.key.indexOf('Arrow') === 0 || e.key === 'Home' || e.key === 'End'
                || e.key === 'PageUp' || e.key === 'PageDown') startPeek();
        });
        input.addEventListener('keyup', stopPeek);
        input.addEventListener('blur', stopPeek);
        input.addEventListener('change', stopPeek);
        wrap.appendChild(input);
        wrap.appendChild(out);
        return createSettingRow(labelText, description, wrap, disabled);
    }

    // 说明性字（帮助/关于页）：竖向小标题 + 描述段，供 build() 返回
    function createInfoIntro(labelText, text) {
        const block = document.createElement('div');
        block.className = 'ds-info';
        const h = document.createElement('div');
        h.className = 'ds-info-title';
        h.textContent = labelText;
        const p = document.createElement('div');
        p.className = 'ds-info-body';
        p.textContent = text;
        block.appendChild(h);
        block.appendChild(p);
        return block;
    }

    // 设置页提示条（已知限制说明）：不参与开关逻辑，跟随面板主题
    function createSettingNote(text) {
        const note = document.createElement('div');
        note.className = 'ds-setting-note';
        note.textContent = text;
        return note;
    }

    // 设置变动后的刷新函数
    function reapplyFoldToAllCodeBlocks() {
        document.querySelectorAll('pre').forEach(pre => {
            pre.removeAttribute('data-fold-processed');

            const wrapper = foldWrappers.get(pre);
            wrapper?.remove();
            foldWrappers.delete(pre);
            findButtonContainer(pre)?.querySelectorAll('.ds-fold-btn, .ds-code-export-btn')
                .forEach(b => b.remove());
            addFoldButtonToCodeBlock(pre);
        });
    }

    function restoreButtonHostPosition(host) {
        if (!host || host.dataset.dsOrigPosition === undefined) return;
        if (host.querySelector('.table-internal-buttons')) return;   // 还有别的表格按钮在用
        host.style.position = host.dataset.dsOrigPosition;
        delete host.dataset.dsOrigPosition;
    }

    function disposeTableButtons(bc) {
        const host = bc.parentElement;
        const table = _tableOfBtns.get(bc);
        bc.disposeHover?.();
        bc.remove();
        _tableOfBtns.delete(bc);
        if (table && _btnsOfTable.get(table) === bc) {
            _btnsOfTable.delete(table);
            table.removeAttribute('data-internal-buttons-added');
        }
        restoreButtonHostPosition(host);
    }

    function removeTableButtons(table) {
        const bc = _btnsOfTable.get(table);
        if (bc) disposeTableButtons(bc);
        table.removeAttribute('data-internal-buttons-added');
    }

    // 相同数量不代表一一对应。热更新、克隆节点留下的无主组必须解除监听后重建。
    function dedupeTableButtons(root = document) {
        root.querySelectorAll('.table-internal-buttons').forEach(bc => {
            const table = _tableOfBtns.get(bc);
            if (!table?.isConnected || _btnsOfTable.get(table) !== bc
                || table.closest('.ds-markdown') !== bc.parentElement) disposeTableButtons(bc);
        });
    }

    function toggleTableButtons(enabled) {
        dedupeTableButtons();
        document.querySelectorAll('.ds-markdown table').forEach(enabled ? addButtonsToTable : removeTableButtons);
    }

    function reapplyThinkingSections() {
        if (thinkDisplayMode !== 'legacy') {
            stopLegacyThinking();
            removeThinkCssStyle();
            cleanupThinkState();
            thinkPreview.apply();
            return;
        }
        thinkPreview.stop();
        if (autoCollapseThinking) {
            bindThinkClickWatcher();
            // 两种模式互斥：模拟点击模式不需要 CSS 隐藏样式，切换时顺手清掉。
            if (simulateClickThinking) removeThinkCssStyle();
            else ensureThinkCssStyle();
            processAllThinkingSections();
        } else {
            // 关闭时移除 CSS 模式样式，并恢复被旧版本 inline display:none 隐藏的正文，
            // 保证「关闭即恢复」；已经由原生点击折叠的区域仍需用户手动展开（DeepSeek 自己管理状态）。
            stopThinking();
        }
    }

    function applyTableThemeClass(mode) {
        const html = document.documentElement;
        html.classList.remove('ds-table-auto', 'ds-table-dual');
        html.classList.add(mode === 'auto' ? 'ds-table-auto' : 'ds-table-dual');
    }

    // 表头对齐：默认 auto 不动任何 text-align，保留 Markdown 的 `:--:` / `--:` 语义；
    // 只有用户显式选「水平居中」时才用类名接管，避免破坏「右对齐数字列」这类表格。
    function applyTableHeadAlign(mode) {
        document.documentElement.classList.toggle('ds-table-head-center', mode === 'center');
    }

    // 宽屏宽度写进 --ds-wide-max-width（CSS 侧只做 var() 覆盖，见宽屏规则）。
    // 可用宽度变化时表格必须重算：① 开关切换；② 宽度变化（宽屏开着时数值变了）。
    // 宽屏关着时改宽度不改布局，不必重算 —— 故 prevPx 只在 on 时参与比较。
    // _wideLayoutPx 记录「最近一次真正重排表格时的宽度」：滑轨拖动阶段每个 input 事件都重排
    // 整页表格会明显掉帧，故拖动时传 skipInvalidate 只改样式，松手再统一重排 ——
    // 此时 prevPx 已等于 nextPx，只能靠这个脏标记补判，否则表格会停在旧列宽。
    let _wideLayoutPx = null;

    function applyWideScreen(on, opts) {
        const html = document.documentElement;
        const nextPx = (opts?.width ?? wideScreenWidth) + 'px';
        const prevPx = html.style.getPropertyValue('--ds-wide-max-width').trim();
        const wasOn = html.classList.contains('ds-wide-screen');
        const changed = wasOn !== !!on || (!!on && prevPx !== nextPx);
        html.classList.toggle('ds-wide-screen', !!on);
        html.style.setProperty('--ds-wide-max-width', nextPx);
        // 消息区最大宽度 840（官网默认）↔ 设定值，正文与表格的可用宽度随之变化；
        // 表格宽度是 px 快照、不会自动跟随，必须显式失效重算。
        // init() 后续本来就会 processAllTables()，用 skipInvalidate 跳过首轮重复重排。
        const needsRelayout = changed || _wideLayoutPx === null || (!!on && _wideLayoutPx !== nextPx);
        if (opts && opts.skipInvalidate) {
            _wideLayoutPx = null;      // 本轮没重排：留下脏标记，交给下一次落地调用
        } else if (needsRelayout) {
            _wideLayoutPx = nextPx;
            runtime.dispatch('onReadingWidthChange', 'commit');
        }
    }

    // 预览不改动已保存状态，取消时直接使用最新配置（包括其他标签的更新）。
    function previewWideWidth(width, dragging = true) {
        const value = normalizeWideWidth(width);
        if (dragging && !document.documentElement.classList.contains('ds-wide-preview')) {
            document.documentElement.classList.add('ds-wide-preview');
            runtime.dispatch('onReadingWidthChange', 'preview');
        }
        applyWideScreen(true, { width: value, skipInvalidate: true });
    }

    function finishWidePreview() {
        document.documentElement.classList.remove('ds-wide-preview');
        applyWideScreen(wideScreen);
    }

    // 840px 是有效宽屏值；只有显式恢复官网布局才关闭模式。
    function commitWideWidth(width, enabled = true) {
        const value = normalizeWideWidth(width);
        const entries = [];
        if (wideScreenWidth !== value) entries.push([STORAGE_WIDE_WIDTH, value]);
        if (wideScreen !== enabled) entries.push([STORAGE_WIDE_SCREEN, enabled]);
        if (!entries.length) {
            finishWidePreview();
            return true;
        }
        document.documentElement.classList.remove('ds-wide-preview');
        if (saveSettings(entries)) return true;
        finishWidePreview();
        return false;
    }

    runtime.register({
        id: 'widescreen',
        init() { applyWideScreen(wideScreen, { skipInvalidate: true }); },
        onSettingsChange(has) {
            const layoutChanged = has(STORAGE_TABLE_WIDTH_ALGO, STORAGE_TABLE_FILL, STORAGE_TABLE_OVERFLOW);
            if (has(STORAGE_WIDE_SCREEN, STORAGE_WIDE_WIDTH)) {
                applyWideScreen(wideScreen, { skipInvalidate: layoutChanged });
            }
        },
    });

    // 句柄挂在消息列表内，滚轮仍由原列表接收。定位以正文盒为准，不依赖官网哈希类名。
    function createWidthHandles() {
        let list, content, observer, drag, frame, composer;
        const grips = [];
        const bounds = new Map();

        function position() {
            if (!content?.isConnected) return;
            const box = list.getBoundingClientRect();
            const text = content.getBoundingClientRect();
            const top = Math.max(0, box.top);
            const inputTop = composer?.isConnected ? composer.getBoundingClientRect().top : Infinity;
            const bottom = Math.min(innerHeight, box.bottom, inputTop > top ? inputTop : Infinity);
            const y = (top + bottom) / 2;
            for (const [i, grip] of grips.entries()) {
                const x = i ? text.right + 16 : text.left - 16;
                grip.hidden = !text.width || box.width <= WIDE_WIDTH_MIN || bottom - top < 120
                    || x < box.left + 8 || x > box.right - 16;
                bounds.set(grip, { x, top, bottom, hidden: grip.hidden, blocked: false });
                grip.style.pointerEvents = '';
                grip.style.left = x + 'px';
                grip.style.top = y + 'px';
                grip.style.height = Math.max(0, bottom - top) + 'px';
            }
        }

        // 官网滚动层横跨整个窗口，不能仅靠 z-index 避让其内部按钮。
        // 仅在热区内检查下层命中，避免滚动层的变换影响导出按钮。
        function yieldToButtons(e) {
            if (drag) return;
            for (const grip of grips) {
                const area = bounds.get(grip);
                if (!area || area.hidden) continue;
                const near = Math.abs(e.clientX - area.x) <= 16 && e.clientY >= area.top && e.clientY <= area.bottom;
                if (!near && !area.blocked) continue;
                const blocked = near && document.elementsFromPoint(e.clientX, e.clientY)
                    .some(el => el.closest('.table-internal-buttons, button, a, [role="button"], input, textarea'));
                if (area.blocked !== blocked) {
                    area.blocked = blocked;
                    grip.style.pointerEvents = blocked ? 'none' : '';
                }
            }
        }

        function preview() {
            frame = 0;
            if (!drag || drag.value === drag.rendered) return;
            drag.rendered = drag.value;
            previewWideWidth(drag.value);
            drag.grip.firstChild.textContent = drag.value + ' px';
            position();
        }

        function finish(save = false) {
            if (!drag) return;
            const { grip, id, value, rendered } = drag;
            drag = null;
            cancelAnimationFrame(frame);
            frame = 0;
            if (grip.hasPointerCapture(id)) grip.releasePointerCapture(id);
            grip.firstChild.textContent = '';
            if (save && (rendered != null || value !== (wideScreen ? wideScreenWidth : WIDE_WIDTH_MIN))) {
                commitWideWidth(value);
            } else if (rendered != null) finishWidePreview();
            position();
        }

        function begin(e, direction) {
            if (drag || e.button !== 0 || !e.isPrimary || e.pointerType === 'touch') return;
            e.preventDefault();
            const grip = e.currentTarget;
            grip.setPointerCapture(e.pointerId);
            const width = wideScreen ? wideScreenWidth : WIDE_WIDTH_MIN;
            // 当已保存值大于当前窗口，从可用上限起拖，避免内拖时出现空行程。
            const start = Math.min(width, list.clientWidth);
            drag = { grip, direction, id: e.pointerId, x: e.clientX, start, value: width };
        }

        function move(e) {
            if (e.pointerId !== drag?.id) return;
            const delta = (e.clientX - drag.x) * drag.direction * 2;
            drag.value = normalizeWideWidth(Math.min(list.clientWidth, drag.start + delta));
            if (!frame && (drag.rendered != null || drag.value !== (wideScreen ? wideScreenWidth : WIDE_WIDTH_MIN))) {
                frame = requestAnimationFrame(preview);
            }
        }

        function detach() {
            finish();
            observer?.disconnect();
            window.removeEventListener('pointermove', yieldToButtons, true);
            bounds.clear();
            for (const grip of grips.splice(0)) grip.remove();
            content = list = null;
        }

        function mount() {
            const next = document.querySelector('.ds-virtual-list--printable .ds-virtual-list-items')
                || document.querySelector('.ds-virtual-list .ds-virtual-list-items:has(.ds-message, .ds-markdown)');
            const body = next?.querySelector('.ds-virtual-list-visible-items') || next?.querySelector('.ds-message, .ds-markdown');
            if (body === content) return;
            detach();
            if (!body) return;
            content = body;
            list = next.closest('.ds-virtual-list');
            for (const direction of [-1, 1]) {
                const grip = document.createElement('div');
                grip.className = 'ds-width-grip';
                grip.title = '拖动调整聊天宽度 · 双击恢复官网宽度';
                grip.appendChild(document.createElement('span'));
                grip.addEventListener('pointerdown', e => begin(e, direction));
                grip.addEventListener('pointermove', move);
                grip.addEventListener('pointerup', e => { if (e.pointerId === drag?.id) finish(true); });
                for (const type of ['pointercancel', 'lostpointercapture']) {
                    grip.addEventListener(type, e => { if (e.pointerId === drag?.id) finish(); });
                }
                grip.addEventListener('dblclick', () => commitWideWidth(WIDE_WIDTH_MIN, false));
                grips.push(grip);
                list.appendChild(grip);
            }
            window.addEventListener('pointermove', yieldToButtons, { capture: true, passive: true });
            observer.observe(list);
            observer.observe(content);
            position();
        }

        return {
            id: 'width-handles',
            init(signal) {
                if (typeof ResizeObserver === 'undefined') return;
                observer = new ResizeObserver(position);
                window.addEventListener('blur', () => finish(), { signal });
                window.addEventListener('keydown', e => {
                    if (drag && e.key === 'Escape') { e.preventDefault(); finish(); }
                }, { signal, capture: true });
                mount();
            },
            onMutation({ added }) {
                if (!observer || content?.isConnected) return;
                const targets = '.ds-virtual-list-visible-items, .ds-message, .ds-markdown';
                if (content || added.some(el => el.matches(targets) || el.querySelector(targets))) mount();
            },
            onComposerResize(host) {
                composer = host;
                position();
            },
            onSettingsChange(has) {
                if (has(STORAGE_WIDE_SCREEN, STORAGE_WIDE_WIDTH)) finish();
            },
            destroy: detach,
        };
    }
    runtime.register(createWidthHandles());

    // 导出按钮“恒显”开关：切换 html.ds-export-always 让 .table-internal-buttons 不再依赖悬停即可见
    function setTableButtonsAlways(on) {
        document.documentElement.classList.toggle('ds-export-always', !!on);
    }

    // 代码块背景加深：总开关 + 强度档位（仅接管浅色主题；深色主题保持官网原样）
    // 官网浅色下代码块为 #F9FAFB，几乎与白底无对比；这里加深并让顶部工具栏条同色、补 1px 底分隔线
    const CODE_BG_LEVEL_CLASS = { light: 'ds-code-bg-1', medium: 'ds-code-bg-2', strong: 'ds-code-bg-3' };
    function applyCodeBlockBg(on, level) {
        const html = document.documentElement;
        html.classList.toggle('ds-code-bg', !!on);
        Object.keys(CODE_BG_LEVEL_CLASS).forEach(k => html.classList.remove(CODE_BG_LEVEL_CLASS[k]));
        if (on) html.classList.add(CODE_BG_LEVEL_CLASS[level] || CODE_BG_LEVEL_CLASS.light);
    }

    // ==================== 菜单命令 ====================
    GM_registerMenuCommand('设置', openControlPanel);
    GM_registerMenuCommand('导出对话', () => {
        runtime.dispatch('onConversationExport', { restart: false });
    });

    // ==================== 全局样式 ====================
    GM_addStyle(`
        /* 代码块折叠 */
        .ds-fold-btn {
            background: transparent; border: none; border-radius: 12px;
            font-size: 13px; padding: 4px 8px; cursor: pointer;
            transition: all 0.2s; font-family: system-ui, sans-serif;
            user-select: none; display: inline-flex; align-items: center; gap: 2px;
            opacity: 0.7;
        }
        .ds-fold-btn:hover { background: rgba(128,128,128,0.2); opacity: 1; }
        .ds-fold-btn .fold-icon { width: 20px; height: 20px; display: inline-flex; align-items: center; justify-content: center; }
        .ds-fold-btn svg { width: 20px; height: 20px; display: block; }
        /* 代码块「导出为图片」按钮：沿用折叠按钮的视觉规范，保证同排观感一致 */
        .ds-code-export-btn {
            background: transparent; border: none; border-radius: 12px;
            font-size: 13px; padding: 4px 8px; cursor: pointer;
            transition: all 0.2s; font-family: system-ui, sans-serif;
            user-select: none; display: inline-flex; align-items: center; gap: 2px;
            opacity: 0.7;
        }
        .ds-code-export-btn:hover { background: rgba(128,128,128,0.2); opacity: 1; }
        .ds-code-export-btn .export-icon { width: 20px; height: 20px; display: inline-flex; align-items: center; justify-content: center; }
        .ds-code-export-btn svg { width: 20px; height: 20px; display: block; }
        /* 对话导出勾选态下整体隐藏，避免与勾选交互互相干扰（与 .table-internal-buttons 同策略） */
        .ds-md-selection-active .ds-code-export-btn { display: none !important; }
        pre.ds-fold-hidden { display: none !important; }
        pre.ds-fold-preview { max-height: var(--ds-fold-limit) !important; overflow: hidden !important; }

        /* ===== 页面内设置入口（右下角悬浮按钮） =====
           位置与常见悬浮设置按钮一致：right 48 / bottom 25、38×38；
           宽屏落在输入区右侧留白，窄屏与输入区相交时由 JS 移到输入区上方。 */
        .ds-settings-fab {
            position: fixed;
            right: calc(48px + env(safe-area-inset-right, 0px));
            bottom: calc(25px + env(safe-area-inset-bottom, 0px));
            z-index: 10000;
            box-sizing: border-box;
            width: 38px; height: 38px; padding: 0;
            display: inline-grid; place-items: center;
            border: 1px solid var(--dst-line);
            border-radius: 12px;
            background: var(--dst-card);
            color: var(--dst-fg);
            box-shadow: 0 2px 8px #0002;
            cursor: pointer;
            transition: transform 180ms cubic-bezier(.2, 0, 0, 1),
                        border-color 180ms cubic-bezier(.2, 0, 0, 1),
                        box-shadow 180ms cubic-bezier(.2, 0, 0, 1);
        }
        .ds-settings-fab:hover { transform: translateY(-1px); border-color: var(--dst-muted); }
        .ds-settings-fab:active { transform: translateY(0); }
        .ds-settings-fab:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--dst-muted); }
        .ds-settings-fab svg { width: 18px; height: 18px; display: block; }
        /* 作者样式的 display 会覆盖 UA 的 [hidden]，必须显式声明 */
        .ds-settings-fab[hidden] { display: none !important; }
        /* 悬浮提示：贴在按钮左侧，不遮挡页面内容 */
        .ds-settings-fab::after {
            content: attr(data-tooltip);
            position: absolute; right: calc(100% + 10px); top: 50%;
            padding: 5px 9px; border-radius: 8px;
            background: var(--dst-accent); color: var(--dst-on-accent);
            font: 500 12px/1.35 system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
            white-space: nowrap; pointer-events: none;
            opacity: 0; visibility: hidden;
            transform: translateY(-50%) translateX(4px);
            transition: opacity 180ms cubic-bezier(.2, 0, 0, 1),
                        visibility 180ms cubic-bezier(.2, 0, 0, 1),
                        transform 180ms cubic-bezier(.2, 0, 0, 1);
        }
        .ds-settings-fab:hover::after,
        .ds-settings-fab:focus-visible::after {
            opacity: 1; visibility: visible; transform: translateY(-50%) translateX(0);
        }
        /* 勾选态下隐藏，与表格 / 代码块按钮同策略 */
        .ds-md-selection-active .ds-settings-fab { display: none !important; }

        /* ===== 设置面板 — 左右布局（深浅双主题） ===== */
        /* @theme-start */
        .ds-panel, .ds-settings-fab {
            color-scheme: light;
            --dst-fg: #191919; --dst-muted: #666; --dst-bg: #fdfdfd;
            --dst-card: #fff; --dst-soft: #f3f3f3; --dst-hover: #eee; --dst-line: #e6e6e6;
            --dst-accent: #191919; --dst-on-accent: #fff; --dst-danger: #a03636;
            --dst-radius: 18px; --dst-control-radius: 16px;
            --dst-shadow: 0 20px 60px #0002, 0 2px 8px #0001;
        }
        body.dark .ds-panel, body.dark .ds-settings-fab {
            color-scheme: dark;
            --dst-fg: #fafafa; --dst-muted: #bcbcbc; --dst-bg: #212121;
            --dst-card: #292929; --dst-soft: #303030; --dst-hover: #393939; --dst-line: #414141;
            --dst-accent: #fafafa; --dst-on-accent: #191919; --dst-danger: #ffa1a1;
            --dst-shadow: 0 20px 60px #0007;
        }
        /* @theme-end */
        #ds-control-panel-overlay {
            position: fixed; inset: 0; z-index: 10001;
            display: flex; align-items: center; justify-content: center;
            background: #0006; backdrop-filter: blur(5px);
            animation: dsPanelOverlayIn 180ms ease-out;
        }
        .ds-panel {
            width: min(1000px, 94vw); height: min(700px, 88dvh);
            display: flex; overflow: hidden; border-radius: 32px;
            box-shadow: var(--dst-shadow); background: var(--dst-bg); color: var(--dst-fg);
            font-family: system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
            --dsp-ring: color-mix(in srgb, var(--dst-fg) 22%, transparent);
            --dsp-shadow-xs: 0 1px 3px #0002;
            --dsp-shadow-sm: 0 3px 12px #0002;
            --dsp-scroll-thumb: var(--dsp-ring);
            --dsp-scroll-thumb-hover: var(--dst-muted);
            --dsp-accent-deep: color-mix(in srgb, var(--dst-accent) 85%, var(--dst-card));
        }
        .ds-panel *, .ds-panel *::before, .ds-panel *::after { box-sizing: border-box; }

        /* 面板入场 —— 与导出弹窗同款：遮罩 180ms 淡入、面板 280ms 缩放上浮（同一条 cubic-bezier） */
        @keyframes dsPanelOverlayIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes dsPanelIn { from { opacity: 0; transform: scale(.94) translateY(16px); } to { opacity: 1; transform: scale(1) translateY(0); } }
        .ds-panel { animation: dsPanelIn 280ms cubic-bezier(.16, 1, .3, 1) forwards; }

        /* 侧栏使用低对比底色，选中项浮在独立表面上。 */
        .ds-p-sidebar {
            width: 218px; flex-shrink: 0; background: var(--dst-soft);
            display: flex; flex-direction: column; gap: 2px;
            padding: 24px 14px 18px;
            overflow-y: auto; user-select: none; -webkit-user-select: none;
            scrollbar-width: thin; scrollbar-color: var(--dsp-scroll-thumb) transparent;
        }
        .ds-p-sidebar::-webkit-scrollbar { width: 5px; }
        .ds-p-sidebar::-webkit-scrollbar-track { background: transparent; }
        .ds-p-sidebar::-webkit-scrollbar-thumb { background: var(--dsp-scroll-thumb); border-radius: 999px; }
        .ds-p-logo {
            display: flex; align-items: center; gap: 12px;
            padding: 4px 10px 22px; color: var(--dst-fg);
        }
        .ds-p-logo-ic { width: 38px; height: 38px; background: #4d6bfe; border-radius: 13px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; }
        .ds-p-logo-ic-img { width: 38px; height: 38px; display: block; }
        .ds-p-logo-t { font-size: 15px; font-weight: 600; letter-spacing: .2px; }
        .ds-p-logo-s { font-size: 11px; color: var(--dst-muted); margin-top: 2px; }
        .ds-p-nav {
            display: flex; align-items: center; width: 100%;
            padding: 0; border: none; background: transparent; cursor: pointer;
            font-family: inherit; text-align: left; outline: none;
        }

        .ds-p-nav-bd {
            flex: 1; display: flex; align-items: center; gap: 10px;
            padding: 11px 14px; border-radius: var(--dst-control-radius);
            color: var(--dst-fg); font-size: 14px; font-weight: 500;
            transition: background-color 180ms cubic-bezier(.2, 0, 0, 1), color 180ms cubic-bezier(.2, 0, 0, 1);
        }
        .ds-p-nav-ic { width: 20px; height: 20px; display: block; flex: none; }
        .ds-p-nav-label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
        .ds-p-nav-divider { height: 1px; background: var(--dst-line); margin: 10px 12px; flex-shrink: 0; }
        .ds-p-nav:hover .ds-p-nav-bd { background: var(--dst-hover); color: var(--dst-fg); }
        .ds-p-nav.active .ds-p-nav-bd { background: var(--dst-card); color: var(--dst-fg); font-weight: 600; box-shadow: var(--dsp-shadow-xs); }
        .ds-p-nav:focus-visible .ds-p-nav-bd { outline: 2px solid var(--dst-fg); }

        /* 右主区 */
        .ds-p-main { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; background: var(--dst-bg); }
        .ds-p-scroll { position: relative; }
        .ds-p-topbar {
            position: absolute; top: 16px; right: 20px; z-index: 1;
        }
        .ds-p-close {
            width: 32px; height: 32px; display: grid; place-items: center;
            border: 0; background: var(--dst-soft); cursor: pointer; padding: 0;
            color: var(--dst-muted); font-size: 15px; line-height: 1;
            border-radius: 50%;
            transition: background-color 120ms cubic-bezier(.2, 0, 0, 1), color 120ms cubic-bezier(.2, 0, 0, 1), box-shadow 120ms cubic-bezier(.2, 0, 0, 1);
        }
        .ds-p-close:hover { background: var(--dst-bg); color: var(--dst-fg); box-shadow: var(--dsp-shadow-xs); }
        .ds-p-close:focus, .ds-p-close:focus-visible { outline: 0; box-shadow: 0 0 0 3px var(--dsp-ring); }
        .ds-p-scroll { flex: 1; overflow-y: auto; padding: 28px 32px 32px; scrollbar-width: thin; scrollbar-color: transparent transparent; }
        .ds-p-scroll:hover { scrollbar-color: var(--dsp-scroll-thumb) transparent; }
        .ds-p-scroll::-webkit-scrollbar { width: 8px; }
        .ds-p-scroll::-webkit-scrollbar-track { background: transparent; }
        .ds-p-scroll::-webkit-scrollbar-thumb {
            background: var(--dsp-scroll-thumb); border-radius: 999px;
            border: 2px solid transparent; background-clip: padding-box;
            transition: background .15s;
        }
        .ds-p-scroll:hover::-webkit-scrollbar-thumb { background: var(--dsp-scroll-thumb-hover); background-clip: padding-box; border-color: transparent; }

        /* 分区页 */
        .ds-p-page { display: none; }
        .ds-p-page.active { display: block; animation: dsFadeUp 280ms cubic-bezier(.16, 1, .3, 1) forwards; }
        @keyframes dsFadeUp {
            from { opacity: 0; transform: translateY(8px); }
            to { opacity: 1; transform: translateY(0); }
        }
        .ds-p-page h2 {
            margin: 0 42px 6px 0; font-size: 22px; font-weight: 600;
            display: flex; align-items: center; gap: 9px;
            color: var(--dst-fg); letter-spacing: .1px;
            user-select: none; -webkit-user-select: none;
        }
        .ds-p-hic { width: 26px; height: 26px; flex: none; }
        /* 帮助/关于：说明字块 */
        .ds-info { padding: 12px 0; }
        .ds-info + .ds-info { border-top: 1px solid var(--dst-line); }
        .ds-info-title { font-size: 13px; font-weight: 600; color: var(--dst-fg); margin-bottom: 4px; user-select: none; -webkit-user-select: none; }
        .ds-info-body { font-size: 13px; color: var(--dst-muted); line-height: 1.7; user-select: text; }
        /* 帮助/关于：外链卡片组 */
        .ds-link-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(190px, 100%), 1fr)); gap: 10px; margin: 6px 0 2px; }
        .ds-link-card {
            display: flex; align-items: center; gap: 11px;
            padding: 12px 14px; border-radius: var(--dst-control-radius); text-decoration: none;
            background: var(--dst-card); border: 1px solid var(--dst-line);
            transition: border-color 180ms cubic-bezier(.2, 0, 0, 1), box-shadow 180ms cubic-bezier(.2, 0, 0, 1), transform 180ms cubic-bezier(.2, 0, 0, 1);
        }
        .ds-link-card:hover { border-color: var(--dst-accent); transform: translateY(-1px); box-shadow: 0 2px 8px rgba(0, 0, 0, .08); }
        .ds-link-card-ic { width: 26px; height: 26px; flex: none; }
        .ds-link-card-tx { min-width: 0; display: flex; flex-direction: column; }
        .ds-link-card-title { font-size: 14px; font-weight: 600; color: var(--dst-fg); line-height: 1.3; }
        .ds-link-card-desc { font-size: 12px; color: var(--dst-muted); margin-top: 2px; line-height: 1.45; }
        .ds-p-sub {
            font-size: 13px; line-height: 1.55; color: var(--dst-muted);
            padding-bottom: 0; margin-bottom: 18px;
            user-select: text;
        }
        /* 分区卡片 */
        .ds-p-card {
            background: var(--dst-card);
            border: 1px solid var(--dst-line);
            border-radius: var(--dst-radius);
            padding: 2px 18px;
        }

        /* 行式设置项 */
        .ds-setting-item {
            display: flex; align-items: center; justify-content: space-between;
            gap: 16px; padding: 16px 0;
            border-bottom: 1px solid var(--dst-line);
        }
        .ds-setting-item:last-child { border-bottom: none; }
        .ds-setting-label { min-width: 0; }
        .ds-setting-title { font-size: 14px; font-weight: 600; color: var(--dst-fg); user-select: none; -webkit-user-select: none; }
        .ds-setting-label small {
            display: block; margin-top: 4px; font-size: 12.5px; font-weight: 400;
            color: var(--dst-muted); line-height: 1.55; user-select: text;
        }
        .ds-setting-ctrl { flex-shrink: 0; margin-left: 12px; }

        /* 设置页已知限制提示条（如思考折叠的滚动跳动）：淡琥珀底 + 左侧强调条 */
        .ds-setting-note {
            margin: 8px 0 10px;
            padding: 9px 12px 9px 13px;
            border: 1px solid color-mix(in srgb, #d97706 24%, transparent);
            border-left: 3px solid color-mix(in srgb, #d97706 62%, transparent);
            border-radius: var(--dst-control-radius);
            background: color-mix(in srgb, #f59e0b 8%, transparent);
            color: var(--dst-muted);
            font-size: 12px;
            line-height: 1.65;
            user-select: text;
        }
        body.dark .ds-setting-note {
            border-color: color-mix(in srgb, #fbbf24 26%, transparent);
            border-left-color: color-mix(in srgb, #fbbf24 64%, transparent);
            background: color-mix(in srgb, #fbbf24 9%, transparent);
        }

        /* 开关：开启时反转滑块颜色，保证两种主题都有对比度。 */
        .ds-switch { position: relative; display: inline-block; width: 44px; height: 24px; cursor: pointer; flex-shrink: 0; }
        .ds-switch input { opacity: 0; width: 0; height: 0; position: absolute; }
        .ds-slider {
            position: absolute; top: 0; left: 0; right: 0; bottom: 0;
            background-color: color-mix(in srgb, var(--dst-line) 78%, var(--dst-card) 22%);
            border: 1px solid var(--dst-line);
            border-radius: var(--dst-control-radius);
            transition: background-color 180ms cubic-bezier(.2, 0, 0, 1), border-color 180ms cubic-bezier(.2, 0, 0, 1), box-shadow 180ms cubic-bezier(.2, 0, 0, 1);
        }
        /* 滑块沿用浅色：弹窗深色用 surface 作球色，在深色轨道上对比不足，此处保留可辨识度 */
        .ds-slider::before {
            content: ""; position: absolute; top: calc(50% - 9px); left: 1px;
            height: 18px; width: 18px; border-radius: 50%;
            background: #fff;
            box-shadow: var(--dsp-shadow-xs);
            transition: transform 180ms cubic-bezier(.2, 0, 0, 1);
        }
        .ds-switch input:checked + .ds-slider { background-color: var(--dst-accent); border-color: var(--dst-accent); }
        .ds-switch input:checked + .ds-slider::before { transform: translateX(20px); background: var(--dst-on-accent); }
        .ds-switch input:focus-visible + .ds-slider { outline: 0; box-shadow: 0 0 0 3px var(--dsp-ring); }
        /* 依赖项未开启 → 子开关置灰不可点（Ant Design disabled 语义：降透明度 + not-allowed） */
        .ds-setting-item.dsDisabled { opacity: .55; }
        .ds-setting-item.dsDisabled .ds-setting-title,
        .ds-setting-item.dsDisabled small { cursor: not-allowed; }
        .ds-switch input:disabled + .ds-slider { cursor: not-allowed; }
        .ds-custom-select-trigger.ds-select-disabled { cursor: not-allowed; }

        /* 数字输入 / 单位 */
        .ds-number-field { display: flex; gap: 6px; align-items: center; }
        .ds-setting-ctrl input[type="number"] {
            width: 96px; padding: 9px 12px;
            border: 1px solid var(--dst-line); border-radius: var(--dst-control-radius);
            background: var(--dst-card); color: var(--dst-fg);
            font-size: 14px; font-family: inherit; outline: none;
            transition: border-color 120ms cubic-bezier(.2, 0, 0, 1), box-shadow 120ms cubic-bezier(.2, 0, 0, 1);
        }
        .ds-setting-ctrl input[type="number"]:focus {
            border-color: var(--dst-accent);
            box-shadow: 0 0 0 3px var(--dsp-ring);
        }
        .ds-panel-unit { font-size: 13px; color: var(--dst-muted); }

        /* 滑轨（range）—— 轨道底色由 --ds-range-pct 驱动：已选段品牌色、未选段控件底，
           这样「不加载滚动条样式」也能看出当前位置；读数在右侧用等宽数字对齐。 */
        .ds-range { display: flex; align-items: center; gap: 10px; }
        .ds-range-input {
            -webkit-appearance: none; appearance: none;
            width: clamp(90px, 14vw, 150px); height: 4px; margin: 0; padding: 0;
            border-radius: 2px; outline: none; cursor: pointer;
            background: linear-gradient(to right,
                var(--dst-accent) 0 var(--ds-range-pct, 0%),
                color-mix(in srgb, var(--dst-line) 78%, var(--dst-card) 22%) var(--ds-range-pct, 0%) 100%);
        }
        /* 滑块球沿用开关的白色 + 品牌色描边：深色面板里仍能看清 */
        .ds-range-input::-webkit-slider-thumb {
            -webkit-appearance: none; appearance: none;
            width: 16px; height: 16px; border-radius: 50%;
            background: var(--dst-on-accent); border: 2px solid var(--dst-accent);
            box-shadow: var(--dsp-shadow-xs); cursor: pointer;
            transition: box-shadow 140ms cubic-bezier(.2, 0, 0, 1);
        }
        .ds-range-input::-moz-range-thumb {
            width: 12px; height: 12px; border-radius: 50%;
            background: var(--dst-on-accent); border: 2px solid var(--dst-accent);
            box-shadow: var(--dsp-shadow-xs); cursor: pointer;
        }
        .ds-range-input::-moz-range-track { height: 4px; border-radius: 2px; background: transparent; }
        .ds-range-input:focus-visible { box-shadow: 0 0 0 3px var(--dsp-ring); }
        .ds-range-input:disabled { cursor: not-allowed; }
        .ds-range-value {
            min-width: 52px; text-align: right;
            font-size: 13px; font-variant-numeric: tabular-nums; color: var(--dst-fg);
        }

        /* 拖动滑轨时的「透视模式」：把遮罩与面板整体隐形，只留正在拖动的那条滑轨，
           调宽度的同时能直接看到对话区真实宽度。开关由 JS 控制在
           #ds-control-panel-overlay.ds-peek + .ds-peek-target 上，松开即整体复原。 */
        #ds-control-panel-overlay.ds-peek {
            background: transparent !important;
            -webkit-backdrop-filter: none !important;
            backdrop-filter: none !important;
        }
        #ds-control-panel-overlay.ds-peek .ds-panel,
        #ds-control-panel-overlay.ds-peek .ds-p-sidebar,
        #ds-control-panel-overlay.ds-peek .ds-p-main,
        #ds-control-panel-overlay.ds-peek .ds-p-topbar {
            background: none !important;
            border-color: transparent !important;
            box-shadow: none !important;
        }
        /* 只关可见性、保留布局：滑轨仍停在原位，拖动中的指针不会因重排而脱手 */
        #ds-control-panel-overlay.ds-peek .ds-panel,
        #ds-control-panel-overlay.ds-peek .ds-panel * { visibility: hidden; }
        #ds-control-panel-overlay.ds-peek .ds-panel .ds-peek-target,
        #ds-control-panel-overlay.ds-peek .ds-panel .ds-peek-target * { visibility: visible; }
        /* 悬浮滑轨自身补一层底，落在任意页面内容上都能看清。
           不给 padding：按下瞬间改盒子尺寸会让滑轨跳一下，改用不占布局的光晕。 */
        #ds-control-panel-overlay.ds-peek .ds-peek-target {
            background: var(--dst-card); border-radius: 999px;
            box-shadow: 0 0 0 8px var(--dst-card), var(--dsp-shadow-sm);
        }

        /* 自定义下拉（深浅自适应）—— 描边/圆角/焦点环与弹窗控件同源 */
        .ds-custom-select { position: relative; min-width: 178px; }
        .ds-custom-select-trigger {
            width: 100%; padding: 9px 30px 9px 12px;
            border: 1px solid var(--dst-line); border-radius: var(--dst-control-radius);
            background: var(--dst-card); color: var(--dst-fg);
            font-size: 14px; font-family: inherit; cursor: pointer;
            text-align: left; outline: none;
            transition: border-color 120ms cubic-bezier(.2, 0, 0, 1), box-shadow 120ms cubic-bezier(.2, 0, 0, 1);
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%23888888' d='M6 8L1 3h10z'/%3E%3C/svg%3E");
            background-repeat: no-repeat; background-position: right 11px center;
            -webkit-appearance: none; appearance: none;
        }
        .ds-custom-select-trigger:focus { border-color: var(--dst-accent); box-shadow: 0 0 0 3px var(--dsp-ring); }
        .ds-custom-select-dropdown {
            position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 10002;
            background: var(--dst-card); border: 1px solid var(--dst-line);
            border-radius: var(--dst-control-radius); overflow: hidden;
            box-shadow: var(--dsp-shadow-sm), 0 8px 20px -12px rgba(0, 0, 0, .3);
            max-height: 210px; overflow-y: auto;
        }
        /* 向上展开（下方空间不足时由 JS 加类）—— 避免被滚动容器裁掉 */
        .ds-custom-select-dropdown.drop-up { top: auto; bottom: calc(100% + 6px); }
        .ds-custom-select-option {
            display: block; width: 100%; border: none; background: transparent; text-align: left; font-family: inherit;
            padding: 9px 12px; font-size: 14px; cursor: pointer;
            color: var(--dst-fg); transition: background-color 120ms cubic-bezier(.2, 0, 0, 1);
        }
        .ds-custom-select-option:hover { background: var(--dst-soft); }
        .ds-custom-select-option:focus-visible { outline: 2px solid var(--dst-fg); outline-offset: -3px; }
        .ds-custom-select-option.active { background: var(--dst-hover); font-weight: 600; }

        /* 底部操作条 */
        .ds-p-footer {
            flex-shrink: 0; display: flex; align-items: center; justify-content: space-between;
            padding: 16px 32px; border-top: 1px solid var(--dst-line);
            background: var(--dst-bg);
        }
        .ds-p-reset {
            background: transparent; border: none; padding: 8px 0; font-family: inherit;
            font-size: 12.5px; color: var(--dst-muted); cursor: pointer;
            user-select: none; -webkit-user-select: none; transition: color .15s;
        }
        .ds-p-reset:hover { color: var(--dst-accent); }
        .ds-p-btn {
            padding: 10px 26px; border: 1px solid var(--dst-accent); border-radius: var(--dst-control-radius);
            background: var(--dst-accent); color: var(--dst-on-accent);
            font-size: 14px; font-weight: 600; font-family: inherit; cursor: pointer;
            box-shadow: var(--dsp-shadow-xs);
            transition: background-color 120ms cubic-bezier(.2, 0, 0, 1), border-color 120ms cubic-bezier(.2, 0, 0, 1), box-shadow 120ms cubic-bezier(.2, 0, 0, 1), transform 120ms cubic-bezier(.2, 0, 0, 1);
        }
        .ds-p-btn:hover { background: var(--dsp-accent-deep); border-color: var(--dsp-accent-deep); box-shadow: var(--dsp-shadow-sm); transform: translateY(-1px); }
        .ds-p-btn:active { transform: translateY(0); box-shadow: var(--dsp-shadow-xs); }
        .ds-p-btn:focus, .ds-p-btn:focus-visible { outline: 0; box-shadow: 0 0 0 3px var(--dsp-ring); }

        /* 对话导出：设置页内的执行按钮（次级描边按钮，与弹窗 .ds-md-dlg-cancel 同圆角/同缓动） */
        .ds-md-export-run {
            padding: 9px 18px; border: 1px solid var(--dst-accent); border-radius: var(--dst-control-radius);
            background: transparent; color: var(--dst-accent);
            font-size: 14px; font-weight: 600; font-family: inherit; cursor: pointer;
            transition: background-color 120ms cubic-bezier(.2, 0, 0, 1), color 120ms cubic-bezier(.2, 0, 0, 1), box-shadow 120ms cubic-bezier(.2, 0, 0, 1), transform 120ms cubic-bezier(.2, 0, 0, 1);
            white-space: nowrap;
        }
        .ds-md-export-run:hover { background: var(--dst-accent); color: var(--dst-on-accent); box-shadow: var(--dsp-shadow-xs); transform: translateY(-1px); }
        .ds-md-export-run:active { transform: translateY(0); }
        .ds-md-export-run:focus, .ds-md-export-run:focus-visible { outline: 0; box-shadow: 0 0 0 3px var(--dsp-ring); }

        /* ==================== 对话导出：勾选模式 + 两步模态框 ====================
           这些元素挂在 body 上（不在 .ds-panel 内），故不继承 --dsp-* 变量，
           单独定义一组 --ds-md-* 变量并做深色主题覆盖。
           取值参照一套统一的设计令牌（品牌色 / 圆角 / 阴影 / 动效）。

           ⚠ 变量必须定义在 **body** 上，不能只挂在 .ds-md-controls/.ds-md-modal 上：
           勾选态的高亮（.ds-md-msg-selected）与复选框（.ds-md-cb-wrap/.ds-md-checkbox）
           是插进消息列表的，**并不位于那些容器内部**；一旦取不到变量，var() 会失效，
           整条声明被浏览器丢弃 —— 表现为「类名加上了但边框/阴影/背景全没有」。
           （自定义属性会继承，故挂 body 即可覆盖全部 .ds-md-* 元素；名称带前缀，不污染页面。） */
        body {
            --ds-md-surface: #ffffff;
            --ds-md-surface-2: #f8fafc;
            --ds-md-text: #181d26;
            --ds-md-sub: rgba(24, 29, 38, .78);
            --ds-md-tertiary: rgba(24, 29, 38, .58);
            --ds-md-border: #e0e2e6;
            --ds-md-border-strong: rgba(24, 29, 38, .18);
            --ds-md-accent: #1b61c9;
            --ds-md-accent-hover: #164fa8;
            --ds-md-accent-soft: rgba(27, 97, 201, .1);
            --ds-md-danger: #c24141;
            --ds-md-ring: rgba(27, 97, 201, .22);
            --ds-md-overlay: rgba(248, 251, 255, .74);
            --ds-md-shadow-xs: 0 0 1px rgba(0, 0, 0, .18), 0 1px 2px rgba(45, 127, 249, .18);
            --ds-md-shadow-sm: 0 0 1px rgba(0, 0, 0, .18), 0 1px 3px rgba(45, 127, 249, .22);
        }
        /* 字体与文字色只作用于自有组件，绝不落到 body 上（否则会改掉整站排版） */
        .ds-md-controls, .ds-md-modal, .ds-md-notice {
            font-family: system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
            color: var(--ds-md-text);
        }
        body.dark {
            --ds-md-surface: rgba(15, 23, 34, .94);
            --ds-md-surface-2: rgba(21, 31, 46, .94);
            --ds-md-text: #eef3fb;
            --ds-md-sub: rgba(238, 243, 251, .76);
            --ds-md-tertiary: rgba(238, 243, 251, .56);
            --ds-md-border: rgba(216, 225, 240, .14);
            --ds-md-border-strong: rgba(216, 225, 240, .2);
            --ds-md-accent-soft: rgba(27, 97, 201, .24);
            --ds-md-overlay: rgba(8, 13, 20, .82);
            --ds-md-shadow-xs: 0 0 1px rgba(0, 0, 0, .28), 0 1px 2px rgba(45, 127, 249, .24);
            --ds-md-shadow-sm: 0 2px 4px rgba(0, 0, 0, .34), 0 10px 24px -20px rgba(45, 127, 249, .22);
        }
        .ds-md-controls *, .ds-md-controls *::before, .ds-md-controls *::after,
        .ds-md-modal *, .ds-md-modal *::before, .ds-md-modal *::after,
        .ds-md-notice *, .ds-md-notice *::before, .ds-md-notice *::after { box-sizing: border-box; }
        /* 勾选态元素只给「自身」设 box-sizing —— 不可波及后代：
           .ds-md-msg-selected 圈住的是整条消息（含表格 / 代码块），改其后代盒模型会破坏页面排版 */
        .ds-md-msg-selected, .ds-md-cb-wrap, .ds-md-checkbox { box-sizing: border-box; }

        /* 勾选态：隐藏表格内导出按钮（避免与勾选交互抢注意力） */
        .ds-md-selection-active .table-internal-buttons { display: none !important; }

        /* 勾选态控制条 —— 通栏贴底 + 毛玻璃 */
        .ds-md-controls {
            position: fixed; left: 0; right: 0; bottom: 0; z-index: 10003;
            display: flex; justify-content: center; align-items: center; gap: 12px;
            padding: 12px;
            background: color-mix(in srgb, var(--ds-md-surface) 82%, var(--ds-md-surface-2) 18%);
            border-top: 1px solid var(--ds-md-border);
            box-shadow: var(--ds-md-shadow-xs);
            -webkit-backdrop-filter: saturate(180%) blur(4px);
            backdrop-filter: saturate(180%) blur(4px);
        }
        .ds-md-controls button {
            font: inherit; font-size: 14px; font-weight: 600;
            padding: 10px 20px; border-radius: 12px;
            border: 1px solid var(--ds-md-border);
            background: var(--ds-md-surface); color: var(--ds-md-text);
            cursor: pointer; white-space: nowrap;
            transition: background-color 120ms cubic-bezier(.2, 0, 0, 1), border-color 120ms cubic-bezier(.2, 0, 0, 1), color 120ms cubic-bezier(.2, 0, 0, 1), transform 120ms cubic-bezier(.2, 0, 0, 1), box-shadow 120ms cubic-bezier(.2, 0, 0, 1);
        }
        .ds-md-controls .ds-md-select-all:hover:not(:disabled),
        .ds-md-controls .ds-md-select-user:hover:not(:disabled),
        .ds-md-controls .ds-md-select-ai:hover:not(:disabled) {
            background: var(--ds-md-surface-2); border-color: var(--ds-md-border-strong); box-shadow: var(--ds-md-shadow-xs);
        }
        .ds-md-controls button:disabled { cursor: not-allowed; opacity: .55; box-shadow: none; }
        .ds-md-controls button:focus, .ds-md-controls button:focus-visible { outline: 0; }
        .ds-md-controls .ds-md-export-selected {
            background: var(--ds-md-accent); border-color: var(--ds-md-accent); color: #fff;
            box-shadow: var(--ds-md-shadow-xs);
        }
        .ds-md-controls .ds-md-export-selected:hover:not(:disabled) {
            background: var(--ds-md-accent-hover); border-color: var(--ds-md-accent-hover); box-shadow: var(--ds-md-shadow-sm);
        }
        .ds-md-controls .ds-md-export-selected:active:not(:disabled) { transform: scale(.98); }
        .ds-md-controls .ds-md-export-selected:disabled {
            background: var(--ds-md-surface-2); border-color: var(--ds-md-border); color: var(--ds-md-tertiary);
        }
        .ds-md-controls .ds-md-cancel-sel {
            background: transparent; border-color: transparent; color: var(--ds-md-sub);
        }
        .ds-md-controls .ds-md-cancel-sel:hover { background: var(--ds-md-surface-2); }
        /* 提示文字贴在「取消」按钮右侧 */
        .ds-md-controls .ds-md-cancel-wrap { position: relative; display: inline-flex; align-items: center; }
        .ds-md-controls .ds-md-sel-hint {
            position: absolute; left: calc(100% + 10px); top: 50%; transform: translateY(-50%);
            white-space: nowrap; pointer-events: none; line-height: 1;
            font-size: 13px; font-weight: 600; color: var(--ds-md-danger, #c24141);
        }
        .ds-md-controls .ds-md-sel-hint.is-ok { color: var(--ds-md-sub); font-weight: 500; }

        /* 扫描中：隐藏复选框（避免勾到半成品） */
        .ds-md-selection-scanning .ds-md-cb-wrap { display: none !important; }

        /* 右上角提示条（毛玻璃底 + 旋转环 + 滑入/滑出动画） */
        @keyframes dsMdNoticeIn { from { opacity: 0; transform: translateX(20px) scale(.95); } to { opacity: 1; transform: translateX(0) scale(1); } }
        @keyframes dsMdNoticeOut { from { opacity: 1; transform: translateX(0) scale(1); } to { opacity: 0; transform: translateX(20px) scale(.95); } }
        @keyframes dsMdNoticeSpin { to { transform: rotate(360deg); } }
        .ds-md-notice {
            position: fixed; top: 18px; right: 18px; z-index: 10005;
            max-width: min(360px, calc(100vw - 24px));
            padding: 10px 14px;
            background: color-mix(in srgb, var(--ds-md-surface) 88%, var(--ds-md-surface-2) 12%);
            -webkit-backdrop-filter: saturate(165%) blur(4px);
            backdrop-filter: saturate(165%) blur(4px);
            border: 1px solid var(--ds-md-border);
            border-radius: 16px;
            box-shadow: var(--ds-md-shadow-xs);
            color: var(--ds-md-text);
            transform-origin: right center;
            animation: dsMdNoticeIn 280ms cubic-bezier(.16, 1, .3, 1) forwards;
        }
        .ds-md-notice.closing { animation: dsMdNoticeOut 180ms cubic-bezier(.2, 0, 0, 1) forwards; pointer-events: none; }
        .ds-md-notice-content { display: flex; align-items: center; gap: 10px; min-width: 0; }
        .ds-md-notice-spinner { width: 20px; height: 20px; flex: none; display: flex; align-items: center; justify-content: center; }
        .ds-md-notice-ring {
            box-sizing: border-box; width: 100%; height: 100%;
            border: 2px solid var(--ds-md-border);
            border-top-color: var(--ds-md-accent);
            border-right-color: var(--ds-md-accent-soft);
            border-radius: 50%;
            animation: dsMdNoticeSpin .9s linear infinite;
        }
        .ds-md-notice-message { font-size: 14px; font-weight: 600; line-height: 1.35; letter-spacing: .1px; word-break: break-word; }
        @media (max-width: 640px) {
            .ds-md-notice { top: 12px; right: 12px; max-width: calc(100vw - 16px); padding: 9px 12px; border-radius: 12px; }
            .ds-md-notice-spinner { width: 18px; height: 18px; }
        }

        /* 每条消息的复选框（右上/左上角） */
        .ds-md-cb-wrap { position: absolute; z-index: 10; }
        .ds-md-cb-wrap.ds-md-cb-user { top: 5px; left: 5px; }
        .ds-md-cb-wrap.ds-md-cb-ai { top: 5px; right: 5px; }
        .ds-md-checkbox {
            appearance: none; -webkit-appearance: none; width: 20px; height: 20px; margin: 0;
            border: 2px solid var(--ds-md-text); border-radius: 8px;
            background-color: var(--ds-md-surface); cursor: pointer; position: relative;
            transition: background-color 160ms ease, border-color 160ms ease, box-shadow 160ms ease;
        }
        .ds-md-checkbox:hover { border-color: var(--ds-md-accent); }
        .ds-md-checkbox:checked {
            background-color: var(--ds-md-accent); border-color: var(--ds-md-accent);
            box-shadow: var(--ds-md-shadow-xs);
        }
        .ds-md-checkbox:checked::after {
            content: "✔"; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
            color: #f9fcff; font-size: 14px; line-height: 1;
        }

        /* 选中高亮（用户右对齐气泡 / AI 居中） */
        .ds-md-msg-selected {
            border: 2px solid var(--ds-md-border-strong) !important;
            border-radius: 12px;
            box-shadow: 0 0 0 3px color-mix(in srgb, var(--ds-md-border-strong) 60%, transparent 40%);
            background-color: color-mix(in srgb, var(--ds-md-surface-2) 82%, transparent 18%);
            padding-top: 10px; padding-bottom: 10px;
            position: relative; overflow: hidden; box-sizing: border-box;
        }
        .ds-md-msg-selected.ds-md-msg-user {
            display: block; width: fit-content; max-width: min(850px, 100%);
            margin-left: auto; margin-right: 0; word-wrap: break-word;
            border-color: var(--ds-md-border) !important;
            box-shadow: 0 0 0 3px color-mix(in srgb, var(--ds-md-border) 72%, transparent 28%);
            background-color: color-mix(in srgb, var(--ds-md-surface-2) 90%, transparent 10%);
        }
        .ds-md-msg-selected.ds-md-msg-ai {
            max-width: 850px; padding-top: 20px; margin-left: auto; margin-right: auto;
            word-wrap: break-word;
            border-color: var(--ds-md-accent) !important;
            box-shadow: 0 0 0 3px color-mix(in srgb, var(--ds-md-accent) 62%, transparent 38%);
            background-color: color-mix(in srgb, var(--ds-md-accent) 6%, var(--ds-md-surface-2) 94%);
        }

        /* 两步模态框 —— 780px 宽 / 24px 圆角 / 浅色毛玻璃遮罩 / 滑入动画 */
        @keyframes dsMdOverlayIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes dsMdDialogIn { from { opacity: 0; transform: scale(.94) translateY(16px); } to { opacity: 1; transform: scale(1) translateY(0); } }
        @keyframes dsMdStepIn { from { opacity: 0; transform: translateX(24px); } to { opacity: 1; transform: translateX(0); } }
        @keyframes dsMdStepBack { from { opacity: 0; transform: translateX(-24px); } to { opacity: 1; transform: translateX(0); } }
        .ds-md-modal {
            position: fixed; inset: 0; z-index: 10000;
            display: flex; align-items: center; justify-content: center;
            background: var(--ds-md-overlay);
            -webkit-backdrop-filter: saturate(160%) blur(4px);
            backdrop-filter: saturate(160%) blur(4px);
            animation: dsMdOverlayIn 180ms cubic-bezier(.2, 0, 0, 1) forwards;
        }
        .ds-md-dialog {
            width: 92%; max-width: 780px; max-height: 80vh;
            display: flex; flex-direction: column; overflow: hidden;
            background: var(--ds-md-surface);
            border: 1px solid var(--ds-md-border);
            border-radius: 24px;
            box-shadow: var(--ds-md-shadow-xs);
            animation: dsMdDialogIn 280ms cubic-bezier(.16, 1, .3, 1) forwards;
        }
        .ds-md-dlg-header {
            display: flex; align-items: center; justify-content: space-between;
            gap: 12px; padding: 20px 28px;
        }
        .ds-md-dlg-title { margin: 0; font-size: 18px; font-weight: 600; letter-spacing: .1px; color: var(--ds-md-text); }
        .ds-md-dlg-close {
            width: 32px; height: 32px; display: grid; place-items: center; flex: none;
            border: 0; background: transparent; cursor: pointer; padding: 0;
            font-size: 15px; line-height: 1; color: var(--ds-md-sub);
            border-radius: 8px;
            transition: background-color 120ms cubic-bezier(.2, 0, 0, 1), color 120ms cubic-bezier(.2, 0, 0, 1), box-shadow 120ms cubic-bezier(.2, 0, 0, 1);
        }
        .ds-md-dlg-close:hover { background: var(--ds-md-surface-2); color: var(--ds-md-text); box-shadow: var(--ds-md-shadow-xs); }
        .ds-md-dlg-close:focus, .ds-md-dlg-close:focus-visible { outline: 0; }
        .ds-md-dlg-body { padding: 12px 32px 32px; overflow-y: auto; flex: 1; min-height: 0; }
        .ds-md-step-content { display: flex; flex-direction: column; }
        .ds-md-step-template.step-slide-in { animation: dsMdStepIn .3s cubic-bezier(.16, 1, .3, 1) forwards; }
        .ds-md-step-content.step-slide-back { animation: dsMdStepBack .25s cubic-bezier(.16, 1, .3, 1) forwards; }
        .ds-md-dlg-sub {
            margin: 0 0 24px; text-align: center;
            font-size: 14px; font-weight: 500; line-height: 1.4; color: var(--ds-md-sub);
        }
        .ds-md-field { margin-bottom: 18px; }
        .ds-md-field-label { font-size: 12px; font-weight: 600; color: var(--ds-md-sub); margin-bottom: 8px; letter-spacing: .02em; }

        /* 格式按钮：与格式数等宽的大卡（48px 图标 + 28px 内边距 + hover 上浮） */
        .ds-md-format-options { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; }
        .ds-md-fmt-btn {
            display: flex; flex-direction: column; align-items: center; justify-content: center;
            padding: 28px 20px; cursor: pointer; font: inherit;
            border: 1px solid var(--ds-md-border); border-radius: 16px;
            background: var(--ds-md-surface-2); color: var(--ds-md-text);
            position: relative; user-select: none;
            transition: transform 180ms cubic-bezier(.2, 0, 0, 1), border-color 180ms cubic-bezier(.2, 0, 0, 1), background-color 180ms cubic-bezier(.2, 0, 0, 1), box-shadow 180ms cubic-bezier(.2, 0, 0, 1), color 180ms cubic-bezier(.2, 0, 0, 1);
        }
        .ds-md-fmt-btn::before {
            content: ""; width: 48px; height: 48px; margin-bottom: 14px; border-radius: 10px;
            background-color: #322b26;   /* Markdown 品牌底色 */
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%23ffffff'%3E%3Cpath d='M20.56 18H3.44C2.65 18 2 17.37 2 16.59V7.41C2 6.63 2.65 6 3.44 6h17.12c.79 0 1.44.63 1.44 1.41v9.18c0 .78-.65 1.41-1.44 1.41M6.81 15.19v-3.66l1.92 2.35 1.92-2.35v3.66h1.93V8.81h-1.93l-1.92 2.35-1.92-2.35H4.89v6.38h1.92M19.69 12h-1.92V8.81h-1.92V12h-1.93l2.89 3.28z'/%3E%3C/svg%3E");
            background-repeat: no-repeat; background-position: center; background-size: 30px 30px;
        }
        .ds-md-fmt-btn > span { font-size: 14px; font-weight: 600; color: var(--ds-md-text); transition: color 180ms cubic-bezier(.2, 0, 0, 1); }
        /* JSON 图标：花括号描边（同尺寸同圆角，只换底色与字形，视觉权重与 Markdown 对齐） */
        .ds-md-fmt-btn[data-format="json"]::before {
            background-color: #2b3947;   /* JSON 冷灰底色 */
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23ffffff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M10 4C7.5 4 7 5.5 7 8v1.5c0 1.4-.9 2.5-2.5 2.5 1.6 0 2.5 1.1 2.5 2.5V16c0 2.5.5 4 3 4'/%3E%3Cpath d='M14 4c2.5 0 3 1.5 3 4v1.5c0 1.4.9 2.5 2.5 2.5-1.6 0-2.5 1.1-2.5 2.5V16c0 2.5-.5 4-3 4'/%3E%3C/svg%3E");
            background-size: 26px 26px;
        }
        .ds-md-fmt-btn:hover, .ds-md-fmt-btn.is-active {
            border-color: var(--ds-md-accent);
            background: color-mix(in srgb, var(--ds-md-accent-soft) 60%, var(--ds-md-surface-2) 40%);
            transform: translateY(-1px); box-shadow: var(--ds-md-shadow-xs);
        }
        .ds-md-fmt-btn:hover > span, .ds-md-fmt-btn.is-active > span { color: var(--ds-md-accent); }
        .ds-md-fmt-btn:active { transform: translateY(0); }
        .ds-md-fmt-btn:focus, .ds-md-fmt-btn:focus-visible { outline: 0; }

        /* 页脚小开关（自绘 44×24 胶囊） */
        .ds-md-switch {
            appearance: none; -webkit-appearance: none;
            position: relative; flex: none;
            width: 44px; height: 24px; margin: 0;
            border: 1px solid var(--ds-md-border);
            border-radius: 12px; cursor: pointer;
            background-color: color-mix(in srgb, var(--ds-md-border) 78%, var(--ds-md-surface) 22%);
            transition: background-color 180ms cubic-bezier(.2, 0, 0, 1), border-color 180ms cubic-bezier(.2, 0, 0, 1), box-shadow 180ms cubic-bezier(.2, 0, 0, 1);
        }
        .ds-md-switch::before {
            content: ""; position: absolute; top: calc(50% - 9px); left: 1px;
            width: 18px; height: 18px; border-radius: 50%;
            background-color: var(--ds-md-surface);
            box-shadow: var(--ds-md-shadow-xs);
            transition: transform 180ms cubic-bezier(.2, 0, 0, 1);
        }
        .ds-md-switch:checked { background-color: var(--ds-md-accent); border-color: var(--ds-md-accent); }
        .ds-md-switch:checked::before { transform: translateX(20px); }
        .ds-md-switch:focus-visible { outline: 0; box-shadow: 0 0 0 3px var(--ds-md-ring); }

        .ds-md-opt { display: inline-flex; align-items: center; gap: 8px; padding: 5px 0; font-size: 14px; font-weight: 500; cursor: pointer; white-space: nowrap; }
        .ds-md-hint { font-size: 11.5px; color: var(--ds-md-tertiary); font-style: normal; font-weight: 400; }

        .ds-md-back {
            display: inline-flex; align-items: center; gap: 6px; align-self: flex-start;
            font: inherit; font-size: 13px; font-weight: 600; padding: 6px 12px 6px 8px;
            margin: 0; cursor: pointer; border: 0; background: transparent; color: var(--ds-md-sub);
            border-radius: 8px; transition: background-color .2s ease, color .2s ease;
        }
        .ds-md-back:hover { background: var(--ds-md-surface-2); color: var(--ds-md-text); }
        .ds-md-back:focus, .ds-md-back:focus-visible { outline: 0; }
        .ds-md-tpl-head { display: flex; align-items: center; margin-bottom: 16px; }
        .ds-md-tpl-sub { flex: 1; padding-right: 60px; margin: 0; }   /* 右侧留白以抵消返回按钮，保持居中 */
        /* 模板网格：固定两列（repeat(2, 1fr)） */
        .ds-md-template-options { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
        .ds-md-template-card {
            position: relative; display: flex; flex-direction: column; overflow: hidden;
            padding: 0; width: 100%; text-align: left; font: inherit; cursor: pointer;
            border: 1px solid var(--ds-md-border); border-radius: 16px;
            background: var(--ds-md-surface); color: var(--ds-md-text);
            transition: border-color .25s cubic-bezier(.2, 0, 0, 1), transform .25s cubic-bezier(.2, 0, 0, 1), box-shadow .25s cubic-bezier(.2, 0, 0, 1);
        }
        .ds-md-template-card:hover { border-color: var(--ds-md-accent); transform: translateY(-1px); box-shadow: 0 2px 8px rgba(0, 0, 0, .08); }
        .ds-md-template-card:active { transform: translateY(0); }
        .ds-md-template-card.is-remembered { border-color: var(--ds-md-accent); }
        .ds-md-template-card.is-remembered::after {
            content: "上次选择"; position: absolute; top: 8px; right: 8px; z-index: 2;
            padding: 2px 7px; border-radius: 999px;
            background: var(--ds-md-accent); color: #fff; font-size: 10px; font-weight: 600;
        }

        /* 预览区：固定 132px 高 + 底部渐隐 */
        .ds-md-pv {
            position: relative; height: 132px; padding: 12px 14px; overflow: hidden;
            background: color-mix(in srgb, var(--ds-md-surface-2) 84%, var(--ds-md-surface) 16%);
        }
        .ds-md-pv::after {
            content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 28px; z-index: 1;
            pointer-events: none;
            background: linear-gradient(to bottom, transparent, color-mix(in srgb, var(--ds-md-surface-2) 84%, var(--ds-md-surface) 16%));
        }
        .ds-md-template-card:hover .ds-md-pv {
            background: color-mix(in srgb, var(--ds-md-surface-2) 92%, var(--ds-md-surface) 8%);
        }
        .ds-md-template-card:hover .ds-md-pv::after {
            background: linear-gradient(to bottom, transparent, color-mix(in srgb, var(--ds-md-surface-2) 92%, var(--ds-md-surface) 8%));
        }
        /* 缩微排版：整体 9px 起步，标题 11→9.5 递减 */
        .ds-md-pv-line, .ds-md-pv-c { font-size: 9px; line-height: 1.55; color: var(--ds-md-sub); }
        .ds-md-pv-line { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin: 0; padding: 0; }
        .ds-md-pv-line--h1 { font-size: 11px; font-weight: 800; color: var(--ds-md-text); margin-bottom: 1px; letter-spacing: -.01em; }
        .ds-md-pv-line--bold { font-weight: 700; color: var(--ds-md-text); }
        .ds-md-pv-line--accent { color: var(--ds-md-accent); }
        .ds-md-pv-gap { height: 5px; }
        .ds-md-pv-div { height: 1px; margin: 5px 0; background: var(--ds-md-border); }
        .ds-md-pv-sec { margin-bottom: 3px; }
        .ds-md-pv-c { overflow: hidden; }
        .ds-md-pv-c--muted { color: var(--ds-md-sub); opacity: .78; font-size: 8.5px; }
        .ds-md-pv-c p { margin: 2px 0; line-height: 1.5; }
        .ds-md-pv-c blockquote, .ds-md-pv-c ul, .ds-md-pv-c ol { margin: 2px 0; padding-left: 12px; font-size: 8.5px; }
        .ds-md-pv-c ul, .ds-md-pv-c ol { list-style-position: inside; }
        .ds-md-pv-c li { margin: 1px 0; line-height: 1.4; }
        .ds-md-pv-c blockquote { border-left: 2px solid var(--ds-md-accent); padding-left: 6px; }
        .ds-md-pv-c strong, .ds-md-pv-c b { font-weight: 700; color: var(--ds-md-text); }
        .ds-md-pv-c em, .ds-md-pv-c i { font-style: italic; }
        .ds-md-pv-c h1, .ds-md-pv-c h2, .ds-md-pv-c h3, .ds-md-pv-c h4, .ds-md-pv-c h5, .ds-md-pv-c h6 {
            margin: 3px 0 2px; line-height: 1.3; font-weight: 700; color: var(--ds-md-text);
        }
        .ds-md-pv-c h1 { font-size: 11px; }
        .ds-md-pv-c h2 { font-size: 10.5px; }
        .ds-md-pv-c h3 { font-size: 10px; }
        .ds-md-pv-c h4, .ds-md-pv-c h5, .ds-md-pv-c h6 { font-size: 9.5px; }
        .ds-md-pv-c code {
            font-family: Consolas, Monaco, monospace; font-size: 8px;
            padding: 1px 3px; border-radius: 2px;
            background: color-mix(in srgb, var(--ds-md-surface-2) 88%, var(--ds-md-surface) 12%);
        }
        .ds-md-pv-c pre {
            margin: 2px 0; padding: 3px 5px; border-radius: 3px;
            font-size: 7.5px; line-height: 1.4;
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
            background: color-mix(in srgb, var(--ds-md-surface-2) 88%, var(--ds-md-surface) 12%);
        }
        .ds-md-pv-c table { font-size: 7.5px; border-collapse: collapse; margin: 2px 0; }
        .ds-md-pv-c td, .ds-md-pv-c th { border: 1px solid var(--ds-md-border); padding: 2px 4px; }
        .ds-md-pv-c th { font-weight: 700; background: color-mix(in srgb, var(--ds-md-surface-2) 92%, transparent 8%); }
        .ds-md-pv-quote {
            font-size: 8.5px; line-height: 1.5; color: var(--ds-md-sub);
            margin: 1px 0 2px; padding: 3px 0 3px 8px;
            border-left: 2px solid var(--ds-md-accent); border-radius: 0 3px 3px 0;
            background: color-mix(in srgb, var(--ds-md-accent) 8%, transparent 92%);
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .ds-md-pv-card {
            margin-bottom: 5px; padding: 6px 10px;
            border: 1px solid var(--ds-md-border); border-radius: 8px;
            background: color-mix(in srgb, var(--ds-md-surface) 70%, var(--ds-md-surface-2) 30%);
        }
        .ds-md-pv-card:last-child { margin-bottom: 0; }

        /* 信息区：名称 + 描述两行 */
        .ds-md-tpl-info { padding: 10px 14px 12px; border-top: 1px solid var(--ds-md-border); }
        .ds-md-tpl-name { display: block; margin-bottom: 3px; font-size: 13px; font-weight: 600; transition: color .25s ease; }
        .ds-md-template-card:hover .ds-md-tpl-name { color: var(--ds-md-accent); }
        .ds-md-tpl-desc { display: block; font-size: 12px; line-height: 1.5; color: var(--ds-md-sub); transition: color .25s ease; }
        .ds-md-template-card:hover .ds-md-tpl-desc { opacity: .92; }

        /* 页脚：左侧选项区 / 右侧动作区 */
        .ds-md-dlg-footer {
            display: flex; align-items: center; justify-content: space-between; gap: 12px;
            padding: 8px 32px 24px; flex-wrap: wrap;
        }
        .ds-md-footer-left { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
        .ds-md-remember {
            display: inline-flex; align-items: center; gap: 8px; padding: 5px 0;
            font-size: 12px; font-weight: 500; line-height: 1.35; color: var(--ds-md-tertiary); cursor: pointer;
        }
        .ds-md-remember[hidden] { display: none; }
        .ds-md-remember input {
            width: 16px; height: 16px; flex: none; margin: 0; cursor: pointer;
            accent-color: var(--ds-md-accent);
        }
        .ds-md-dlg-actions[hidden] { display: none; }
        .ds-md-dlg-cancel {
            font: inherit; font-size: 14px; font-weight: 600;
            padding: 10px 36px; border-radius: 12px; cursor: pointer;
            border: 1px solid var(--ds-md-border);
            background: var(--ds-md-surface-2); color: var(--ds-md-sub);
            transition: background-color 120ms cubic-bezier(.2, 0, 0, 1), border-color 120ms cubic-bezier(.2, 0, 0, 1), color 120ms cubic-bezier(.2, 0, 0, 1), transform 120ms cubic-bezier(.2, 0, 0, 1), box-shadow 120ms cubic-bezier(.2, 0, 0, 1);
        }
        .ds-md-dlg-cancel:hover {
            border-color: var(--ds-md-border-strong); color: var(--ds-md-text);
            transform: translateY(-1px); box-shadow: var(--ds-md-shadow-xs);
        }
        .ds-md-dlg-cancel:active { transform: translateY(0); }
        .ds-md-dlg-cancel:focus, .ds-md-dlg-cancel:focus-visible { outline: 0; }

        /* 窄屏（≤640px）：页脚纵向、模板大卡单列（两列格式卡在 340px 宽度内仍可并排） */
        @media (max-width: 640px) {
            .ds-md-dlg-header { padding: 16px 18px; }
            .ds-md-dlg-body { padding: 10px 18px 22px; }
            .ds-md-dlg-footer { padding: 6px 18px 18px; flex-direction: column; align-items: stretch; }
            .ds-md-dlg-actions { display: flex; justify-content: center; }
            .ds-md-fmt-btn { padding: 20px 14px; }
            .ds-md-template-options { grid-template-columns: 1fr; }
        }

        @media (prefers-reduced-motion: reduce) {
            #ds-control-panel-overlay, .ds-panel, .ds-panel *, .ds-panel *::before {
                animation: none !important; transition: none !important;
            }
        }
        /* 横向标签条始终只占一行，给滚动内容留出空间。 */
        @media (max-width: 760px) {
            .ds-panel { flex-direction: column; height: 94dvh; border-radius: 22px; }
            .ds-p-sidebar {
                width: 100%; flex-direction: row; padding: 10px; overflow-x: auto;
                border-bottom: 1px solid var(--dst-line);
            }
            .ds-p-logo, .ds-p-nav-divider { display: none; }
            .ds-p-nav { width: auto; flex: none; }
            .ds-p-nav-bd { padding: 8px 10px; }
            .ds-p-main { min-height: 0; }
            .ds-p-footer { padding: 12px 16px; }
            .ds-p-scroll { padding: 20px 16px 24px; }
            .ds-p-card { padding: 2px 14px; }
            .ds-setting-item:not(:has(.ds-switch)) { flex-direction: column; align-items: stretch; gap: 10px; }
            .ds-setting-ctrl { margin-left: 0; }
            .ds-custom-select { min-width: 0; }
            .ds-range-input { flex: 1; width: auto; }
        }

        /* 宽屏模式 — 只加宽消息区（设置面板「宽屏模式」的定义：消息区加宽，宽度可调）。
           数值不写死：JS 按滑轨设定写 --ds-wide-max-width（840–1320px，默认 1000），
           这里只负责把消息列表的 --message-list-max-width 覆盖成它 —— 拖动滑轨无需刷新页面。
           作用域：只匹配聊天消息列表，不碰输入区（输入区继承 :root 的 840px，
           这是功能定义边界，不是遗漏）。:has() 用于官网把变量引用移出内联 style 后仍能命中；
           旧的内联 style 子串条件保留为兜底。 */
        html.ds-wide-screen .ds-virtual-list--printable .ds-virtual-list-items,
        html.ds-wide-screen .ds-virtual-list .ds-virtual-list-items:has(.ds-message),
        html.ds-wide-screen [class*="ds-virtual-list-items"]:has(.ds-markdown),
        html.ds-wide-screen [class*="ds-virtual-list-items"][style*="--message-list-max-width"] {
            --message-list-max-width: var(--ds-wide-max-width, 1000px) !important;
        }

        /* 透明热区紧贴正文外侧；悬停或拖动时才显示短线和辅助线。 */
        .ds-width-grip {
            position: fixed; z-index: 5; transform: translate(-50%, -50%);
            width: 32px; cursor: ew-resize; user-select: none;
            color: #3268dd; opacity: 0; transition: opacity .14s;
        }
        .ds-width-grip::before, .ds-width-grip::after {
            content: ""; position: absolute; inset: 0 15px; border-radius: 4px;
            background: currentColor; opacity: 0; transition: opacity .14s;
        }
        .ds-width-grip::after { inset: 50% 14px auto; height: 48px; transform: translateY(-50%); opacity: 1; }
        .ds-width-grip:hover::before, .ds-wide-preview .ds-width-grip::before { opacity: .22; }
        body.dark .ds-width-grip { color: #91b4ff; }
        .ds-width-grip:hover, .ds-wide-preview .ds-width-grip { opacity: 1; }
        .ds-width-grip span {
            position: absolute; top: calc(50% - 58px); left: 50%; transform: translateX(-50%);
            font: 600 12px/24px system-ui; white-space: nowrap; padding: 0 8px;
            border-radius: 7px; background: #3268dd; color: white; pointer-events: none;
        }
        .ds-width-grip span:empty, .ds-md-selection-active .ds-width-grip,
        body:has(#ds-control-panel-overlay) .ds-width-grip { display: none; }
        html.ds-wide-preview, html.ds-wide-preview * { cursor: ew-resize !important; user-select: none !important; }

        /* 表格样式 — 公共布局（不涉及颜色，所有模式共用） */
        .ds-markdown table {
            opacity: 0;  /* 初始透明，JS 完成处理后再显示，消除闪烁 */
            transition: opacity 0.12s ease-in;
            table-layout: fixed;
            /* 宽度交给 JS 按列宽策略写内联 px；这里的 100% 只是首帧兜底。
               不能加 !important —— 否则会盖掉紧凑 / 横向滚动模式所需的 px 宽度 */
            width: 100%; border-collapse: separate !important;
            border-spacing: 0 !important; margin: 1em 0 !important;
            border-radius: 12px !important; overflow: hidden !important;
            box-shadow: 0 1px 3px rgba(0,0,0,0.05) !important; position: relative;
        }
        .ds-markdown th, .ds-markdown td {
            padding: 12px 16px !important;
            vertical-align: top !important; font-size: 14px !important; line-height: 1.5 !important;
        }
        .ds-markdown th {
            font-weight: 600 !important; letter-spacing: 0.02em !important;
        }
        /* 表头对齐：仅当用户显式选择「水平居中」时接管；默认不写 text-align，
           保留 Markdown 的 :--: / --: 语义（右对齐数字列等）。 */
        html.ds-table-head-center .ds-markdown th {
            text-align: center !important;
        }
        .ds-markdown tbody tr { transition: background-color 0.2s !important; }
        /* 横向滚动条 —— 按官网的两代容器分别处理。
           ① 新结构 .markdown-table-wrapper：表格专用容器、纵向不溢出，用的是**原生**滚动条
              （实测 15px），可以直接用 ::-webkit-scrollbar 美化（只声明 height，不声明 width）。
           ② 老结构 .ds-scroll-area：官网已设 scrollbar-width:none 隐藏原生条，并自绘
              .ds-scroll-area__horizontal-bar（8px，默认全透明）。这里只给它上色，
              **绝不能**在这个容器上写 ::-webkit-scrollbar（会唤醒被隐藏的原生条，实测 0 → 15px）。 */
        .ds-table-scroll-wrapper::-webkit-scrollbar { height: 10px; }
        .ds-table-scroll-wrapper::-webkit-scrollbar-track { background: transparent; }
        .ds-table-scroll-wrapper::-webkit-scrollbar-button { display: none; width: 0; height: 0; }
        .ds-table-scroll-wrapper::-webkit-scrollbar-corner { background: transparent; }
        .ds-table-scroll-wrapper::-webkit-scrollbar-thumb {
            background: rgba(128,128,128,0.34);
            border-radius: 999px;
            border: 2px solid transparent;
            background-clip: padding-box;
        }
        .ds-table-scroll-wrapper:hover::-webkit-scrollbar-thumb {
            background: rgba(128,128,128,0.52); background-clip: padding-box;
        }
        .ds-table-scroll-wrapper::-webkit-scrollbar-thumb:active {
            background: rgba(79,70,229,0.62); background-clip: padding-box;
        }

        /* 老结构的滚动宿主：官网用「padding-left 490.5px + margin-left -490.5px」做「全出血」，
           让宽表格可以滚进左右留白。但 **padding 属于滚动容器的可视区**，滚进去的内容不会被裁掉
           ⇒ 表格会画在正文之外的留白上（实测滚 300px 时表格左缘在 451px，而正文左边界 751px，
           看起来像浮在留白/顶层）。这里把 padding 与 margin 归零，让 overflow 的裁剪边界回到
           正文宽度：滚动时左侧滚出的部分被裁掉、右侧才进入，与普通滚动一致。
           只在溢出表格的宿主上生效（不溢出时不加这个类），不影响「紧凑」表格。 */
        .ds-table-scroll-host {
            padding-left: 0 !important;
            padding-right: 0 !important;
            margin-left: 0 !important;
        }

        /* 老结构的自绘横向条：官网把它做成「全透明热区」—— background 为透明，条本身仍占位、
           可拖拽，只是看不见（display 由官网按是否溢出控制，overflow 时是 block）。
           ⚠ 不要无条件上色：那会把「隐形热区」变成一条常显的灰条横贯正文
           （实测 3 个溢出表格的 bar 全部 display:block，上色后像一条浮在表格下方的装饰线）。
           正确做法：平时沿用官网的透明，仅在悬停 / 聚焦该滚动容器时才显形。
           ⚠ 本文件的 CSS 都在 GM_addStyle 的模板字面量里 —— 注释中不能出现反引号，否则会截断模板串。 */
        .ds-table-scroll-host .ds-scroll-area__horizontal-bar {
            border-radius: 999px !important;
            transition: background-color 0.18s ease;
            /* 溢出时常显一层极淡底色，提示「可横向滚动」；悬停 / 聚焦加深。
               历史版本完全透明，导致窄屏下表格被裁却没有任何可滚动提示。 */
            background: rgba(128,128,128,0.12) !important;
        }
        .ds-table-scroll-host:hover .ds-scroll-area__horizontal-bar,
        .ds-table-scroll-host:focus-within .ds-scroll-area__horizontal-bar {
            background: rgba(128,128,128,0.34) !important;
        }
        .ds-table-scroll-host .ds-scroll-area__horizontal-bar:active {
            background: rgba(79,70,229,0.62) !important;
        }

        @media screen {
            .ds-markdown thead.ds-follow-head {
                position: relative; z-index: 2;
                transform: translateY(var(--ds-head-y));
                background: #fff;
                box-shadow: 0 2px 4px rgba(0,0,0,.09);
            }
            body.dark .ds-markdown thead.ds-follow-head { background: #212121; }
        }

        /* === Plan A：透明叠加色（自动适应浅色/深色） === */
        html.ds-table-auto .ds-markdown th,
        html.ds-table-auto .ds-markdown td {
            border: 1px solid rgba(128,128,128,0.2) !important;
        }
        html.ds-table-auto .ds-markdown th {
            background: rgba(128,128,128,0.08) !important;
            border-bottom: 1px solid rgba(128,128,128,0.2) !important;
        }
        html.ds-table-auto .ds-markdown tbody tr:nth-child(even) {
            background-color: rgba(128,128,128,0.04) !important;
        }
        html.ds-table-auto .ds-markdown tbody tr:hover {
            background-color: rgba(79,70,229,0.06) !important;
        }

        /* === Plan B 浅色模式 === */
        html.ds-table-dual body:not(.dark) .ds-markdown th,
        html.ds-table-dual body:not(.dark) .ds-markdown td {
            border: 1px solid #e5e7eb !important;
        }
        html.ds-table-dual body:not(.dark) .ds-markdown th {
            background: #f3f4f6 !important;
            border-bottom: 1px solid #e5e7eb !important; color: #1f2937 !important;
        }
        html.ds-table-dual body:not(.dark) .ds-markdown tbody tr:nth-child(even) {
            background-color: #fafafa !important;
        }
        html.ds-table-dual body:not(.dark) .ds-markdown tbody tr:hover {
            background-color: #eff6ff !important;
        }

        /* === Plan B 深色模式 === */
        html.ds-table-dual body.dark .ds-markdown th,
        html.ds-table-dual body.dark .ds-markdown td {
            border: 1px solid #2d2d3d !important;
        }
        html.ds-table-dual body.dark .ds-markdown th {
            background: #1e1e2d !important;
            border-bottom: 1px solid #2d2d3d !important; color: #e4e4e8 !important;
        }
        html.ds-table-dual body.dark .ds-markdown tbody tr:nth-child(even) {
            background-color: rgba(255,255,255,0.03) !important;
        }
        html.ds-table-dual body.dark .ds-markdown tbody tr:hover {
            background-color: rgba(79,70,229,0.1) !important;
        }

        /* 导出按钮 — 公共布局（left/top 由 JS 按表格几何设置，悬浮在表格右下角之外） */
        .table-internal-buttons {
            position: absolute;
            display: flex; flex-direction: column; gap: 8px; z-index: 10;
            /* 左侧 12px 既是视觉间隙，也是**悬停桥接区**：
               按钮在表格之外，鼠标穿过间隙时若没有这块 padding 就会丢失悬停、按钮消失 */
            padding-left: 12px;
            opacity: 0; visibility: hidden; transition: opacity 0.2s, visibility 0.2s;
            pointer-events: none;
        }
        /* 显隐由 JS 合并「表格悬停」与「按钮组悬停」两个域后加类，见 bindTableButtonHover */
        .table-internal-buttons.is-visible { opacity: 1; visibility: visible; pointer-events: auto; }
        /* 恒显开关：开启后导出按钮始终可见，不再依赖悬停 */
        html.ds-export-always .table-internal-buttons { opacity: 1 !important; visibility: visible !important; pointer-events: auto !important; }
        .internal-export-btn {
            width: 32px; height: 32px; border-radius: 8px;
            cursor: pointer; display: flex; align-items: center; justify-content: center;
            box-shadow: 0 2px 6px rgba(0,0,0,0.1); transition: all 0.2s; font-size: 16px;
            position: relative;
        }
        .internal-export-btn:active { transform: scale(0.98); }
        .internal-export-btn .export-btn-ic { width: 16px; height: 16px; display: block; pointer-events: none; }
        .internal-export-btn::after {
            content: attr(data-tooltip); position: absolute; right: 40px; top: 50%;
            transform: translateY(-50%); font-size: 12px; padding: 4px 8px; border-radius: 6px;
            white-space: nowrap; opacity: 0; visibility: hidden; transition: 0.1s;
            pointer-events: none;
        }
        .internal-export-btn:hover::after { opacity: 1; visibility: visible; }

        /* 导出按钮 — Plan A 自动 */
        html.ds-table-auto .internal-export-btn {
            background: rgba(128,128,128,0.12); border: 1px solid rgba(128,128,128,0.24);
        }
        html.ds-table-auto .internal-export-btn:hover {
            background: rgba(128,128,128,0.2); border-color: rgba(128,128,128,0.36);
        }
        html.ds-table-auto .internal-export-btn::after {
            background: rgba(0,0,0,0.82); color: white;
        }

        /* 导出按钮 — Plan B 浅色 */
        html.ds-table-dual body:not(.dark) .internal-export-btn {
            background: rgba(255,255,255,0.95); border: 1px solid #e2e8f0;
        }
        html.ds-table-dual body:not(.dark) .internal-export-btn:hover {
            background: #fff; border-color: #cbd5e1;
        }
        html.ds-table-dual body:not(.dark) .internal-export-btn::after {
            background: #1f2937; color: white;
        }

        /* 导出按钮 — Plan B 深色 */
        html.ds-table-dual body.dark .internal-export-btn {
            background: rgba(45,45,58,0.95); border: 1px solid #3d3d4a;
        }
        html.ds-table-dual body.dark .internal-export-btn:hover {
            background: #3d3d4a; border-color: #5d5d6a;
        }
        html.ds-table-dual body.dark .internal-export-btn::after {
            background: #e4e4e8; color: #1a1a22;
        }

        /* 代码块背景加深 — 浅色主题专用（html.ds-code-bg + 强度档位类） */
        html.ds-code-bg.ds-code-bg-1 { --ds-code-bg: #f3f4f6; --ds-code-bg-line: #e5e8ec; }
        html.ds-code-bg.ds-code-bg-2 { --ds-code-bg: #eef1f5; --ds-code-bg-line: #dde3e9; }
        html.ds-code-bg.ds-code-bg-3 { --ds-code-bg: #e9edf2; --ds-code-bg-line: #d8dfe7; }
        html.ds-code-bg body:not(.dark) .md-code-block,
        html.ds-code-bg body:not(.dark) .md-code-block .md-code-block-banner-wrap,
        html.ds-code-bg body:not(.dark) .md-code-block .md-code-block-banner {
            background: var(--ds-code-bg) !important;
        }
        /* 顶部语言/工具条与代码区同色，补一条底部分隔线消除白条割裂 */
        html.ds-code-bg body:not(.dark) .md-code-block .md-code-block-banner-wrap {
            border-bottom: 1px solid var(--ds-code-bg-line) !important;
        }

        /* ==================== 代码块导出为图片 — 弹窗 ====================
           复用脚本弹窗主题令牌 --ds-md-*（其定义在 body 上、含深色覆盖，见上方说明）。
           这里只定义本功能自己的类名与布局，不重复定义色板。 */
        @keyframes dsCiOverlayIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes dsCiDialogIn { from { opacity: 0; transform: scale(.94) translateY(16px); } to { opacity: 1; transform: scale(1) translateY(0); } }
        .ds-ci-modal {
            position: fixed; inset: 0; z-index: 10000;
            display: flex; align-items: center; justify-content: center;
            background: var(--ds-md-overlay);
            -webkit-backdrop-filter: saturate(160%) blur(4px);
            backdrop-filter: saturate(160%) blur(4px);
            animation: dsCiOverlayIn 180ms cubic-bezier(.2, 0, 0, 1) forwards;
        }
        .ds-ci-dialog {
            width: 92%; max-width: 900px; max-height: 86vh;
            display: flex; flex-direction: column; overflow: hidden;
            background: var(--ds-md-surface);
            border: 1px solid var(--ds-md-border);
            border-radius: 24px;
            box-shadow: var(--ds-md-shadow-xs);
            animation: dsCiDialogIn 280ms cubic-bezier(.16, 1, .3, 1) forwards;
            font-family: system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
            color: var(--ds-md-text);
        }
        .ds-ci-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 20px 28px 6px; }
        .ds-ci-title { margin: 0; font-size: 18px; font-weight: 600; letter-spacing: .1px; }
        .ds-ci-close {
            width: 32px; height: 32px; display: grid; place-items: center; flex: none;
            border: 0; background: transparent; cursor: pointer; padding: 0;
            font-size: 15px; line-height: 1; color: var(--ds-md-sub); border-radius: 8px;
            transition: background-color 120ms cubic-bezier(.2,0,0,1), color 120ms cubic-bezier(.2,0,0,1);
        }
        .ds-ci-close:hover { background: var(--ds-md-surface-2); color: var(--ds-md-text); }
        .ds-ci-body { padding: 6px 28px 0; overflow-y: auto; flex: 1; min-height: 0; }

        /* 预览区：等比缩放到容器内（缩放由 renderPreview 直接作用于 .ds-shot-root 与包裹层，无需额外类） */
        .ds-ci-preview-wrap {
            display: flex; align-items: center; justify-content: center;
            padding: 18px; border-radius: 14px; min-height: 170px;
            background: var(--ds-md-surface-2); border: 1px solid var(--ds-md-border);
            overflow: hidden;
        }

        /* 选项区（两列） */
        .ds-ci-options { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px 22px; padding: 18px 0 4px; }
        .ds-ci-field { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
        .ds-ci-field.is-wide { grid-column: 1 / -1; }
        .ds-ci-label { font-size: 12px; font-weight: 600; color: var(--ds-md-sub); letter-spacing: .02em; }
        .ds-ci-seg {
            display: inline-flex; gap: 4px; padding: 3px; width: fit-content;
            border-radius: 10px; background: var(--ds-md-surface-2); border: 1px solid var(--ds-md-border);
        }
        .ds-ci-seg-btn {
            border: 0; background: transparent; padding: 5px 12px; border-radius: 8px;
            cursor: pointer; font: inherit; font-size: 13px; font-weight: 500; color: var(--ds-md-sub);
            transition: background-color 140ms cubic-bezier(.2,0,0,1), color 140ms cubic-bezier(.2,0,0,1);
        }
        .ds-ci-seg-btn:hover { color: var(--ds-md-text); }
        .ds-ci-seg-btn.is-active { background: var(--ds-md-accent); color: #fff; }

        /* 背景色板 */
        .ds-ci-sw-row { display: flex; flex-wrap: wrap; gap: 8px; }
        .ds-ci-sw {
            width: 36px; height: 26px; padding: 0; border-radius: 8px; cursor: pointer;
            border: 2px solid transparent; box-shadow: inset 0 0 0 1px rgba(128,128,128,.28);
            transition: border-color 140ms cubic-bezier(.2,0,0,1), transform 140ms;
        }
        .ds-ci-sw:hover { transform: translateY(-1px); }
        .ds-ci-sw.is-active { border-color: var(--ds-md-accent); }
        .ds-ci-sw.is-transparent { background: repeating-conic-gradient(#c9c9c9 0 25%, #ffffff 0 50%) 50% / 12px 12px; }

        /* 滑块 */
        .ds-ci-range { display: flex; align-items: center; gap: 10px; }
        .ds-ci-range input[type=range] { flex: 1; min-width: 0; accent-color: var(--ds-md-accent); }
        .ds-ci-range-val { font-size: 12px; color: var(--ds-md-sub); min-width: 46px; text-align: right; font-variant-numeric: tabular-nums; }

        /* 开关 */
        .ds-ci-switch { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; font-size: 13px; color: var(--ds-md-text); }
        .ds-ci-switch input { width: 16px; height: 16px; accent-color: var(--ds-md-accent); cursor: pointer; }
        .ds-ci-toggles { display: flex; flex-wrap: wrap; gap: 18px; }

        /* 页脚 */
        .ds-ci-footer {
            display: flex; justify-content: flex-end; align-items: center; gap: 10px;
            padding: 16px 28px 20px; margin-top: 12px; border-top: 1px solid var(--ds-md-border);
        }
        .ds-ci-btn {
            border: 1px solid var(--ds-md-border); background: var(--ds-md-surface-2); color: var(--ds-md-text);
            font: inherit; font-size: 14px; font-weight: 600; padding: 9px 18px; border-radius: 10px; cursor: pointer;
            transition: border-color 140ms cubic-bezier(.2,0,0,1), background-color 140ms, filter 140ms, opacity 140ms;
        }
        .ds-ci-btn:hover { border-color: var(--ds-md-accent); }
        .ds-ci-btn.primary { background: var(--ds-md-accent); border-color: var(--ds-md-accent); color: #fff; }
        .ds-ci-btn.primary:hover { filter: brightness(1.06); }
        .ds-ci-btn:disabled { opacity: .55; cursor: default; }
    `);

    // ==================== 全局样式 ====================
    GM_addStyle(`
/* 遮罩随预览高度缩小，不拦截选中或滚动。 */
pre.ds-fold-preview { position: relative; }
pre.ds-fold-preview::after {
    content: ""; position: absolute; bottom: 0; left: 0; right: 0;
    height: 48px; max-height: 45%; pointer-events: none; z-index: 1;
    background: linear-gradient(to bottom, transparent, var(--ds-fold-mask-bg, var(--dsw-alias-markdown-code-block-banner, #f9fafb)));
}
body.dark pre.ds-fold-preview::after {
    --ds-fold-mask-bg: var(--dsw-alias-markdown-code-block-banner, #1e1e2d);
}
html.ds-code-bg body:not(.dark) .md-code-block pre.ds-fold-preview::after {
    --ds-fold-mask-bg: var(--ds-code-bg);
}
    `);

    // ==================== 全局样式 ====================
    GM_addStyle(`
        /* 表格放大层：复用 .ds-markdown 的表格主题。 */
        #ds-table-zoom-overlay {
            position: fixed; inset: 0; z-index: 10001;
            background: rgba(0,0,0,.45); backdrop-filter: blur(6px);
            display: flex; align-items: center; justify-content: center;
        }
        #ds-table-zoom-box {
            box-sizing: border-box;
            max-width: 75vw; max-height: 84vh; overflow: auto; overscroll-behavior: contain;
            padding: 16px; border-radius: 10px; background: #fff;
            box-shadow: 0 12px 40px rgba(0,0,0,.18), 0 4px 12px rgba(0,0,0,.08);
        }
        body.dark #ds-table-zoom-box { background: #1a1a24; }
        #ds-table-zoom-box .ds-markdown { margin: 0; }
        /* 单元格换行 + 不可断内容兜底（white-space 由 JS 分阶段切：量宽度时必须 nowrap） */
        #ds-table-zoom-box .ds-markdown th, #ds-table-zoom-box .ds-markdown td {
            box-sizing: border-box; overflow-wrap: anywhere; word-break: break-word;
        }
        #ds-table-zoom-box .ds-markdown img { max-width: 100%; }
        /* 关闭钮挂在遮罩上（不是内容盒）：内容盒自己会滚，绝对定位在里面会跟着滚走 */
        #ds-table-zoom-close {
            position: absolute; top: 22px; right: 26px;
            width: 32px; height: 32px; border: none; border-radius: 8px;
            background: rgba(255,255,255,.14); color: #fff;
            font-size: 20px; line-height: 1; cursor: pointer;
            display: flex; align-items: center; justify-content: center;
        }
        #ds-table-zoom-close:hover { background: rgba(255,255,255,.26); }
    `);

    // ==================== 全局样式 ====================
    GM_addStyle(`
/* 不搬动 React 子节点；已有正文容器直接限高，平铺结构用吸顶标题。 */
.ds-think-preview {
    display: block !important;
    min-height: 0 !important;
    max-height: clamp(80px, var(--ds-think-preview-height, 200px), 500px) !important;
    overflow: hidden auto !important;
    overflow-anchor: none;
    box-sizing: border-box;
}
.ds-think-preview > .ds-think-preview-head {
    position: sticky !important;
    top: 0;
    z-index: 1;
    background-color: white;
}
body.dark .ds-think-preview > .ds-think-preview-head { background-color: #212121; }
.ds-think-title-only { display: none !important; }
    `);

    // ==================== 代码块折叠逻辑 ====================
    const processedAttr = 'data-fold-processed';

    function getLineCount(preEl) {
        const text = preEl.innerText || preEl.textContent || '';
        let lines = text.split('\n');
        if (lines.length && lines[lines.length-1] === '') lines.pop();
        return lines.length;
    }

    function getLineHeight(preEl) {
        const style = window.getComputedStyle(preEl);
        let lh = style.lineHeight;
        if (lh === 'normal') lh = parseFloat(style.fontSize) * 1.2 + 'px';
        return parseFloat(lh);
    }

    function shouldUsePreviewMode(preEl) {
        if (!enablePreviewLines) return false;
        return getLineCount(preEl) > previewLines;
    }

    // 只操作本模块的类和变量，不把预览限高当作官网的原始高度保存。
    function clearCodeFold(pre) {
        pre.classList.remove('ds-fold-preview', 'ds-fold-hidden');
        pre.style.removeProperty('--ds-fold-limit');
        // 兼容旧实例留下的快照：原始值与当前预览值相同且禁止滚动时，快照已被污染。
        const { origDisplay, origMaxHeight, origOverflow } = pre.dataset;
        if (origMaxHeight !== undefined) {
            const stale = origOverflow === 'hidden' && pre.style.overflow === 'hidden'
                && origMaxHeight === pre.style.maxHeight && /^\d+(?:\.\d+)?px$/.test(origMaxHeight);
            pre.style.maxHeight = stale ? '' : origMaxHeight;
            pre.style.overflow = stale ? '' : origOverflow || '';
            delete pre.dataset.origMaxHeight;
            delete pre.dataset.origOverflow;
        }
        if (origDisplay !== undefined) {
            pre.style.display = origDisplay === 'none' ? '' : origDisplay;
            delete pre.dataset.origDisplay;
        }
    }

    function collapseBlock(preEl, btn) {
        if (shouldUsePreviewMode(preEl)) {
            preEl.style.setProperty('--ds-fold-limit', getLineHeight(preEl) * previewLines + 'px');
            preEl.classList.add('ds-fold-preview');
        } else {
            preEl.classList.add('ds-fold-hidden');
        }
        const iconDiv = btn.querySelector('.fold-icon');
        if (iconDiv) iconDiv.innerHTML = ICON_CHEVRON_DOWN;
        btn.querySelector('span').textContent = btnTextUnfold;
        btn.setAttribute('aria-label', '展开代码块');
    }

    function expandBlock(preEl, btn) {
        clearCodeFold(preEl);
        const iconDiv = btn.querySelector('.fold-icon');
        if (iconDiv) iconDiv.innerHTML = ICON_CHEVRON_UP;
        btn.querySelector('span').textContent = btnTextFold;
        btn.setAttribute('aria-label', '折叠代码块');
    }

    const foldWrappers = new WeakMap();
    function findButtonContainer(preEl) {
        const codeBlock = preEl.closest('.md-code-block');
        if (!codeBlock) return null;
        // 优先通过 .code-info-button-text（"复制"/"下载"文字）定位按钮容器
        const textSpan = codeBlock.querySelector('.code-info-button-text');
        if (textSpan) {
            const btn = textSpan.closest('[role="button"], .ds-button');
            if (btn && btn.parentElement) return btn.parentElement;
        }
        // 兼容旧版 .ds-text-button
        const oldBtn = codeBlock.querySelector('.ds-text-button');
        if (oldBtn) return oldBtn.parentElement;
        // 最后尝试已知的哈希容器名
        const hashContainer = codeBlock.querySelector('.efa13877');
        if (hashContainer) return hashContainer;
        return null;
    }

    // 只跟踪尚未跨过阈值的块。自动收起或手动操作后不再干涉该块。
    const streamButtons = new WeakMap();
    const growingBlocks = new Set();
    let growthFrame = 0;
    function trackGrowth(records) {
        if (!(foldThreshold > 0)) return;
        for (const record of records) {
            const node = record.target.nodeType === 1 ? record.target : record.target.parentElement;
            const pre = node?.closest('pre');
            if (pre && streamButtons.has(pre)) growingBlocks.add(pre);
        }
        if (growthFrame || !growingBlocks.size) return;
        growthFrame = requestAnimationFrame(() => {
            growthFrame = 0;
            for (const pre of growingBlocks) {
                const button = streamButtons.get(pre);
                if (!pre.isConnected || !button?.isConnected || !(foldThreshold > 0)) continue;
                if (getLineCount(pre) <= foldThreshold) continue;
                streamButtons.delete(pre);
                changeCodeFold(pre, button, true);
            }
            growingBlocks.clear();
        });
    }

    // 手动切换和流式越过阈值都以已挂载按钮为锚；不拦截页面自己的滚动方法。
    function changeCodeFold(pre, button, collapse) {
        const top = button.getBoundingClientRect().top;
        const list = pre.closest('.ds-virtual-list');
        const scroller = list && list.scrollHeight > list.clientHeight ? list : document.scrollingElement;
        if (collapse) collapseBlock(pre, button);
        else expandBlock(pre, button);
        const dy = button.getBoundingClientRect().top - top;
        if (scroller && Math.abs(dy) > 1) scroller.scrollTop += dy;
    }

    function createFoldButton(preEl) {
        clearCodeFold(preEl);
        streamButtons.delete(preEl);
        const btn = document.createElement('button');
        btn.className = 'ds-fold-btn';
        btn.type = 'button';
        const iconDiv = document.createElement('div');
        iconDiv.className = 'fold-icon';
        btn.appendChild(iconDiv);
        btn.appendChild(document.createElement('span'));
        if (foldThreshold > 0 && getLineCount(preEl) > foldThreshold) {
            collapseBlock(preEl, btn);
        } else {
            expandBlock(preEl, btn);
            if (foldThreshold > 0) streamButtons.set(preEl, btn);
        }
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            streamButtons.delete(preEl);
            changeCodeFold(preEl, btn, !preEl.matches('.ds-fold-preview, .ds-fold-hidden'));
        });
        return btn;
    }

    // 创建「导出为图片」按钮（与折叠按钮同容器并列；点击打开样式弹窗）
    function createCodeExportButton(preEl) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ds-code-export-btn';
        btn.setAttribute('aria-label', '导出代码为图片');
        btn.title = '导出为图片';
        const iconDiv = document.createElement('div');
        iconDiv.className = 'export-icon';
        iconDiv.innerHTML = ICON_EXPORT_IMAGE;
        const textSpan = document.createElement('span');
        textSpan.textContent = '导出';
        btn.appendChild(iconDiv);
        btn.appendChild(textSpan);
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!codeExportEnabled) return;
            runtime.dispatch('onCodeImageExport', preEl);
        });
        return btn;
    }

    // 开关切换时即时增删全部代码块的导出按钮（只动导出按钮，不影响折叠按钮）
    function applyCodeExportButtons(enabled) {
        document.querySelectorAll('pre').forEach(pre => {
            const container = foldWrappers.get(pre) || findButtonContainer(pre);
            if (!container) return;
            const existing = container.querySelector('.ds-code-export-btn');
            if (enabled) {
                if (existing) return;
                container.appendChild(createCodeExportButton(pre));
                ensureButtonOrder(container);
            } else if (existing) {
                existing.remove();
            }
        });
    }

    // 按钮先后顺序约定：导出在前、折叠在后（导出是主动作）。
    // 本函数幂等——顺序已正确时不产生任何 DOM 变更，因而可反复调用，
    // 用来兜住「脚本热更新后，页面上仍是旧顺序的已处理节点」。
    function ensureButtonOrder(container) {
        const exp = container.querySelector('.ds-code-export-btn');
        const fold = container.querySelector('.ds-fold-btn');
        if (!exp || !fold) return;
        // exp 排在 fold 之后 → 把它移到 fold 之前
        if (fold.compareDocumentPosition(exp) & Node.DOCUMENT_POSITION_FOLLOWING) {
            container.insertBefore(exp, fold);
        }
    }

    function addFoldButtonToCodeBlock(preEl) {
        if (preEl.hasAttribute(processedAttr)) return;
        const targetContainer = findButtonContainer(preEl);
        if (targetContainer) {
            // 先建导出、后建折叠，使 DOM 次序为「导出 → 折叠」。
            // 两类按钮各自判重，互不牵连（历史实现只判折叠按钮即 return，会漏掉导出按钮）。
            if (codeExportEnabled && !targetContainer.querySelector('.ds-code-export-btn')) {
                targetContainer.appendChild(createCodeExportButton(preEl));
            }
            if (!targetContainer.querySelector('.ds-fold-btn')) targetContainer.appendChild(createFoldButton(preEl));
            ensureButtonOrder(targetContainer);
        } else {
            const wrapper = document.createElement('div');
            wrapper.className = 'ds-fold-btn-wrapper';
            wrapper.style.textAlign = 'right';
            wrapper.style.marginBottom = '6px';
            if (codeExportEnabled) wrapper.appendChild(createCodeExportButton(preEl));
            wrapper.appendChild(createFoldButton(preEl));
            foldWrappers.set(preEl, wrapper);
            preEl.parentNode.insertBefore(wrapper, preEl);
        }
        preEl.setAttribute(processedAttr, 'true');
    }

    function processAllExistingCodeBlocks() {
        document.querySelectorAll('pre').forEach(block => {
            if (!block.hasAttribute(processedAttr)) {
                addFoldButtonToCodeBlock(block);
            } else {
                // 已处理过：只做顺序归一（幂等），兜住热更新后残留的旧顺序
                const c = findButtonContainer(block);
                if (c) ensureButtonOrder(c);
            }
        });
    }

    function cleanupLegacyWrappers() {
        document.querySelectorAll('.ds-fold-btn-wrapper').forEach(w => w.remove());
    }

    function deduplicateButtons() {
        // 通过按钮文字或类名找到按钮容器，去重其中的折叠按钮与导出按钮
        const seen = new Set();
        const dedupeIn = (container) => {
            ['.ds-fold-btn', '.ds-code-export-btn'].forEach(sel => {
                const btns = container.querySelectorAll(sel);
                for (let i = 1; i < btns.length; i++) btns[i].remove();
            });
        };
        // 新版按钮：.code-info-button-text
        document.querySelectorAll('.code-info-button-text').forEach(span => {
            const btn = span.closest('[role="button"], .ds-button');
            if (!btn) return;
            const container = btn.parentElement;
            if (!container || seen.has(container)) return;
            seen.add(container);
            dedupeIn(container);
        });
        // 旧版按钮：.ds-text-button
        document.querySelectorAll('.ds-text-button').forEach(btn => {
            const container = btn.parentElement;
            if (!container || seen.has(container)) return;
            seen.add(container);
            dedupeIn(container);
        });
    }

    runtime.register({
        id: 'code-fold',
        init() {
            applyCodeBlockBg(codeBgEnhance, codeBgLevel);
            cleanupLegacyWrappers();
            deduplicateButtons();
            processAllExistingCodeBlocks();
        },
        onSettingsChange(has) {
            if (has(STORAGE_FOLD_THRESHOLD, STORAGE_PREVIEW_LINES)) {
                reapplyFoldToAllCodeBlocks();  // 同时按当前开关重建导出按钮
            } else if (has(STORAGE_CODE_EXPORT_ENABLED)) {
                applyCodeExportButtons(codeExportEnabled);
            }
            if (has(STORAGE_CODE_BG, STORAGE_CODE_BG_LEVEL)) applyCodeBlockBg(codeBgEnhance, codeBgLevel);
        },
        destroy() {
            cancelAnimationFrame(growthFrame);
            growthFrame = 0;
            growingBlocks.clear();
        },
        onMutation({ added, records }) {
            trackGrowth(records);
            const blocks = new Set();
            for (const node of added) {
                if (node.matches('pre')) blocks.add(node);
                if (node.childElementCount) node.querySelectorAll('pre').forEach(pre => blocks.add(pre));
            }
            for (const pre of blocks) addFoldButtonToCodeBlock(pre);
        },
    });

    // ==================== 表格优化逻辑 ====================
    // ---- 列宽模型：真机实测（chat.deepseek.com，14px，dpr 1.25）----
    // 单元格是 content-box：padding 12px 16px + border 1px 不占 width，每列固定横向开销 34px，
    // 因此「百分比总和 100%」必然超出表宽并被浏览器等比压缩（8 列时 272px、占表宽 32.4%）。
    const TABLE_CELL_FIXED = 34;     // 兜底值：官网实测 padding 12px 16px + border 1px

    // 单元格固定横向开销（padding + border）。官网改版 / 窄屏 / 主题可能改变 padding，
    // 写死 34 会让所有列宽系统性偏差，故优先从首行单元格的计算样式读取。
    function getTableCellFixed(table) {
        const measure = el => {
            if (!el) return 0;
            try {
                const cs = getComputedStyle(el);
                return (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0)
                    + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
            } catch (e) {
                return 0;
            }
        };
        const th = measure(table.querySelector('th'));
        const td = measure(table.querySelector('td'));
        const v = Math.max(th, td);
        return v > 0 ? Math.round(v) : TABLE_CELL_FIXED;
    }
    const TABLE_COL_MIN = 42;        // 任何列的可读下限（≈3 个汉字）
    const TABLE_COL_COMFORT = 96;    // 目标可读宽度（≈6.8 个汉字）
    const TABLE_OVERFLOW_TOLERANCE = 1.08;  // 超出预算 8% 以上才切横向滚动，吸收临界抖动
    const TABLE_COL_MAX = 240;       // 滚动模式下单列上限，避免一列吃掉整行
    const TABLE_SCROLL_MAX_RATIO = 1.35;  // 滚动模式总宽上限（相对容器内容宽），避免宽屏开关把表格从 912 拉到 1510
    const TABLE_EXPORT_MAX_WIDTH = 1200;  // PNG 导出的 CSS 宽度上限（scale 3 → 最宽 3600px 画布）

    let _measureCtx = null;
    function getMeasureCtx() {
        if (!_measureCtx) {
            try { _measureCtx = document.createElement('canvas').getContext('2d'); } catch (_) { _measureCtx = null; }
        }
        return _measureCtx;
    }

    // 逐格实测文本宽度，返回每列「单行自然宽度」（px）。
    // 不能用 textContent.length 当权重：实测中文 14.00px/字、英文 8.23px/字（1.70:1）。
    // 必须按**每个文本节点自身的字体**累加，而不是用单元格字体量整段 textContent：
    //   <code> 是等宽字体且有 padding:2px 4px —— 用正文字体量会低估（实测「单元格内需写成 |」
    //   测出 106.6px，真实需要 118px，超过可用的 114.4px 就折行）。
    // 另需计入 letter-spacing（表头 0.02em）与 1.5px 亚像素余量。
    function measureColumnNaturals(table, cols, body) {
        // 仅智能铺满需要正文均宽；复用本轮测量，不再遍历 DOM。
        const counts = body && new Array(cols).fill(0);
        if (body) for (let i = 0; i < cols; i++) body[i] = 0;
        const ctx = getMeasureCtx();
        const cells = table.querySelectorAll('th,td');
        if (!ctx || !cells.length || !cols) return null;

        // 按「标签 + 类名」缓存计算样式：不同 tag/class 组合通常 < 10 种
        const styleCache = new Map();
        const styleOf = el => {
            const key = el.tagName + '|' + (el.className || '');
            if (styleCache.has(key)) return styleCache.get(key);
            const cs = getComputedStyle(el);
            const v = {
                font: cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily,
                letterSpacing: parseFloat(cs.letterSpacing) || 0,
                padX: (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0),
                borderX: (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0),
                display: cs.display,
            };
            styleCache.set(key, v);
            return v;
        };

        let activeFont = '';
        // 按「行」累加：<br> 与块级子元素结束当前行，最终取最长行。
        // 旧实现把 <br> 直接 continue、其余文本继续累加，等于把多行宽度相加，
        // 含硬换行的单元格会被显著高估（注释写的是「换行取最长行」，实现却相反）。
        const measureNode = node => {
            let maxLine = 0;
            let line = 0;
            const flush = () => {
                if (line > maxLine) maxLine = line;
                line = 0;
            };
            for (const child of node.childNodes) {
                if (child.nodeType === Node.TEXT_NODE) {
                    const st = styleOf(node);
                    if (st.font !== activeFont) { ctx.font = st.font; activeFont = st.font; }
                    const t = child.textContent;
                    if (t) line += ctx.measureText(t).width + st.letterSpacing * Math.max(0, t.length - 1);
                } else if (child.nodeType === Node.ELEMENT_NODE) {
                    if (child.tagName === 'BR') { flush(); continue; }
                    const st = styleOf(child);
                    const tag = String(child.tagName || '').toUpperCase();
                    // 替换元素没有可用文本，必须取自身尺寸；否则图片列会按 0 宽计算，
                    // 被压到 TABLE_COL_MIN 之下。naturalWidth 对 srcset/高密度图已是 CSS px。
                    let replacedW = 0;
                    if (tag === 'IMG') replacedW = child.naturalWidth || child.width || 0;
                    else if (tag === 'VIDEO') replacedW = child.videoWidth || child.offsetWidth || 0;
                    else if (tag === 'CANVAS') replacedW = child.width || child.offsetWidth || 0;
                    else if (tag === 'IFRAME') replacedW = child.offsetWidth || 0;
                    else if (tag === 'SVG') replacedW = child.getBoundingClientRect().width || 0;
                    const childW = replacedW > 0
                        ? replacedW + st.padX + st.borderX
                        : measureNode(child) + st.padX + st.borderX;
                    // 块级元素独占一行；inline / inline-block / inline-flex 继续并排累加。
                    const inline = st.display === 'inline' || st.display === 'inline-block'
                        || st.display === 'inline-flex' || st.display === 'contents';
                    if (inline) {
                        line += childW;
                    } else {
                        flush();
                        if (childW > maxLine) maxLine = childW;
                        flush();
                    }
                }
            }
            flush();
            return maxLine;
        };

        const natural = new Array(cols).fill(0);
        // 不能直接用 cell.cellIndex：它会忽略 colspan，跨列单元格后面的索引会整体前移。
        // 这里按「行内单元格顺序 + colSpan」自行推算列位置；rowspan 暂不处理
        // （Markdown 表格不产生 rowspan，HTML 表格的 rowspan 场景极少）。
        for (const row of table.rows) {
            let col = 0;
            for (const cell of row.cells) {
                const span = Math.max(1, cell.colSpan || 1);
                if (col >= cols) break;
                // 图片 / 视频单元格没有文本，但必须参与测量；只看 textContent 会把整列当空。
                const hasContent = !!cell.textContent
                    || !!cell.querySelector('img,video,canvas,iframe,svg');
                if (hasContent) {
                    const w = measureNode(cell) + 1.5;
                    if (span === 1) {
                        if (w > natural[col]) natural[col] = w;
                        if (body && cell.tagName === 'TD') {
                            body[col] += Math.min(w, TABLE_COL_COMFORT * 2);
                            counts[col]++;
                        }
                    } else {
                        // 跨列单元格的宽度无法归到单列：按实际跨的列数均摊，
                        // 作为每列的最低需求，避免整段宽度被错误记到第一列。
                        const per = w / Math.min(span, cols - col);
                        for (let k = 0; k < span && col + k < cols; k++) {
                            if (per > natural[col + k]) natural[col + k] = per;
                        }
                    }
                }
                col += span;
            }
        }
        if (body) for (let i = 0; i < cols; i++) body[i] /= counts[i] || 1;
        return natural;
    }

    // 列宽分配（单位：内容宽度，不含 TABLE_CELL_FIXED）：
    //   预算够：每列直接拿到「单行放下」所需的 natural 宽度，富余按需求摊掉（铺满模式）。
    //   预算不够：用 **max-min fair（二分水位）** 均衡分配 —— 让「最窄的列尽可能宽」，
    //     而不是「短列吃饱、最长列停在初始值」。
    //     实测：3 列表 nat≈[275, 600, 439]、预算 810 时，旧的「短列优先补满」会给出
    //     [275, 96, 439]，问题列每行折 7 行；改为二分水位后约 [270, 270, 270]，
    //     每列折 1~2 行，整表高度明显下降（行高由最高的单元格决定，饿死一列的代价是整表变高）。
    // 放不下时：scroll 交给横向滚动（保可读），squeeze 等比缩进容器（保持无滚动条）。
    function planColumnWidths(natural, cols, budget, opts) {
        const fill = !!(opts && opts.fill);
        const overflowMode = (opts && opts.overflow) || 'scroll';
        if (!cols) return { widths: [], overflow: false, squeezed: false };

        // 溢出判定基准：受舒适宽约束的需求（单列超过 96 的部分不参与判定，
        // 否则表里只要有一列超长就会误触发滚动）
        const demand = natural.reduce((s, x) => s + Math.min(x, TABLE_COL_COMFORT), 0);

        if (demand > budget) {
            // 溢出容差：只超出一点点时（实测 10 列表 580 vs 572，差 8px）若立刻切成滚动，
            // 观感会从「紧凑 890px」突跳到「1605px + 滚动条」，而正文换行数并不减少。
            // 故超出 8% 以上才认为「压缩会明显不可读」，否则在预算内均衡分配。
            if (overflowMode === 'scroll' && demand > budget * TABLE_OVERFLOW_TOLERANCE) {
                const wide = natural.map(x => Math.min(TABLE_COL_MAX, Math.max(x, TABLE_COL_COMFORT)));
                // 平滑临界突变：滚动模式不把表格放大到自然总宽（实测 8 列 1510px），
                // 而是限制在容器的 1.35 倍内容宽内；仍保留横向滚动，但幅度从 ~600px 降到 ~150px。
                // TABLE_COL_MIN 下界可能让总和略高于 cap，仍远小于自然总宽。
                const total = wide.reduce((a, b) => a + b, 0);
                const cap = budget * TABLE_SCROLL_MAX_RATIO;
                if (total > cap) {
                    const k = cap / total;
                    for (let i = 0; i < cols; i++) {
                        wide[i] = Math.max(TABLE_COL_MIN, wide[i] * k);
                    }
                }
                return { widths: wide, overflow: true, squeezed: false };
            }
            if (overflowMode === 'squeeze') {
                const k = budget / demand;
                return {
                    widths: natural.map(x => Math.max(1, Math.min(x, TABLE_COL_COMFORT) * k)),
                    overflow: false,
                    squeezed: true,
                };
            }
        }

        // max-min fair：二分水位 λ，使 Σ min(natural_i, λ) 逼近 budget。
        // 短列（natural < λ）拿满自己的内容宽度；长列共享 λ —— 各列的「压缩程度」一致，
        // 折行数自然接近，整表高度最小。
        let lo = 0;
        let hi = natural.reduce((a, b) => Math.max(a, b), 1);
        for (let it = 0; it < 40; it++) {
            const mid = (lo + hi) / 2;
            let sum = 0;
            for (let i = 0; i < cols; i++) sum += Math.min(natural[i], mid);
            if (sum < budget) lo = mid; else hi = mid;
        }
        const widths = natural.map(x => Math.max(1, Math.min(x, lo)));
        let rest = budget - widths.reduce((a, b) => a + b, 0);

        if (rest > 0) {
            // 剩余很少（二分残差）或需求本就小于预算：先把过窄的列抬到可读下限，
            // 再按需求权重摊掉（铺满模式）。
            const order = Array.from({ length: cols }, (_, i) => i).sort((a, b) => natural[a] - natural[b]);
            for (const i of order) {
                const gap = TABLE_COL_MIN - widths[i];
                if (gap <= 0) continue;
                const add = Math.min(gap, rest);
                widths[i] += add;
                rest -= add;
                if (rest <= 0) break;
            }
        }

        if (rest > 0 && fill) {
            // 短字段先均分少量留白；正文均宽超过舒适宽时，逐渐把余量转向描述列。
            // 无正文、全短列仍均分。连续过渡避免流式更新跨过阈值时列宽突跳。
            const weights = widths.map((_, i) => Math.max(0, (opts.body?.[i] || 0) - TABLE_COL_COMFORT));
            const total = weights.reduce((a, b) => a + b, 0);
            const flexible = Math.max(0, rest - 16 * cols) * Math.min(1, total / TABLE_COL_MIN);
            const per = (rest - flexible) / cols;
            for (let i = 0; i < cols; i++) widths[i] += per + flexible * weights[i] / (total || 1);
            rest = 0;
        }
        return { widths, overflow: false, squeezed: false, rest };
    }

    // 表格可用宽度：必须取「不会被内容撑开」的容器。
    // 实测（2026-10-17）：.ds-scroll-area 的宽度由内容决定——它的 padding-left 可达 410px、
    // clientWidth 1733，用它算会形成正反馈（表格越宽 → 容器越宽 → 表格更宽），
    // 曾把 4 列表格撑到 1269px 并溢出 912px 的消息体。故以 .ds-markdown 为约束源。
    function getTableAvailableWidth(table) {
        const md = table.closest('.ds-markdown');
        if (md) {
            const w = md.clientWidth;
            if (w > 0) {
                const cs = getComputedStyle(md);
                const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
                if (w - pad > 0) return w - pad;
            }
        }
        const vc = document.querySelector('.ds-virtual-list-visible-items');
        if (vc && vc.clientWidth > 0) return vc.clientWidth;
        const host = table.parentElement;
        if (host && host.clientWidth > 0) {
            const cs = getComputedStyle(host);
            const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
            if (host.clientWidth - pad > 0) return host.clientWidth - pad;
        }
        return Math.max(240, window.innerWidth - 96);
    }

    // 用 <colgroup> 落盘列宽。注意 <col> 的 width 在 table-layout:fixed 下按 border-box 计算
    // （实测含 padding+border），必须补回每列 34px，否则整表会被浏览器按比例放大。
    // targetTotal：期望的列宽总和（px）。逐列 Math.round 会产生 ±n/2 的累积误差，
    // 超出容器 1px 就足以让官网 .ds-scroll-area 的 overflow-x:auto 冒出一条无意义的滚动条
    // （实测 77+683+153=913 vs 容器 912）。这里把误差补到最长的一列，视觉不可见。
    function applyColGroup(table, contentWidths, targetTotal, cellFixed) {
        const fixed = cellFixed > 0 ? cellFixed : TABLE_CELL_FIXED;
        let cg = table.querySelector(':scope > colgroup');
        if (!cg) {
            cg = document.createElement('colgroup');
            table.insertBefore(cg, table.firstChild);
        }
        while (cg.firstChild) cg.removeChild(cg.firstChild);
        // 取整用 ceil（-0.01 防整数被进位）：Math.round 可能少 0.5px，
        // 恰好等于文本宽度的列会因为这点误差折行；ceil 保证不小于分配值。
        const px = contentWidths.map(w => Math.max(1, Math.ceil(w - 0.01)) + fixed);
        if (targetTotal > 0) {
            const diff = Math.round(targetTotal) - px.reduce((a, b) => a + b, 0);
            if (diff !== 0) {
                let idx = 0;
                for (let i = 1; i < px.length; i++) if (px[i] > px[idx]) idx = i;
                px[idx] = Math.max(fixed + 1, px[idx] + diff);
            }
        }
        px.forEach(w => {
            const col = document.createElement('col');
            col.style.width = w + 'px';
            cg.appendChild(col);
        });
    }

    // 横向滚动：官网有两代结构，必须分别处理。
    //   ① 新结构：表格过宽时官网自己套一层 .markdown-table-wrapper（overflow-x:auto，
    //      用**原生**滚动条，实测 sbH=15px）——这里只加类名去美化那条原生条，
    //      宽度约束由官网负责，我们不要改它的 max-width。
    //   ② 老结构：没有 wrapper 时，滚动壳是 .ds-scroll-area（scrollbar-width:none 隐藏原生条 +
    //      自绘 .ds-scroll-area__horizontal-bar，默认全透明）——这里既要加 max-width 约束，
    //      也要给自绘条上色。
    // ⚠ 绝不能把带 ::-webkit-scrollbar 的类名加到 .ds-scroll-area 上：会唤醒它被隐藏的原生条。
    const CLS_SCROLL_WRAPPER = 'ds-table-scroll-wrapper';
    const CLS_SCROLL_HOST = 'ds-table-scroll-host';
    const _scrollHostOf = new WeakMap();   // table → 当前挂了类名的容器
    const _scrollHostUsers = new WeakMap(); // host → Set<table>，共享宿主的引用计数

    function claimScrollHost(table, host) {
        let users = _scrollHostUsers.get(host);
        if (!users) { users = new Set(); _scrollHostUsers.set(host, users); }
        users.add(table);
    }

    // 释放一个表格对宿主的占用；只有最后一个使用者离开时才清除宿主样式。
    // 多个表格可能共享同一个 .ds-scroll-area（多表格消息），旧实现会误清别人的类。
    function releaseScrollHost(table, host) {
        const users = _scrollHostUsers.get(host);
        if (users) {
            users.delete(table);
            if (users.size > 0) return false;
            _scrollHostUsers.delete(host);
        }
        host.classList.remove(CLS_SCROLL_WRAPPER, CLS_SCROLL_HOST);
        if (host.dataset.dsOrigMaxWidth !== undefined) {
            host.style.maxWidth = host.dataset.dsOrigMaxWidth;
            delete host.dataset.dsOrigMaxWidth;
            host.scrollLeft = 0;
        }
        return true;
    }

    function setTableScrollHost(table, needScroll) {
        if (needScroll) {
            const wrapper = table.closest('.markdown-table-wrapper');
            let host = wrapper || table.closest('.ds-scroll-area');
            // 不能无条件回退到 table.parentElement：若父节点是 .ds-markdown，
            // 下面的 .ds-table-scroll-host 规则会把消息体的 padding-left/right 归零。
            // 只接受「本身确实是横向滚动容器」的父节点。
            if (!host) {
                const parent = table.parentElement;
                const md = table.closest('.ds-markdown');
                if (parent && parent !== md) {
                    try {
                        const ox = getComputedStyle(parent).overflowX;
                        if (ox === 'auto' || ox === 'scroll') host = parent;
                    } catch (e) { /* 忽略 */ }
                }
            }
            if (!host) return;
            // 宿主的「代」可能切换（官网随后套上 wrapper）：先把旧宿主上的类名与内联还原，
            // 否则旧容器会永久残留滚动条样式。
            const prev = _scrollHostOf.get(table);
            if (prev && prev !== host) releaseScrollHost(table, prev);
            claimScrollHost(table, host);
            if (wrapper) {
                wrapper.classList.add(CLS_SCROLL_WRAPPER);
                wrapper.classList.remove(CLS_SCROLL_HOST);
            } else {
                if (host.dataset.dsOrigMaxWidth === undefined) {
                    host.dataset.dsOrigMaxWidth = host.style.maxWidth || '';
                }
                host.style.maxWidth = '100%';
                host.classList.add(CLS_SCROLL_HOST);
                host.classList.remove(CLS_SCROLL_WRAPPER);
            }
            _scrollHostOf.set(table, host);
            return;
        }
        const prev = _scrollHostOf.get(table);
        if (!prev) return;
        _scrollHostOf.delete(table);
        releaseScrollHost(table, prev);
    }

    function applyTableStyles(table) {
        if (table.closest('#ds-table-zoom-overlay')) return;
        // 流式构建中可能只出现了 <table> 还没有任何单元格：此时无从对齐列宽，直接跳过。
        // 指纹状态机会在单元格出现后（指纹变化）重新调度，不会永久漏处理。
        if (!table.rows.length) return;

        // 列数按「所有行」的最大列数（含 colspan）计算，而不是只看首行。
        // 有些异常表格的后续行会多出一个单元格；若按首行列数落盘，多出的单元格
        // 在 table-layout:fixed 下会拿到 0 宽，内容被 overflow:hidden 裁掉（实测 35px）。
        // 按最大列数归一化后，多出的列也参与列宽分配，内容不再被无声裁切。
        let cols = 0;
        for (const row of table.rows) {
            let n = 0;
            for (const cell of row.cells) n += (cell.colSpan || 1);
            if (n > cols) cols = n;
        }
        if (!cols) return;

        const avail = getTableAvailableWidth(table);
        if (!avail) return;
        const cellFixed = getTableCellFixed(table);

        // 虚拟列表容器放开裁剪（表格变宽时不被截断）
        const vc = document.querySelector('.ds-virtual-list-visible-items');
        if (vc) {
            vc.style.overflowX = 'visible';
            vc.style.maxWidth = '100%';
        }

        if (tableWidthAlgo === 'equal') {
            // 均分：每列等宽。<col> 的百分比在固定布局下按 border-box 解释，
            // 与原先「给 td 写百分比 + content-box 压缩」的最终视觉一致。
            let cg = table.querySelector(':scope > colgroup');
            if (cg) cg.remove();
            cg = document.createElement('colgroup');
            const per = (100 / cols).toFixed(4) + '%';
            for (let i = 0; i < cols; i++) {
                const col = document.createElement('col');
                col.style.width = per;
                cg.appendChild(col);
            }
            table.insertBefore(cg, table.firstChild);
            // 宽度必须同时尊重「表格宽度」设置：
            // 铺满 = 用满可用宽；紧凑 = 收窄到「每列都等宽、且能单行放下最长内容」的最小宽度。
            if (tableFill === 'compact') {
                const nat = measureColumnNaturals(table, cols);
                const widest = nat ? nat.reduce((a, b) => Math.max(a, b), 0) : 0;
                const need = widest > 0 ? (widest + cellFixed) * cols : avail;
                table.style.width = Math.min(avail, Math.round(need)) + 'px';
            } else {
                table.style.width = avail + 'px';
            }
            table.style.minWidth = '';
            table.style.maxWidth = avail + 'px';
            setTableScrollHost(table, false);
        } else {
            const budget = Math.max(0, avail - cellFixed * cols);
            const body = tableFill === 'fill' ? [] : null;
            const natural = measureColumnNaturals(table, cols, body);
            if (!natural) {
                // 取不到度量环境（极端情况）：退回均分，保证表格可见且不溢出
                const per = Math.max(1, (avail - cellFixed * cols) / cols);
                applyColGroup(table, new Array(cols).fill(per), avail, cellFixed);
                table.style.width = avail + 'px';
                table.style.minWidth = '';
                table.style.maxWidth = avail + 'px';
                setTableScrollHost(table, false);
                table.style.opacity = '1';
                return;
            }
            const plan = planColumnWidths(natural, cols, budget, {
                body,
                fill: tableFill === 'fill',
                overflow: tableOverflow,
            });
            // 列宽落盘时用 ceil，取整后的总和会比浮点总和大 0~n px。若表格宽度仍按浮点总宽给，
            // 浏览器会把列按比例压回去（实测每列少 0.5px，内容重新差一丝折行）。
            // 故表格宽度一律按「取整后的实际总和」pxTotal 来定。
            const pxTotal = plan.widths.reduce((a, w) => a + Math.max(1, Math.ceil(w - 0.01)), 0)
                + cellFixed * cols;
            const targetTotal = plan.overflow
                ? 0
                : (tableFill === 'compact' ? Math.min(avail, pxTotal) : avail);
            applyColGroup(table, plan.widths, targetTotal, cellFixed);
            if (plan.overflow) {
                // 每个列宽不低于可读下限，整表溢出 → 由最近的滚动壳承担横向滚动
                table.style.width = pxTotal + 'px';
                table.style.minWidth = pxTotal + 'px';
                table.style.maxWidth = 'none';
            } else if (tableFill === 'compact') {
                // 内容紧凑：表格随内容收窄，上限仍为容器宽
                table.style.width = Math.min(avail, pxTotal) + 'px';
                table.style.minWidth = '';
                table.style.maxWidth = avail + 'px';
            } else {
                // 铺满整行
                table.style.width = avail + 'px';
                table.style.minWidth = '';
                table.style.maxWidth = avail + 'px';
            }
            setTableScrollHost(table, plan.overflow);
        }

        if (getComputedStyle(table).position !== 'relative') table.style.position = 'relative';

        table.querySelectorAll('th,td').forEach(cell => {
            cell.style.whiteSpace = 'normal';
            cell.style.overflowWrap = 'anywhere';
            cell.style.wordBreak = 'break-word';
        });

        // 所有处理完成，显示表格
        table.style.opacity = '1';
        // 同一消息中后续表格的偏移也可能变化。
        syncTableButtonPositions(table.closest('.ds-markdown') || document);
    }

    // 深拷贝表格并清洗脚本注入的内联样式/辅助节点，供各导出格式（PNG/CSV/MD）复用；
    // 使导出内容回归“auto”布局、不污染页面 DOM，也避免各导出路径各自复制一份清洗逻辑。
    // opts.keepColGroup = true 时保留 <colgroup>（PNG 需要，用于复现页面的列宽分配），
    // 此时调用方负责把列宽换算到目标宽度并显式设置 table 宽度。
    function getCleanTableClone(table, opts) {
        const keepColGroup = !!(opts && opts.keepColGroup);
        const clone = table.cloneNode(true);
        resetTableHead(clone.tHead);
        clone.querySelectorAll('.ds-fold-btn-wrapper, .ds-fold-btn, .ds-code-export-btn').forEach(el => el.remove());
        clone.querySelectorAll('pre').forEach(pre => {
            pre.classList.remove('ds-fold-preview', 'ds-fold-hidden');
            pre.style.removeProperty('--ds-fold-limit');
        });
        // 恢复默认可见性，并移除导出按钮容器与脚本注入标记
        clone.style.opacity = '1';
        const btns = clone.querySelector('.table-internal-buttons');
        if (btns) btns.remove();
        clone.removeAttribute('data-internal-buttons-added');
        // 默认移除列宽落盘（<colgroup> 是脚本注入的，CSV/MD 只需要文本）；
        // PNG 走 keepColGroup，保留页面上的列宽比例。
        if (!keepColGroup) {
            const cg = clone.querySelector('colgroup');
            if (cg) cg.remove();
        }
        // 清洗 applyTableStyles 注入的内联样式（含 fixed 布局相关），让导出内容用到干净样式
        clone.style.tableLayout = '';
        clone.style.width = '';
        clone.style.maxWidth = '';
        clone.style.minWidth = '';
        clone.style.position = '';
        clone.querySelectorAll('th,td').forEach(cell => {
            cell.style.width = '';
            cell.style.minWidth = '';
            cell.style.whiteSpace = '';
            cell.style.overflowWrap = '';
            cell.style.wordBreak = '';
        });
        return clone;
    }

    // 圆角矩形路径（手写 arcTo，避免依赖较新的 ctx.roundRect；半径传 [左上, 右上, 右下, 左下]）
    function roundRectPath(ctx, x, y, w, h, r) {
        const [tl, tr, br, bl] = r;
        ctx.moveTo(x + tl, y);
        ctx.lineTo(x + w - tr, y);      ctx.arcTo(x + w, y, x + w, y + tr, tr);
        ctx.lineTo(x + w, y + h - br);  ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
        ctx.lineTo(x + bl, y + h);      ctx.arcTo(x, y + h, x, y + h - bl, bl);
        ctx.lineTo(x, y + tl);          ctx.arcTo(x, y, x + tl, y, tl);
        ctx.closePath();
    }

    // PNG 导出后处理：把 canvas 四角裁成透明圆角。
    // 背景：html2canvas 会把 table 的 border-radius + overflow:hidden 裁成圆角，但被裁处露出的是画布底色
    // （backgroundColor:'#ffffff'）→ 导出图在深色纸张/文档上是「白色直角」，看着像没有圆角。
    // 这里保留白底（auto 主题的半透明叠加色需要纸底衬托），只把圆角之外裁成透明。
    // 关键：html2canvas 会在返回的 canvas 上残留变换矩阵（实测 scale=3 → matrix(3,0,0,3,-48,-48)，
    // 其中 -48 = 导出 iframe 的 body margin 16px × 3）；不先重置为单位矩阵，蒙版会被放大+平移，裁剪完全失效。
    function applyRoundedCorners(canvas, radiiCss, elemWidthCss) {
        if (!canvas || !elemWidthCss) return;
        const ctx = canvas.getContext('2d');
        const w = canvas.width, h = canvas.height;
        if (!w || !h) return;
        const k = w / elemWidthCss;   // canvas 像素 / CSS 像素（不写死 scale，兼容日后调整）
        const lim = Math.min(w, h) / 2;
        const [tl, tr, br, bl] = radiiCss.map(r => Math.max(0, Math.min((r || 0) * k, lim)));
        if (!tl && !tr && !br && !bl) return;   // 表格无圆角 → 保持原样
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);     // 清掉 html2canvas 残留变换（漏掉这步裁剪会失效）
        ctx.globalCompositeOperation = 'destination-in';
        ctx.beginPath();
        roundRectPath(ctx, 0, 0, w, h, [tl, tr, br, bl]);
        ctx.fillStyle = '#000';
        ctx.fill();
        ctx.restore();
    }

    // 导出图片的「纸底」色：跟随页面当前深浅，避免深色主题下深色表头压在纯白底上。
    // auto 模式的表头/条纹是半透明叠加色（rgba(...,0.08) 之类），必须有一层不透明纸底衬托，
    // 所以这里只接受不透明背景色：从 body 沿祖先链（含 html）取第一个不透明背景；
    // 都取不到时按主题兜底（深 #1a1a22 / 浅 #ffffff）。
    function getExportCanvasBg() {
        const isOpaque = (c) => {
            if (!c || c === 'transparent') return false;
            const m = /^rgba?\(([^)]+)\)$/.exec(c);
            if (!m) return true;                                   // 关键字色（如 white）视为不透明
            const p = m[1].split(',').map(s => parseFloat(s));
            return p.length < 4 || p[3] === 1;                     // 半透明底色不采纳（会重演整图半透明）
        };
        let el = document.body;
        while (el) {
            const bg = getComputedStyle(el).backgroundColor;
            if (isOpaque(bg)) return bg;
            el = el.parentElement;
        }
        return document.body.classList.contains('dark') ? '#1a1a22' : '#ffffff';
    }

    // 把克隆表格的列宽从「页面宽度」等比换算到「导出宽度」。
    // 两种列宽单位都要处理：
    //   · px（智能模式）：按 targetW / srcW 等比缩放；
    //   · %（均分模式）：按百分比直接换算成 targetW 的占比。
    //     ⚠ parseFloat('33.3333%') 会得到 33.3333，若当 px 处理会把三列压成 [33,33,846]。
    // 逐列取整后把误差补到最后一列，保证 Σcol 精确等于目标宽度（否则导出图会出现 1px 溢出）。
    function scaleCloneColumns(clone, srcW, targetW) {
        const colEls = [...clone.querySelectorAll('col')];
        if (!colEls.length) return [];
        targetW = Math.max(1, Math.round(targetW));
        const k = targetW / Math.max(1, srcW);
        // 逐列判断单位：均分模式写的是 %，智能模式写的是 px；不能只看第一列。
        const wants = colEls.map(col => {
            const raw = (col.style.width || '').trim();
            const num = parseFloat(raw);
            if (!isFinite(num) || num <= 0) return 0;
            return /%$/.test(raw) ? (targetW * num / 100) : (num * k);
        });
        if (!wants.some(w => w > 0)) return [];

        const scaled = wants.map(w => w > 0 ? Math.max(1, Math.round(w)) : 1);
        let last = -1;
        for (let i = scaled.length - 1; i >= 0; i--) {
            if (wants[i] > 0) { last = i; break; }
        }
        let total = scaled.reduce((a, b) => a + b, 0);
        // 取整误差补到最后一个有效列；若该列已被压到 1 仍超出，从最大列继续扣。
        if (last >= 0) {
            scaled[last] = Math.max(1, scaled[last] + (targetW - total));
            total = scaled.reduce((a, b) => a + b, 0);
        }
        let guard = 0;
        while (total > targetW && guard++ < scaled.length * 4) {
            let idx = 0;
            for (let i = 1; i < scaled.length; i++) if (scaled[i] > scaled[idx]) idx = i;
            if (scaled[idx] <= 1) break;
            const dec = Math.min(scaled[idx] - 1, total - targetW);
            scaled[idx] -= dec;
            total -= dec;
        }
        // 目标宽大于当前总和（例如所有列都被压到 1）：把剩余空间给最后一个有效列。
        if (total < targetW && last >= 0) {
            scaled[last] += targetW - total;
        }
        colEls.forEach((col, i) => { col.style.width = scaled[i] + 'px'; });
        clone.style.width = targetW + 'px';
        clone.style.tableLayout = 'fixed';
        return scaled;
    }

    // 限制单张画布约 64 MiB RGBA，并留出浏览器单边长度余量。
    function exportScale(node, requested) {
        const rect = node.getBoundingClientRect();
        const w = Math.ceil(rect.width), h = Math.ceil(rect.height);
        if (!w || !h) throw new Error('无法测量图片尺寸');
        const scale = Math.min(requested, 16384 / Math.max(w, h), Math.sqrt(16777216 / (w * h)));
        if (scale < 0.5) throw new Error('图片过长，请分段导出');
        if (scale < requested) showToast('图片较大，已自动降低导出倍率');
        return scale;
    }

    // 下载和复制都只需要 Blob；编码完成后立即释放像素缓冲。
    async function canvasToBlob(canvas, fallback = false) {
        try {
            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
            if (blob || !fallback) return blob;
            return await (await fetch(canvas.toDataURL('image/png'))).blob();
        } finally {
            canvas.width = canvas.height = 0;
        }
    }

    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 200);
    }

    let tablePngBusy = false;
    async function exportTableAsPNG(table) {
        if (tablePngBusy) { showToast('正在生成表格图片，请稍后重试'); return; }
        if (!window.html2canvas) { alert('html2canvas 未加载'); return; }
        tablePngBusy = true;
        let iframe = null;
        try {
            // 导出宽度：与页面所见 1:1（页面列宽来自脚本的 <colgroup>）；
            // 超过上限时等比缩小，避免超宽表生成过大的画布。
            const srcW = Math.max(1, Math.round(table.getBoundingClientRect().width));
            const targetW = Math.min(srcW, TABLE_EXPORT_MAX_WIDTH);

            // 深拷贝表格：保留 colgroup，使导出图的列宽分配与页面一致
            const clone = getCleanTableClone(table, { keepColGroup: true });
            cleanTableDecorations(clone, true);
            scaleCloneColumns(clone, srcW, targetW);

            // 收集页面上表格相关样式（全局注入 + DeepSeek 变量）；传入源表格以便抄其单元格文字色
            const styles = collectTableStyles(table);

            // 构建隔离 iframe：宽度按导出目标宽度给足（含 body 左右 margin 16×2）
            iframe = document.createElement('iframe');
            iframe.style.cssText =
                'position:fixed;top:-9999px;left:-9999px;width:' + (targetW + 32) + 'px;height:600px;';
            iframe.srcdoc = `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><style>${styles}</style></head>
<body style="margin:16px;">${clone.outerHTML}</body></html>`;

            await new Promise((resolve, reject) => {
                const timer = setTimeout(() => reject(new Error('表格渲染环境加载超时')), 3000);
                iframe.onload = () => { clearTimeout(timer); resolve(); };
                iframe.onerror = () => { clearTimeout(timer); reject(new Error('表格加载失败')); };
                document.body.appendChild(iframe);
            });

            const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
            const iframeTable = iframeDoc.querySelector('table');
            if (!iframeTable) throw new Error('iframe 中未找到表格元素');

            // 截图前读取四角圆角半径与元素 CSS 宽度（iframe 尚在文档中，样式可读）
            const tcs = (iframeDoc.defaultView || window).getComputedStyle(iframeTable);
            const radiiCss = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius']
                .map(p => parseFloat(tcs[p]) || 0);
            const elemWidthCss = iframeTable.getBoundingClientRect().width;

            const canvas = await html2canvas(iframeTable, {
                scale: exportScale(iframeTable, 3),
                backgroundColor: getExportCanvasBg(),   // 纸底跟随页面深浅（深色页面不再压在纯白底上）
                logging: false,
            });

            // 按「导出图片圆角」开关决定是否把四角裁成透明圆角（白底保留在圆角内；须在 toBlob 之前完成）
            if (tableExportRounded) applyRoundedCorners(canvas, radiiCss, elemWidthCss);

            const blob = await canvasToBlob(canvas, true);
            downloadBlob(blob, `table_${Date.now()}.png`);
        } catch (e) {
            console.error('PNG导出异常:', e);
            alert('导出PNG失败：' + (e.message || '未知错误'));
        } finally {
            tablePngBusy = false;
            iframe?.remove();
        }
    }

    // 收集页面上表格所需的样式，注入 iframe
    function collectTableStyles(sourceTable) {
        let css = '';

        const isDark = document.body.classList.contains('dark');
        const mode = tableThemeMode;

        // 单元格文字色 / 链接 / 行内代码：导出的 iframe 是一个没有 .ds-markdown 祖先、也不继承页面
        // color 的空白文档 —— 页面上那些 `.ds-markdown ...` 前缀的规则在其中根本不匹配。若不显式取值，
        // 深色纸底会落回浏览器默认：黑字、#0000EE 蓝链接（带下划线）、灰底 code，与页面观感明显不符。
        // 直接抄页面上该表格对应元素的实际计算样式最保真（取不到再按主题兜底）。
        let thColor = '', tdColor = '', aColor = '', aDeco = '', codeColor = '', codeBg = '';
        try {
            const probeTh = sourceTable && sourceTable.querySelector('th');
            const probeTd = sourceTable && sourceTable.querySelector('td');
            const probeA = sourceTable && sourceTable.querySelector('a');
            const probeCode = sourceTable && sourceTable.querySelector('code');
            if (probeTh) thColor = getComputedStyle(probeTh).color;
            if (probeTd) tdColor = getComputedStyle(probeTd).color;
            if (probeA) {
                const sa = getComputedStyle(probeA);
                aColor = sa.color;
                aDeco = sa.textDecorationLine;
            }
            if (probeCode) {
                const sc = getComputedStyle(probeCode);
                codeColor = sc.color;
                codeBg = sc.backgroundColor;
            }
        } catch (_) { /* 取不到就退回主题兜底色 */ }
        const fallbackColor = isDark ? '#e4e4e8' : '#1f2937';
        // code 背景：页面上取到的不透明底色优先，否则退回半透明灰（浅底上是浅灰、深底上是微亮块）
        const codeBgCss = (!codeBg || codeBg === 'transparent' || codeBg === 'rgba(0, 0, 0, 0)')
            ? 'rgba(128,128,128,0.1)' : codeBg;

        // 从页面提取表格相关样式（.ds-markdown 表格部分，含脚本注入的规则）
        for (const sheet of document.styleSheets) {
            try {
                for (const rule of sheet.cssRules || []) {
                    const txt = rule.cssText;
                    if (txt.includes('table') || txt.includes('th') || txt.includes('td') ||
                        txt.includes('.ds-markdown') || txt.includes('.md-code-block')) {
                        // 跳过脚本自己注入的 fixed 布局和导出按钮样式
                        if (txt.includes('table-layout: fixed') || txt.includes('table-internal-buttons')) continue;
                        css += txt + '\n';
                    }
                }
            } catch (_) {
                // 跨域样式表无法读取，忽略
            }
        }

        // 基础表格样式（兜底，根据当前主题模式选择配色）
        const bodyBg = getComputedStyle(document.body).backgroundColor || '#ffffff';
        css += /*css*/`
            body { background: ${bodyBg}; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
            table {
                width: 100%; border-collapse: separate; border-spacing: 0;
                margin: 1em 0; border-radius: 12px; overflow: hidden;
                box-shadow: 0 1px 3px rgba(0,0,0,0.05);
            }
            th, td {
                padding: 12px 16px; vertical-align: top;
                font-size: 14px; line-height: 1.5;
                white-space: normal; word-wrap: break-word;
                color: ${tdColor || fallbackColor};
            }
            th { font-weight: 600; color: ${thColor || tdColor || fallbackColor}; }
            ${tableHeadAlign === 'center' ? 'th { text-align: center; }' : ''}
            /* 链接：抄页面的实际色与下划线（iframe 内 .ds-markdown a 规则不匹配，否则落到默认 #0000EE + 下划线） */
            a { color: ${aColor || 'inherit'};${aDeco ? ` text-decoration: ${aDeco};` : ''} }
            /* 单元格内联代码的兜底样式（PNG iframe 导出图里的 code） */
            table code {
                background: ${codeBgCss}; padding: 2px 4px;
                border-radius: 4px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.9em;
                ${codeColor ? `color: ${codeColor};` : ''}
            }
            ${mode === 'auto' ? /* 自动透明叠加 */`
                th, td { border: 1px solid rgba(128,128,128,0.2); }
                th { background: rgba(128,128,128,0.08); border-bottom: 1px solid rgba(128,128,128,0.2); }
                tbody tr:nth-child(even) { background-color: rgba(128,128,128,0.04); }
            ` : isDark ? /* 双模式 — 深色 */`
                th, td { border: 1px solid #2d2d3d; }
                th { background: #1e1e2d; border-bottom: 1px solid #2d2d3d; color: #e4e4e8; }
                tbody tr:nth-child(even) { background-color: rgba(255,255,255,0.03); }
            ` : /* 双模式 — 浅色 */`
                th, td { border: 1px solid #e5e7eb; }
                th { background: #f3f4f6; border-bottom: 1px solid #e5e7eb; color: #1f2937; }
                tbody tr:nth-child(even) { background-color: #fafafa; }
            `}
        `;

        return css;
    }

    // rows/cells 按表格语义覆盖多 tbody、混合 th/td、tfoot，不把内嵌表行当作外层行。
    function tableTextRows(table, readCell) {
        const clone = getCleanTableClone(table);
        cleanTableDecorations(clone, false);
        return Array.from(clone.rows, row => Array.from(row.cells, readCell)).filter(row => row.length);
    }

    function exportTableAsCSV(table) {
        const rows = tableTextRows(table, getCellText);
        if (!rows.length) { alert('无数据'); return; }
        const csv = rows.map(r => r.map(c => {
            if (c.includes(',') || c.includes('"') || c.includes('\n')) c = '"' + c.replace(/"/g,'""') + '"';
            return c;
        }).join(',')).join('\n');
        const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
        downloadBlob(blob, `table_${Date.now()}.csv`);
    }

    function exportTableAsMD(table) {
        const rows = tableTextRows(table, getCellTextForMarkdown);
        if (!rows.length) { alert('无数据'); return; }
        rows.splice(1, 0, rows[0].map(() => '---'));
        const md = rows.map(r => '| ' + r.join(' | ') + ' |').join('\n');
        return copyTextWithFallback(md, '表格已复制为 Markdown');
    }

    async function copyTextWithFallback(text, successMsg) {
        try {
            await navigator.clipboard.writeText(text);
        } catch (_) {
            const ta = document.createElement('textarea');
            const active = document.activeElement;
            let ok = false;
            try {
                ta.value = text;
                ta.readOnly = true;
                ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
                document.body.appendChild(ta);
                ta.focus({ preventScroll: true });
                ta.select();
                ta.setSelectionRange(0, ta.value.length);
                ok = document.execCommand('copy');
            } catch (e) {
                console.error('[deepseektool] 剪贴板兜底写入异常:', e);
            } finally {
                ta.remove();
                active?.focus?.({ preventScroll: true });
            }
            if (!ok) { alert('复制失败，请手动复制'); return; }
        }
        showToast(successMsg);
    }

    // 先清外链图标，再处理引用，以免删除角标后丢失相邻图标的识别依据。
    function cleanTableDecorations(clone, png) {
        clone.querySelectorAll('span, sup, i, em, a').forEach(el => {
            let prev = el.previousSibling;
            while (prev?.nodeType === Node.TEXT_NODE && !prev.textContent.trim()) prev = prev.previousSibling;
            if (/^[-–—]+$/.test(el.textContent.trim()) && prev?.matches?.('a[href]')) el.remove();
        });
        clone.querySelectorAll('a[href]').forEach(a => {
            const cite = /^[-–—]\s*(\d{1,3})$/.exec(a.textContent.trim());
            if (!cite || !a.getAttribute('href')) return;
            if (png || !tableKeepCitations) a.remove();
            else a.textContent = cite[1];
        });
    }

    // 在单元格最外层统一处理换行和管道，避免嵌套元素重复转义。
    function tableCellContent(cell, md) {
        let text = '';
        for (const n of cell.childNodes) {
            if (n.nodeType === Node.TEXT_NODE) text += n.textContent;
            else if (n.nodeName === 'BR') text += '\n';
            else if (n.nodeType === Node.ELEMENT_NODE) {
                if (n.tagName === 'A') {
                    const href = n.getAttribute('href'), label = n.textContent.trim();
                    if (!href || href === label) text += label;
                    else text += md ? `[${label}](${href})` : `${label} (${href})`;
                } else if (md && n.tagName === 'CODE') text += '`' + n.textContent + '`';
                else {
                    const mark = !md ? '' : ({ STRONG: '**', B: '**', EM: '*', I: '*' }[n.tagName] || '');
                    text += mark + tableCellContent(n, md) + mark;
                }
            }
        }
        return text;
    }

    function getCellTextForMarkdown(cell) {
        return tableCellContent(cell, true).replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|');
    }

    function getCellText(cell) {
        return tableCellContent(cell, false).replace(/[^\S\n]+/g, ' ').replace(/ *\n */g, '\n').trim();
    }

    // 横向滚动壳会截获 sticky；只平移原表头，保留原列宽、横向裁剪和语义。
    function resetTableHead(head) {
        if (!head?.classList.contains('ds-follow-head')) return;
        head.classList.remove('ds-follow-head');
        head.style.removeProperty('--ds-head-y');
    }

    function positionTableHead(table, readingBottom) {
        const head = table.tHead;
        if (!head) return;
        const list = table.closest('.ds-virtual-list')?.getBoundingClientRect();
        const top = Math.max(list?.top ?? 0, window.visualViewport?.offsetTop ?? 0);
        const room = Math.min(readingBottom, list?.bottom ?? Infinity) - top;
        const rect = table.getBoundingClientRect();
        if (rect.top >= top || rect.bottom <= top || rect.height <= room) return resetTableHead(head);
        const height = head.getBoundingClientRect().height;
        if (!height || room < height * 2) return resetTableHead(head);
        // 触底时与最后一行一起退出，不跨到下一张表。
        const offset = Math.min(top - rect.top, rect.height - height);
        if (offset <= 0) return resetTableHead(head);
        const y = offset + 'px';
        if (head.style.getPropertyValue('--ds-head-y') !== y) head.style.setProperty('--ds-head-y', y);
        if (!head.classList.contains('ds-follow-head')) head.classList.add('ds-follow-head');
    }

    // 只在滚动帧读取与视口相交的表格，绝对定位仍以所在消息为坐标系。
    const visibleTables = new Set();
    let tableIntersection = null;
    let scrollController = null;
    const trackedTables = new Set();
    let visibleFrame = 0;
    let composerBoundary = null;

    function syncVisibleTables() {
        if (!visibleTables.size || visibleFrame) return;
        visibleFrame = requestAnimationFrame(() => {
            visibleFrame = 0;
            const bottom = getReadingBottom();
            for (const table of visibleTables) {
                positionTableHead(table, bottom);
                const bc = _btnsOfTable.get(table);
                if (bc?.isConnected) positionTableButtons(table, bc, bottom);
            }
        });
    }

    function getReadingBottom() {
        const view = window.visualViewport;
        const bottom = view ? view.offsetTop + view.height : window.innerHeight;
        const rect = composerBoundary?.isConnected && composerBoundary.getBoundingClientRect();
        return rect && rect.height && rect.top > 0 && rect.bottom > bottom / 2
            ? Math.min(bottom, rect.top) : bottom;
    }

    function stopTableTracking() {
        tableIntersection?.disconnect();
        scrollController?.abort();
        tableIntersection = scrollController = null;
        cancelAnimationFrame(visibleFrame);
        visibleFrame = 0;
        trackedTables.clear();
        visibleTables.clear();
    }

    function trackTable(table) {
        if (!table.tHead && !_btnsOfTable.has(table)) return untrackTable(table);
        if (trackedTables.has(table)) return;
        if (!scrollController) {
            scrollController = new AbortController();
            const options = { capture: true, passive: true, signal: scrollController.signal };
            window.addEventListener('scroll', syncVisibleTables, options);
            window.visualViewport?.addEventListener('scroll', syncVisibleTables, options);
            if (typeof IntersectionObserver !== 'undefined') {
                tableIntersection = new IntersectionObserver(entries => {
                    for (const { target, isIntersecting } of entries) {
                        if (isIntersecting && trackedTables.has(target)) visibleTables.add(target);
                        else { visibleTables.delete(target); resetTableHead(target.tHead); }
                    }
                    syncVisibleTables();
                });
            }
        }
        trackedTables.add(table);
        if (tableIntersection) tableIntersection.observe(table);
        else visibleTables.add(table);
    }

    function untrackTable(table) {
        if (!trackedTables.delete(table)) return;
        resetTableHead(table.tHead);
        tableIntersection?.unobserve(table);
        visibleTables.delete(table);
        if (!trackedTables.size) stopTableTracking();
    }

    // ==================== 表格放大层（只读） ====================
    const TABLE_ZOOM_ID = 'ds-table-zoom-overlay';
    const TABLE_ZOOM_BOX_ID = 'ds-table-zoom-box';
    const TABLE_ZOOM_COL_MIN = 80;   // 列宽下限：连它都分不到就不压了，改横向滚动（与「均分 + 最小宽度保护」同口径）
    const TABLE_ZOOM_PAD = 32;       // 内容盒左右 padding 合计（#ds-table-zoom-box 为 16px × 2）

    function closeTableZoom() {
        const ov = document.getElementById(TABLE_ZOOM_ID);
        if (ov) ov.remove();
        document.removeEventListener('keydown', onZoomEsc, true);
        window.removeEventListener('resize', onZoomResize);
        clearTimeout(_tableZoomResizeTimer);
    }

    function onZoomEsc(e) {
        if (e.key !== 'Escape') return;
        // 模态层：Esc 只用来关它，别让页面或其它模块同时响应
        e.preventDefault(); e.stopPropagation();
        closeTableZoom();
    }

    let _tableZoomResizeTimer = null;
    function onZoomResize() {
        clearTimeout(_tableZoomResizeTimer);
        _tableZoomResizeTimer = setTimeout(() => {
            const box = document.getElementById(TABLE_ZOOM_BOX_ID);
            if (box) layoutZoomTable(box);   // 可用宽度变了 → 按新宽度重算列宽
        }, 150);
    }

    // 列宽分配：装得下就原样返回（自然宽度，不拉伸）；
    // 装不下时阈值 A = target/n —— 自然宽 ≤ A 的列保持自然宽（短列不跟随压窄，仍一行放得下），> A 的列
    // 均分剩余；均分后不足 80px 就返回 null，交给横向滚动。小列恒 ≤ A ≤ 大列，不会出现小列比大列宽。
    function distributeCols(natural, target) {
        const n = natural.length;
        if (!n || !(target > 0)) return null;
        const total = natural.reduce((a, b) => a + b, 0);
        if (total <= target + 0.5) return natural;           // 装得下 → 自然宽度原样（调用方只读）
        const avg = target / n;
        const smallTotal = natural.reduce((s, w) => s + (w <= avg ? w : 0), 0);
        const bigCount = natural.filter(w => w > avg).length;
        if (!bigCount) return null;
        const bigW = (target - smallTotal) / bigCount;       // 均分后的长列宽度
        if (bigW < TABLE_ZOOM_COL_MIN) return null;          // 压不动 → 不压，交给横向滚动
        return natural.map(w => (w <= avg ? w : bigW));
    }

    // 测量期临时展平硬换行（<br> → 空格、块级子元素 → 行内并在其前补空格）：硬换行会把 max-content 卡在
    // 「最长一行」上，量到的自然宽度偏小（实测同一段文字：纯长句 602px、含 <br> 只有 280px）。
    // 只服务测量，返回的还原函数必须在读完宽度后立刻调用。
    function flattenCellBreaks(cells) {
        const restore = [];
        cells.forEach(cell => {
            cell.querySelectorAll('br').forEach(br => {
                const sp = document.createTextNode(' ');
                br.parentNode.replaceChild(sp, br);
                restore.push(() => { if (sp.parentNode) sp.parentNode.replaceChild(br, sp); });
            });
            cell.querySelectorAll('p, div, li').forEach(el => {
                const display = el.style.display, priority = el.style.getPropertyPriority('display');
                el.style.setProperty('display', 'inline', 'important');
                restore.push(() => el.style.setProperty('display', display, priority));
                // 块级之间原本靠换行分隔，展平后要补一个空格，否则两段文字会粘在一起（测量偏窄）
                const gap = document.createTextNode(' ');
                el.parentNode.insertBefore(gap, el);
                restore.push(() => { if (gap.parentNode) gap.parentNode.removeChild(gap); });
            });
        });
        return () => restore.forEach(fn => fn());
    }

    function layoutZoomTable(box) {
        const table = box.querySelector('table');
        const headRow = table && (table.querySelector('thead tr') || table.querySelector('tr'));
        if (!table || !headRow || !headRow.cells.length) return;
        const cells = table.querySelectorAll('th, td');
        // 覆盖页面的默认列宽规则。
        const set = (el, prop, val) => el.style.setProperty(prop, val, 'important');

        // 页面会在单元格上留 min/max-width 约束（来自类规则而非内联，克隆清洗碰不到），
        // fixed 布局下它把写死的列宽整个扭曲（写 218px 渲染成 369.5px）→ 压成 0 / none。
        cells.forEach(c => { set(c, 'min-width', '0'); set(c, 'max-width', 'none'); });

        // <col> 的宽度在 fixed 布局下**优先于首行单元格**，同样会盖掉写死的列宽 → 清成 auto。
        // 选择器必须用 'col'：页面把 <col> 直接挂在 <table> 下，'colgroup col' 会漏掉。
        table.querySelectorAll('col').forEach(c => set(c, 'width', 'auto'));

        // 阶段一：nowrap 铺开 + 展平硬换行，量每列的真实自然宽度（浏览器按整列 max-content 算，不用采样估算）
        set(table, 'table-layout', 'auto');
        set(table, 'width', 'max-content');
        set(table, 'max-width', 'none');
        // 上一次布局写入的列宽不能参与 resize 后的新测量。
        cells.forEach(c => { set(c, 'width', 'auto'); set(c, 'white-space', 'nowrap'); });
        const restoreBreaks = flattenCellBreaks(cells);
        let natural;
        try { natural = Array.from(headRow.cells, c => c.getBoundingClientRect().width); }
        finally { restoreBreaks(); }

        // 阶段二：定宽 —— 宽度定了，装不下的文本才开始换行（阶段一不能换行，否则量不到真实宽度）
        cells.forEach(c => set(c, 'white-space', 'normal'));
        table.querySelectorAll('pre').forEach(p => set(p, 'white-space', 'pre-wrap'));   // 代码块默认不换行，会溢出到邻列

        // 可用宽度**按 75vw 算，不能读 box.clientWidth**：盒子是 shrink-to-fit，表格窄时盒子跟着缩，
        // 读到的可用宽会被表格当前宽度绑架（实测展平量到 604，却因 W 读成 373 又压回 373）。
        const W = Math.round(window.innerWidth * 0.75) - TABLE_ZOOM_PAD + 1;
        // 每列需求向上取整 +1：max-content 常是小数（实测某列 159.41），写回的宽度只能是整 px，
        // `Math.round` 少掉的那零点几 px 恰好让「刚好占满一行」的单元格多折一个字。
        const need = natural.map(v => Math.ceil(v) + 1);
        const naturalTotal = need.reduce((a, b) => a + b, 0);
        // 目标总宽 = 各列自然宽之和，只有超过可用宽才压缩（窄表该多宽就多宽，不做下限、不铺满）。
        const widths = distributeCols(need, Math.min(naturalTotal, W));
        // 写死宽度（fixed + 每列 px）：不能退回 max-content 表达「自然宽度」——
        // max-content 会再次被硬换行卡在「最长一行」上（实测展平量到 614、退回后渲染又变回 373）。
        const total = widths && naturalTotal > W + 0.5 ? W : naturalTotal;
        set(table, 'table-layout', 'fixed');
        set(table, 'width', Math.round(total) + 'px');
        for (let i = 0; i < headRow.cells.length; i++) {
            set(headRow.cells[i], 'width', Math.round((widths || need)[i]) + 'px');
        }
    }

    function openTableZoom(table) {
        if (!table || !table.isConnected) return;
        closeTableZoom();   // 单实例（与控制面板同款写法）

        const overlay = document.createElement('div');
        overlay.id = TABLE_ZOOM_ID;
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', '放大查看表格');
        const box = document.createElement('div');
        box.id = TABLE_ZOOM_BOX_ID;

        // 克隆 + 包一层 .ds-markdown：页面与脚本的表格视觉全靠这个祖先选择器命中（不包就只剩网页默认样式）
        const md = document.createElement('div');
        md.className = 'ds-markdown';
        const clone = getCleanTableClone(table);
        // 副本挂到页面后，避免被增量观察器再次折叠。
        clone.querySelectorAll('pre').forEach(pre => pre.setAttribute('data-fold-processed', 'true'));
        clone.removeAttribute('id');
        clone.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
        md.appendChild(clone);
        box.appendChild(md);

        const close = document.createElement('button');
        close.id = 'ds-table-zoom-close';
        close.type = 'button';
        close.textContent = '×';
        close.setAttribute('aria-label', '关闭');
        close.addEventListener('click', closeTableZoom);

        overlay.appendChild(box);
        overlay.appendChild(close);
        overlay.addEventListener('click', e => { if (e.target === overlay) closeTableZoom(); });
        document.body.appendChild(overlay);

        close.focus({ preventScroll: true });
        layoutZoomTable(box);   // 必须已入文档：要读布局
        document.addEventListener('keydown', onZoomEsc, true);
        window.addEventListener('resize', onZoomResize);
    }

    runtime.register({ id: 'table-zoom', destroy: closeTableZoom });

    // 按钮组挂在**消息体**上而不是 <table> 内：
    //   ① 表格有 overflow:hidden（圆角裁剪），放在表格内部的「外部」部分会被裁掉；
    //   ② absolute 相对表格定位只能贴表格边界内侧，做不到「表格右下角之外」。
    const _btnsOfTable = new WeakMap();   // table → 按钮容器
    const _tableOfBtns = new WeakMap();   // 按钮容器 → table

    // 导出函数既可能同步抛出，也可能返回 rejected Promise。
    async function runTableExport(fn, table, label) {
        try { await fn(table); }
        catch (e) {
            console.error('[deepseektool] ' + label + '导出异常:', e);
            alert(label + '导出失败：' + (e?.message || e));
        }
    }

    function addButtonsToTable(table) {
        if (!tableButtonsEnabled || table.closest('#ds-table-zoom-overlay')) return;
        const existing = _btnsOfTable.get(table);
        const host = table.closest('.ds-markdown') || table.parentElement;
        if (!host) return;
        if (existing?.isConnected && existing.parentElement === host) return;
        if (existing) disposeTableButtons(existing);
        if (table.getAttribute('data-internal-buttons-added') === 'true') dedupeTableButtons(host);

        if (getComputedStyle(host).position === 'static') {
            // 记住原值：移除按钮后要还原，避免永久改掉消息体的定位上下文。
            if (host.dataset.dsOrigPosition === undefined) {
                host.dataset.dsOrigPosition = host.style.position || '';
            }
            host.style.position = 'relative';
        }

        table.setAttribute('data-internal-buttons-added', 'true');
        const bc = document.createElement('div');
        bc.className = 'table-internal-buttons';
        const controller = new AbortController();

        // 导出按钮图标：内联 SVG data URI（与面板图标同源），不依赖远程图标服务。
        const TABLE_EXPORT_ICON_BODIES = {
            zoom: '<path d="M5 5h5V3H3v7h2V5m14 0v5h2V3h-7v2h5M5 19v-5H3v7h7v-2H5m14 0h-5v2h7v-7h-2v5z"/>',
            png: '<path d="M19 19H5V5h14m0-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2m-5.04 9.29l-2.75 3.54l-1.96-2.36L6.5 17h11z"/>',
            csv: '<path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8zm4 18H6V4h7v5h5zm-8-1l2-4H9v-5h6v5l-2 4z"/>',
            md: '<path d="M20.56 18H3.44C2.65 18 2 17.37 2 16.59V7.41C2 6.63 2.65 6 3.44 6h17.12c.79 0 1.44.63 1.44 1.41v9.18c0 .78-.65 1.41-1.44 1.41M6.81 15.19v-3.66l1.92 2.35l1.92-2.35v3.66h1.93V8.81h-1.93l-1.92 2.35l-1.92-2.35H4.89v6.38zM19.69 12h-1.92V8.81h-1.92V12h-1.93l2.89 3.28z"/>',
        };
        const tableExportIconUrl = (name) => 'data:image/svg+xml,' + encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" color="#5b6472" fill="#5b6472">'
            + TABLE_EXPORT_ICON_BODIES[name] + '</svg>'
        );

        // 导出按钮图标（内联 data URI）；emoji 作最后兜底（二者择一，不叠加）
        const makeExportBtn = (emoji, icon, tooltip, onClick) => {
            const b = document.createElement('button');
            b.className = 'internal-export-btn';
            b.type = 'button';
            b.setAttribute('aria-label', tooltip);
            b.setAttribute('data-tooltip', tooltip);
            const showEmoji = () => { b.innerHTML = ''; b.textContent = emoji; };
            const im = document.createElement('img');
            im.className = 'export-btn-ic';
            im.alt = '';
            im.draggable = false;
            im.src = tableExportIconUrl(icon);
            im.addEventListener('error', showEmoji, { signal: controller.signal });
            b.appendChild(im);
            b.addEventListener('click', e => { e.stopPropagation(); onClick(); }, { signal: controller.signal });
            return b;
        };

        const pngBtn = makeExportBtn('📸', 'png', '导出为 PNG', () => runTableExport(exportTableAsPNG, table, 'PNG'));
        const csvBtn = makeExportBtn('📄', 'csv', '导出为 CSV', () => runTableExport(exportTableAsCSV, table, 'CSV'));
        const mdBtn  = makeExportBtn('📝', 'md', '导出为 Markdown', () => runTableExport(exportTableAsMD, table, 'Markdown'));
        const zoomBtn = makeExportBtn('⛶', 'zoom', '放大查看（只读，Esc / 点空白关闭）', () => openTableZoom(table));

        bc.appendChild(pngBtn); bc.appendChild(csvBtn); bc.appendChild(mdBtn); bc.appendChild(zoomBtn);
        host.appendChild(bc);
        _btnsOfTable.set(table, bc);
        _tableOfBtns.set(bc, table);
        bc.style.right = bc.style.bottom = 'auto';
        trackTable(table);
        bindTableButtonHover(table, bc, controller);
        positionTableButtons(table, bc);
    }

    // 悬停控制：按钮在表格之外，紧靠 `table:hover` 无法覆盖按钮区，
    // 鼠标穿过 12px 间隙时会瞬间丢失悬停 → 按钮消失、点不到。
    // 这里把「表格」与「按钮组（含其 padding 桥接区）」合并成一个悬停域，
    // 并用 140ms 延迟隐藏吸收短暂的指针越界。
    function bindTableButtonHover(table, bc, controller) {
        const { signal } = controller;
        bc.disposeHover = () => {
            if (signal.aborted) return;
            controller.abort();
            clearTimeout(hideTimer);
            if (!table.tHead) untrackTable(table);
        };
        let hideTimer = null;
        const show = () => { clearTimeout(hideTimer); bc.classList.add('is-visible'); };
        const hide = () => {
            clearTimeout(hideTimer);
            hideTimer = setTimeout(() => bc.classList.remove('is-visible'), 140);
        };
        table.addEventListener('mouseenter', show, { signal });
        table.addEventListener('mouseleave', hide, { signal });
        bc.addEventListener('mouseenter', show, { signal });
        bc.addEventListener('mouseleave', hide, { signal });
    }

    function positionTableButtons(table, bc, readingBottom) {
        const host = bc.parentElement;
        if (!host || !table.isConnected) return;
        const tr = table.getBoundingClientRect();
        const mr = host.getBoundingClientRect();
        const hostW = host.clientWidth || mr.width;
        // 上限：留白足够时停在消息区外（left = hostW，保持「表格右下角之外」的设计）；
        // 留白不足时收进视口内。旧实现只 min(hostW)，没扣按钮组自身宽度
        // （12px 桥接 + 32px 按钮 = 44px），窄窗口下按钮右缘会超出视口/被裁。
        const btnW = bc.offsetWidth || 44;
        const viewportRight = document.documentElement.clientWidth;
        const maxLeft = Math.max(0, Math.min(hostW, viewportRight - mr.left - btnW));
        const left = Math.min(tr.right - mr.left, maxLeft);
        const h = bc.offsetHeight || 152;   // 4×32 + 3×8，未完成布局时兜底
        const list = host.closest('.ds-virtual-list')?.getBoundingClientRect();
        const top = Math.max(list?.top ?? 0, window.visualViewport?.offsetTop ?? 0);
        const bottom = Math.min(readingBottom ?? getReadingBottom(), list?.bottom ?? Infinity) - 12;
        // 短表保持原位；长表底部可见时归位，初入视口时不越过表格上沿。
        const follow = tr.height > bottom - top && bottom - top >= h;
        const y = follow ? Math.max(tr.top, Math.min(tr.bottom, bottom) - h) : tr.bottom - h;
        const xPx = Math.round(left) + 'px';
        const yPx = Math.round(y - mr.top) + 'px';
        if (bc.style.left !== xPx) bc.style.left = xPx;
        if (bc.style.top !== yPx) bc.style.top = yPx;
    }

    // 批量重排按钮位置（rAF 合帧）：表格宽/高变化、窗口 resize 后调用。
    let _btnSyncRaf = null;
    const pendingButtonHosts = new Set();
    function syncTableButtonPositions(host = document) {
        syncVisibleTables();
        if (!tableButtonsEnabled) return;
        if (host === document) pendingButtonHosts.clear();
        if (!pendingButtonHosts.has(document)) pendingButtonHosts.add(host);
        if (_btnSyncRaf) return;
        _btnSyncRaf = requestAnimationFrame(() => {
            _btnSyncRaf = null;
            const bottom = getReadingBottom();
            for (const root of pendingButtonHosts) {
                root.querySelectorAll('.table-internal-buttons').forEach(bc => {
                    const table = _tableOfBtns.get(bc);
                    if (table?.isConnected) positionTableButtons(table, bc, bottom);
                });
            }
            pendingButtonHosts.clear();
        });
    }

    // DOM 变化直接使对应表格失效，不再以行数和文本长度推测是否发生变化。
    // 弱集合只记录已处理状态；强引用仅保留到本轮刷新或节点移除。
    const _tableFingerprints = new WeakSet();
    const dirtyTables = new Set();
    const TABLE_DEBOUNCE_MS = 200;
    const TABLE_MAX_DELAY_MS = 800;
    let tableIdleTimer = null;
    let tableDeadlineTimer = null;

    function cancelTableTimers() {
        clearTimeout(tableIdleTimer);
        clearTimeout(tableDeadlineTimer);
        tableIdleTimer = tableDeadlineTimer = null;
    }

    function layoutDirtyTables() {
        cancelTableTimers();
        if (!dirtyTables.size) return;
        if (!_tableWidthProbe?.isConnected) ensureTableWidthObserver();
        const batch = Array.from(dirtyTables);
        dirtyTables.clear();
        for (const table of batch) {
            if (!table.isConnected) continue;
            const container = table.closest('.ds-markdown');
            if (!container) continue;
            try {
                container.style.overflowX = 'visible';
                container.style.maxWidth = '100%';
                applyTableStyles(table);
                addButtonsToTable(table);
                trackTable(table);
                _tableFingerprints.add(table);
            } catch (error) { console.error('[DS Toolbox] 表格布局失败', error); }
        }
    }

    function queueTable(table) {
        if (!table.isConnected || !table.closest('.ds-markdown') || table.closest('#ds-table-zoom-overlay')) return;
        _tableFingerprints.delete(table);
        dirtyTables.add(table);
        clearTimeout(tableIdleTimer);
        tableIdleTimer = setTimeout(layoutDirtyTables, TABLE_DEBOUNCE_MS);
        // 流式输出可能长期没有静默窗口，首条变化设下的截止时间不能被后续变化推迟。
        if (tableDeadlineTimer === null) {
            tableDeadlineTimer = setTimeout(layoutDirtyTables, TABLE_MAX_DELAY_MS);
        }
    }

    function releaseTable(table) {
        dirtyTables.delete(table);
        _tableFingerprints.delete(table);
        setTableScrollHost(table, false);
        removeTableButtons(table);
        untrackTable(table);
    }

    function collectTableMutation(m) {
        if (m.type === 'characterData') {
            const table = m.target.parentElement?.closest('table');
            if (table) queueTable(table);
            return;
        }
        if (m.type !== 'childList') return;
        // 列宽落盘会替换 colgroup 或其子节点，不能把它们再当成新的内容。
        if (m.target.nodeName === 'COLGROUP' || m.target.nodeName === 'COL') return;
        const owner = m.target.closest('table');
        let changed = false;
        function visit(node, handle) {
            if (node.nodeName === 'COLGROUP' || node.nodeName === 'COL') return;
            changed = true;
            if (node.nodeType !== Node.ELEMENT_NODE) return;
            if (node.matches('table')) handle(node);
            if (node.childElementCount) node.querySelectorAll('table').forEach(handle);
        }
        for (const node of m.removedNodes) visit(node, releaseTable);
        for (const node of m.addedNodes) visit(node, queueTable);
        if (owner && changed) queueTable(owner);
    }

    // 全量路径仅在初始化和全局布局失效时使用；已排队的流式工作一并消化。
    function processAllTables() {
        ensureTableWidthObserver();
        document.querySelectorAll('.ds-markdown table').forEach(table => {
            if (!table.closest('#ds-table-zoom-overlay') && !_tableFingerprints.has(table)) dirtyTables.add(table);
        });
        layoutDirtyTables();
    }

    // 列宽与表宽均为绝对 px 快照，可用宽度变化时清除已处理标记并立即重排。
    let _lastLayoutWidths = '';
    let readingWidthPreview = false;
    function invalidateTableLayout(force) {
        if (!force && readingWidthPreview) return;
        // 只按宽度签名去重：窗口高度变化 / 双触发（window.resize + ResizeObserver）时不重复测量。
        // 内容与结构变化由 collectTableMutation 独立处理，不受宽度去重影响。
        const widths = [...document.querySelectorAll('.ds-markdown')].map(m => m.clientWidth).join(',');
        if (!force && widths === _lastLayoutWidths) {
            syncTableButtonPositions();
            return;
        }
        _lastLayoutWidths = widths;
        document.querySelectorAll('.ds-markdown table').forEach(t => _tableFingerprints.delete(t));
        processAllTables();
        syncTableButtonPositions();
    }

    // 容器级宽度变化（侧栏收放 / 分屏 / 滚动条出现 / 官网布局调整）不会触发 window.resize。
    // 表格列宽是 px 快照，必须由 ResizeObserver 兜底失效；观察消息可见区（其宽度随可用宽度变化）。
    // 注意：不能观察 .ds-virtual-list-items —— 它的宽度是「容器全宽」，宽屏档位只改内层 padding，
    // 元素自身宽度不变，ResizeObserver 不会触发。
    let _tableWidthObserver = null;
    let _tableWidthProbe = null;
    let _tableWidthTimer = null;
    let _lastTableWidth = 0;
    function getTableWidthProbeEl() {
        const md = document.querySelector('.ds-markdown');
        if (!md) return null;
        return md.closest('.ds-virtual-list-visible-items') || md.parentElement || md;
    }
    function disconnectTableWidthObserver() {
        clearTimeout(_tableWidthTimer);
        _tableWidthTimer = null;
        _tableWidthObserver?.disconnect();
        _tableWidthProbe = null;
    }
    function ensureTableWidthObserver() {
        if (typeof ResizeObserver === 'undefined') return;
        const el = getTableWidthProbeEl();
        if (el === _tableWidthProbe) return;
        disconnectTableWidthObserver();
        if (!el) return;
        if (!_tableWidthObserver) {
            _tableWidthObserver = new ResizeObserver(entries => {
                for (const entry of entries) {
                    if (entry.target !== _tableWidthProbe) continue;
                    // 与首次测量统一使用边框盒，避免 padding / border 触发一次虚假失效。
                    const w = entry.borderBoxSize?.[0]?.inlineSize ?? entry.target.getBoundingClientRect().width;
                    if (Math.abs(w - _lastTableWidth) < 1) continue;
                    _lastTableWidth = w;
                    clearTimeout(_tableWidthTimer);
                    _tableWidthTimer = setTimeout(() => invalidateTableLayout(), 100);
                }
            });
        }
        _tableWidthObserver.observe(el, { box: 'border-box' });
        _tableWidthProbe = el;
        _lastTableWidth = el.getBoundingClientRect().width;
    }

    runtime.register({
        id: 'table',
        init(signal) {
            applyTableThemeClass(tableThemeMode);
            applyTableHeadAlign(tableHeadAlign);
            setTableButtonsAlways(tableButtonsAlways);
            dedupeTableButtons();
            processAllTables();
            window.addEventListener('resize', () => {
                clearTimeout(_tableWidthTimer);
                _tableWidthTimer = setTimeout(() => invalidateTableLayout(), 100);
            }, { signal });
            window.visualViewport?.addEventListener('resize', syncVisibleTables, { signal });
        },
        onSettingsChange(has) {
            if (has(STORAGE_TABLE_THEME_MODE)) applyTableThemeClass(tableThemeMode);
            if (has(STORAGE_TABLE_HEAD_ALIGN)) applyTableHeadAlign(tableHeadAlign);
            if (has(STORAGE_TABLE_BUTTONS_ALWAYS)) setTableButtonsAlways(tableButtonsAlways);
            if (has(STORAGE_TABLE_BUTTONS_ENABLED)) toggleTableButtons(tableButtonsEnabled);
            const layoutChanged = has(STORAGE_TABLE_WIDTH_ALGO, STORAGE_TABLE_FILL, STORAGE_TABLE_OVERFLOW);
            if (layoutChanged) invalidateTableLayout(true);  // 算法变化，即使容器等宽也必须重算
        },
        onMutation({ records }) {
            records.forEach(collectTableMutation);
            // 不能依赖下次排版：切到空会话时可能没有新表格。
            if (_tableWidthProbe && !_tableWidthProbe.isConnected) ensureTableWidthObserver();
        },
        onReadingWidthChange(phase) {
            readingWidthPreview = phase === 'preview';
            if (!readingWidthPreview) invalidateTableLayout();
        },
        onComposerResize(host) {
            composerBoundary = host;
            syncVisibleTables();
        },
        destroy() {
            document.querySelectorAll('.ds-markdown table').forEach(releaseTable);
            stopTableTracking();
            composerBoundary = null;
            readingWidthPreview = false;
            cancelTableTimers();
            disconnectTableWidthObserver();
            dirtyTables.clear();
            cancelAnimationFrame(_btnSyncRaf);
            _btnSyncRaf = null;
            pendingButtonHosts.clear();
        },
    });

    // 预览只改变可见性，不模拟点击、不搬动原生节点；观察器仅排队受影响的消息。
    const thinkPreview = (() => {
        const CONTENT = '.ds-think-content';
        const EXCLUDE = 'pre, .md-code-block, .ds-assistant-message-main-content';
        const TITLE = /^(?:正在思考|已思考|思考中|Thinking\b|Thought\b)/i;
        const active = new Map();
        const managed = new Set();
        let managedNodes = new WeakMap();
        const pending = new Set();
        let timer = null;
        let running = false;

        function signature(msg) {
            const key = msg.closest('[data-virtual-list-item-key]')?.dataset.virtualListItemKey || msg.dataset.messageId;
            if (key) return `${location.pathname}:key:${key}`;
            // 虚拟列表没有稳定键时不能用可视序号，否则滚动时会误伤另一条消息。
            if (msg.closest('.ds-virtual-list')) return null;
            return `${location.pathname}:index:${Array.prototype.indexOf.call(document.querySelectorAll('.ds-message'), msg)}`;
        }

        function header(root) {
            const hashed = root.querySelector(THINK_TITLE_SELECTOR);
            if (hashed && !hashed.closest(CONTENT + ", " + EXCLUDE) && isThinkTitleBar(hashed)) return hashed;
            for (const el of root.querySelectorAll('div, span, button')) {
                if (el.childElementCount || el.closest(CONTENT + ", " + EXCLUDE)) continue;
                const text = el.textContent.trim();
                if (text.length <= 48 && TITLE.test(text)) return el;
            }
            return null;
        }

        function directChild(root, node) {
            while (node.parentElement !== root) node = node.parentElement;
            return node;
        }

        // 同一标题下的思考段和中间的工具调用只能有一个滚动窗口。不能把回答一起裁掉。
        function unitFor(segment, msg) {
            let root = segment.parentElement;
            while (root) {
                const bar = root.closest(CONTENT) ? null : header(root);
                if (bar) {
                    const row = directChild(root, bar);
                    const pieces = [...root.querySelectorAll(CONTENT)].filter(el => !el.closest(EXCLUDE));
                    const first = directChild(root, pieces[0]);
                    const last = directChild(root, pieces[pieces.length - 1]);
                    const children = [...root.children];
                    if (children.indexOf(row) >= children.indexOf(first)) return null;
                    const bodies = children.slice(children.indexOf(first), children.indexOf(last) + 1);
                    if (bodies.some(el => el.matches('.ds-assistant-message-main-content') || el.querySelector('.ds-assistant-message-main-content'))) return null;
                    const box = first === last ? first : root;
                    if (box === root && children.length !== bodies.length + 1 && thinkDisplayMode === 'preview') return null;
                    return { msg, bar, row, box, bodies, pieces };
                }
                if (root === msg) break;
                root = root.parentElement;
            }
            return null;
        }

        function hidden({ pieces, msg }) {
            return pieces.every(piece => {
                for (let el = piece; el; el = el.parentElement) {
                    const style = getComputedStyle(el);
                    if (style.opacity === '0' || style.visibility === 'hidden' ||
                        (style.display === 'none' && !el.classList.contains('ds-think-title-only'))) return true;
                    if (el === msg) break;
                }
                return false;
            });
        }

        function host(msg) {
            const list = msg.closest('.ds-virtual-list');
            return list && list.scrollHeight > list.clientHeight ? list : document.scrollingElement;
        }

        function anchored(el, fn) {
            const before = el?.getBoundingClientRect().top;
            fn();
            if (!el?.isConnected) return;
            const dy = el.getBoundingClientRect().top - before;
            const scroll = host(el);
            if (scroll && Math.abs(dy) > 1) scroll.scrollTop += dy;
        }

        function release(state) {
            const { box, row, bodies } = state;
            box.classList.remove('ds-think-preview');
            row.classList.remove('ds-think-preview-head');
            bodies.forEach(el => el.classList.remove('ds-think-title-only'));
            active.delete(box);
        }

        // 只按滚动方向判断接管；流式追新写入的 scroll 事件到达时内容可能又增长了。
        function onScroll(event) {
            const el = event.target === document ? document.scrollingElement : event.target;
            for (const state of active.values()) {
                if (!el || state.scroll !== el) continue;
                if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) state.follow = true;
                else if (el.scrollTop < state.last - 1) state.follow = false;
                state.last = el.scrollTop;
            }
        }

        function follow(state) {
            const { scroll, box, pieces, user } = state;
            if (!scroll || !state.follow) return;
            if (user) {
                const bottom = scroll === document.scrollingElement ? window.innerHeight : scroll.getBoundingClientRect().bottom;
                const gap = pieces[pieces.length - 1].getBoundingClientRect().bottom - bottom;
                if (gap > 0) scroll.scrollTop += gap;
            } else {
                box.scrollTop = Math.max(0, box.scrollHeight - box.clientHeight);
            }
            state.last = scroll.scrollTop;
        }

        function refresh(msg, streaming) {
            try { refreshMessage(msg, streaming); }
            catch (error) { console.error('[DS Toolbox] 思考预览刷新失败', error); }
        }

        function refreshMessage(msg, streaming) {
            const stale = new Set();
            for (const state of active.values()) if (state.msg === msg) stale.add(state);
            const user = managedNodes.get(msg) === location.pathname || (managed.size > 0 && managed.has(signature(msg)));
            const title = !user && thinkDisplayMode === 'title';
            const seen = new Set();
            const units = [];
            for (const segment of msg.querySelectorAll(CONTENT)) {
                if (seen.has(segment) || segment.closest(EXCLUDE)) continue;
                const unit = unitFor(segment, msg);
                if (!unit) continue;
                const { box, row, pieces, bodies } = unit;
                units.push(unit);
                pieces.forEach(piece => seen.add(piece));
                const old = active.get(box);
                if (old && old.row === row && old.title === title && old.user === user &&
                    old.bodies.length === bodies.length && bodies.every((el, i) => old.bodies[i] === el)) {
                    stale.delete(old);
                }
            }
            // 新增工具调用时可能从单正文切换成平铺多段；先撤旧样式，避免覆盖新的标题模式。
            stale.forEach(release);
            for (const unit of units) {
                const { box, row, pieces, bodies, bar } = unit;
                if (hidden(unit) || (user && !/正在思考|思考中|Thinking/i.test(bar.textContent)) ||
                    (!user && !title && thinkPreviewMin > 0 && box.scrollHeight <= thinkPreviewMin)) {
                    if (active.has(box)) release(active.get(box));
                    continue;
                }
                const scroll = user ? host(msg) : title ? null : box;
                const state = active.get(box) || {};
                if (state.scroll !== scroll) {
                    state.last = scroll?.scrollTop;
                    state.follow = true;
                }
                Object.assign(state, unit, { user, title, scroll });
                active.set(box, state);
                if (title) {
                    bodies.forEach(el => el.classList.add('ds-think-title-only'));
                } else if (!user) {
                    box.classList.add('ds-think-preview');
                    if (box.contains(row)) row.classList.add('ds-think-preview-head');
                }
                if (streaming) follow(state);
            }
        }

        function click(event) {
            const target = event.target;
            const msg = target.closest?.('.ds-message');
            if (!msg || target.closest(CONTENT + ", " + EXCLUDE)) return;
            const states = [...active.values()].filter(item => item.msg === msg);
            const hit = states.find(item => item.row.contains(target));
            if (!hit) {
                const bar = header(msg);
                if (!bar || !(bar.contains(target) || (bar.parentElement !== msg && bar.parentElement.contains(target) && !bar.parentElement.querySelector(CONTENT)))) return;
            }
            // 仅在脚本真的截断了正文时，第一击改为完整展开；下次点击原样交给官网。
            const take = hit && !hit.user && !hidden(hit) &&
                (hit.title || hit.box.scrollHeight > hit.box.clientHeight + 1);
            if (take) {
                event.preventDefault();
                event.stopPropagation();
            }
            anchored(take ? hit.row : null, () => states.forEach(release));
            const key = signature(msg);
            if (key) managed.add(key);
            else managedNodes.set(msg, location.pathname);
            if (take) refresh(msg, false);
        }

        function onMutation(records, added) {
            if (!running) return;
            let prune = false;
            for (const record of records) {
                const el = record.type === 'characterData' ? record.target.parentElement : record.target;
                const msg = el?.closest?.('.ds-message');
                if (msg && !el.closest(EXCLUDE)) pending.add(msg);
                if (record.removedNodes?.length) prune = true;
            }
            for (const node of added) {
                if (node.matches('.ds-message')) pending.add(node);
                else if (node.childElementCount && !node.closest('.ds-message')) {
                    node.querySelectorAll('.ds-message').forEach(msg => pending.add(msg));
                }
            }
            if ((!prune && !pending.size) || timer !== null) return;
            timer = setTimeout(() => {
                timer = null;
                const batch = [...pending];
                pending.clear();
                for (const state of active.values()) if (!state.box.isConnected) release(state);
                for (const msg of batch) if (msg.isConnected) refresh(msg, true);
            }, 150);
        }

        function stop() {
            if (!running) return;
            running = false;
            clearTimeout(timer);
            timer = null;
            pending.clear();
            active.forEach(release);
            managed.clear();
            managedNodes = new WeakMap();
            document.removeEventListener('click', click, true);
            document.removeEventListener('scroll', onScroll, true);
            document.documentElement.style.removeProperty('--ds-think-preview-height');
        }

        function apply() {
            const anchor = [...active.values()].find(({ row }) => {
                const rect = row.getBoundingClientRect();
                return rect.bottom > 0 && rect.top < window.innerHeight;
            })?.row || document.elementFromPoint?.(window.innerWidth / 2, window.innerHeight / 2);
            anchored(anchor, () => {
                if (thinkDisplayMode === 'native') return stop();
                if (!running) {
                    running = true;
                    document.addEventListener('click', click, true);
                    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
                }
                document.documentElement.style.setProperty('--ds-think-preview-height', `${thinkPreviewHeight}px`);
                active.forEach(release);
                document.querySelectorAll('.ds-message').forEach(msg => refresh(msg, false));
            });
        }
        return { apply, onMutation, stop };
    })();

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

    function createFolderStore() {
        /* ==================== 存储（沿用主脚本独立键 v2；v0.9.2 起数据结构含 expanded 展开态） ==================== */
        // 不能把损坏的存储当作首次使用：后续任意一次保存都可能覆盖原分组。
        const emptyData = () => ({ folders: [], links: {}, expanded: {}, collapsed: false });
        const isRecord = value => value && typeof value === 'object' && !Array.isArray(value);
        let saveFrozen = false, warned = false;
        function loadData() {
            try {
                const raw = GM_getValue(STORAGE_FOLDER_DATA, 'null');
                const d = raw == null || raw === '' || raw === 'null' ? emptyData() : JSON.parse(raw);
                if (!Array.isArray(d?.folders) || !d.folders.every(f => typeof f?.id === 'string' && typeof f.name === 'string')
                    || !isRecord(d.links) || !Object.values(d.links).every(id => typeof id === 'string')) {
                    throw new Error('文件夹数据格式错误');
                }
                if (!isRecord(d.expanded)) d.expanded = {};
                if (typeof d.collapsed !== 'boolean') d.collapsed = false;
                saveFrozen = warned = false;   // 跨标签同步重新读到有效数据时恢复保存
                return d;
            } catch {
                saveFrozen = true;
                console.error('[deepseektool] 文件夹数据读取失败，已暂停保存以防覆盖');
                return emptyData();
            }
        }
        let data = loadData();
        function saveData() {
            if (saveFrozen) {
                if (!warned) {
                    warned = true;
                    showToast('文件夹数据读取失败，已暂停保存。请检查存储后刷新，本次改动不会保留。', 5000);
                }
                return;
            }
            GM_setValue(STORAGE_FOLDER_DATA, JSON.stringify(data));
        }
        const genId = () => 'f_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        const isExpanded = (id) => data.expanded[id] !== false;   // 默认展开

        function create(name, sid) {
            const id = genId();
            data.folders.push({ id, name });
            if (sid) data.links[sid] = id;
            saveData();
        }

        function rename(folder, name) {
            folder.name = name;
            saveData();
        }

        function remove(id) {
            data.folders = data.folders.filter(folder => folder.id !== id);
            for (const sid of Object.keys(data.links)) {
                if (data.links[sid] === id) delete data.links[sid];
            }
            delete data.expanded[id];
            saveData();
        }

        function move(sid, id) {
            if (id === null) delete data.links[sid];
            else data.links[sid] = id;
            saveData();
        }

        function toggleExpanded(id) {
            data.expanded[id] = !isExpanded(id);
            saveData();
        }

        return {
            get folders() { return data.folders; },
            get links() { return data.links; },
            get collapsed() { return data.collapsed; },
            reload() { data = loadData(); },
            toggleCollapsed() { data.collapsed = !data.collapsed; saveData(); },
            expandPanel() { data.collapsed = false; },
            isExpanded, toggleExpanded, create, rename, remove, move,
        };
    }

    function createFolderTheme() {
        const PALETTE = ['#7aa2ff', '#ff9e7a', '#7affb0', '#ffd27a', '#d27aff', '#7affe0', '#ff7ab0', '#a0ff7a'];
        const folderColor = (id) => {
            let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
            return PALETTE[h % PALETTE.length];
        };
        function shadeHex(hex, amt) {
            const n = parseInt(hex.slice(1), 16);
            let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
            if (amt < 0) { const f = 1 + amt; r *= f; g *= f; b *= f; }
            else { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
            return `rgb(${r | 0},${g | 0},${b | 0})`;
        }
        function parseRGB(s) {
            const m = s.match(/(\d+)\D+(\d+)\D+(\d+)/);
            return m ? { r: +m[1], g: +m[2], b: +m[3] } : null;
        }

        /* ---------- 主题（保留原脚本逻辑：随官网深/浅色） ---------- */
        function isDark() {
            const m = document.documentElement.getAttribute('data-mode');
            if (m !== null && m !== '') return m !== 'light';
            const bg = getComputedStyle(document.body).backgroundColor;
            const c = parseRGB(bg);
            if (c) return (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) < 140;
            return !window.matchMedia('(prefers-color-scheme: light)').matches;
        }
        function applyTheme() {
            const dark = isDark();
            const r = document.documentElement.style;
            const v = dark
                ? {
                    '--ds-text': '#e8eaed', '--ds-sub': '#9aa0a6',
                    '--ds-hover': 'rgba(255,255,255,.08)', '--ds-active-bg': 'rgba(122,162,255,.18)',
                    '--ds-accent': '#7aa2ff', '--ds-divider': 'rgba(255,255,255,.12)',
                    '--ds-border': 'rgba(255,255,255,.14)',
                }
                : {
                    '--ds-text': '#0f1115', '--ds-sub': '#81858c',
                    '--ds-hover': 'rgba(0,0,0,.05)', '--ds-active-bg': 'rgba(56,108,255,.12)',
                    '--ds-accent': '#3a6cff', '--ds-divider': 'rgba(0,0,0,.10)',
                    '--ds-border': 'rgba(0,0,0,.14)',
                };
            for (const k in v) r.setProperty(k, v[k]);
        }

        /* ---------- 动态样式（v0.9.2 树形样式；on 注入 / off 移除） ---------- */
        const FOLDER_CSS_ID = 'ds-folder-css';
        const FOLDER_CSS = `
        #dsFolderPanel{
            font-size:14px; color:var(--ds-text); font-family:inherit;
            margin:2px 0 4px; padding:2px 8px 8px 0;  /* 对齐原生「分组头→首行」节奏（原生间距 0）；仅兜底挂载（无置顶分组）时由 JS 临时补 22px 让开悬浮「多选」按钮带 */
            background:transparent; border:none; box-shadow:none; border-radius:0;
            user-select:none;
        }
        /* 原生「选择对话」（多选）模式：文件夹树不参与批量选择 → 整区隐藏，让位给原生批量选择 */
        #dsFolderPanel.dsSelectModeHidden{display:none;}

        /* 原生「置顶」分组标题可折叠：点击切换。
           箭头与「文件夹」标题完全一致（同款 chevron、同色 --ds-sub、收起旋转 -90°），用 mask 绘制而非
           往 React 管理的标题里塞节点；hover 也复用文件夹标题的 --ds-hover 底色。
           语义：展开 = 朝下 v，折叠 = 朝右 >（基础图形为朝下 chevron，折叠态 rotate(-90°) 即得朝右）。 */
        .ds-pin-head{cursor:pointer; border-radius:6px; transition:background .15s ease;}
        .ds-pin-head:hover{background:var(--ds-hover);}
        .ds-pin-head::after{content:""; display:inline-block; width:15px; height:15px; margin-left:6px;
            vertical-align:middle; background-color:var(--ds-sub); transition:transform .15s ease;
            -webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3.5 6 8 10.5 12.5 6' fill='none' stroke='black' stroke-width='1.6' stroke-linejoin='round'/%3E%3C/svg%3E") center / 15px 15px no-repeat;
            mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3.5 6 8 10.5 12.5 6' fill='none' stroke='black' stroke-width='1.6' stroke-linejoin='round'/%3E%3C/svg%3E") center / 15px 15px no-repeat;}
        .ds-pin-head.dsPinCollapsed::after{transform:rotate(-90deg);}
        #dsFolderPanel .dsfh{display:flex; align-items:center; justify-content:space-between; margin:2px 0 6px; padding-left:10px;}
        #dsFolderPanel .dsfh .dsHeadTitle{display:flex; align-items:center; gap:6px; cursor:pointer; padding:3px 8px 3px 5px; margin-left:-5px; border-radius:6px; user-select:none;}
        #dsFolderPanel .dsfh .dsHeadTitle:hover{background:var(--ds-hover);}
        #dsFolderPanel .dsHeadCaret{width:15px;height:15px;flex:0 0 auto;color:var(--ds-sub);transition:transform .15s ease;}
        #dsFolderPanel.collapsed .dsHeadCaret{transform:rotate(-90deg);}   /* 展开=朝下 v，折叠=朝右 > */
        #dsFolderPanel .dsfh b{font-weight:500; font-size:12px; color:var(--ds-sub); letter-spacing:.4px;}
        #dsFolderPanel .dsNew{background:transparent; color:var(--ds-sub);
            border:1px solid var(--ds-divider); border-radius:100px;
            padding:3px 10px; cursor:pointer; font-size:12px; font-weight:500;}
        #dsFolderPanel .dsNew:hover{background:var(--ds-hover); color:var(--ds-text);}
        /* 去掉区内自设 300px 独立滚动：让整个文件夹区随原生会话历史一起滚，内部不再单独出滚动条 */
        #dsFolderPanel .dsList{display:flex; flex-direction:column; gap:2px;}
        #dsFolderPanel.collapsed .dsList{display:none;}   /* 面板整体折叠（点标题收起） */
        #dsFolderPanel.collapsed .dsNew{display:none;}    /* 折叠态也不展示「＋ 新建」，只留标题行可展开 */
        #dsFolderPanel.collapsed .dsfh{margin-bottom:0;}  /* 收起后挤掉与列表的间隙，仅留标题行 */
        #dsFolderPanel.collapsed .dsHeadTitle{margin-right:0;}  /* 标题占满整行便于再点开 */
        #dsFolderPanel .dsItem{display:flex; align-items:center; gap:8px; padding:7px 10px; border-radius:8px;
            min-height:35px; box-sizing:border-box;
            cursor:pointer; color:var(--ds-text);}
        #dsFolderPanel .dsItem:hover{background:var(--ds-hover);}
        #dsFolderPanel .dsItem.active{background:var(--ds-active-bg); color:var(--ds-accent);}
        #dsFolderPanel .dsItem .dsName{flex:0 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-weight:500;}
        #dsFolderPanel .dsItem .dsCount{opacity:.5; font-size:12px; font-weight:600; margin-left:6px; flex:0 0 auto;}
        #dsFolderPanel .dsItem .dsOps{display:flex; gap:6px; flex:0 0 auto; visibility:hidden; margin-left:auto;}
        #dsFolderPanel .dsItem:hover .dsOps{visibility:visible;}
        #dsFolderPanel .dsOps button{background:none; border:none; color:var(--ds-sub); cursor:pointer; font-size:12px; padding:2px 4px; border-radius:5px;}
        #dsFolderPanel .dsOps button:hover{background:var(--ds-hover); color:var(--ds-text);}
        #dsFolderPanel .dsEmpty{opacity:.5; font-size:12.5px; padding:6px 10px;}

        /* v0.9.0+ 树形文件夹：箭头 / 会话内嵌行 */
        #dsFolderPanel .dsCaret{width:20px; height:20px; flex:0 0 auto; background:none; border:none;
            padding:0; margin:0; cursor:pointer; color:var(--ds-sub); border-radius:5px; display:flex; align-items:center; justify-content:center;}
        #dsFolderPanel .dsCaret:hover{background:var(--ds-hover); color:var(--ds-text);}
        #dsFolderPanel .dsFoldBody{display:flex; flex-direction:column;}
        #dsFolderPanel .dsConvRow{display:flex; align-items:center; gap:8px; padding:7px 10px 7px 30px; border-radius:8px;
            min-height:32px; box-sizing:border-box; cursor:pointer; color:var(--ds-text); font-size:13px; position:relative;}
        #dsFolderPanel .dsConvRow:hover{background:var(--ds-hover);}
        #dsFolderPanel .dsConvRow.on{color:var(--ds-accent);}
        #dsFolderPanel .dsConvBar{display:none; position:absolute; left:18px; top:50%; transform:translateY(-50%);
            width:3px; height:15px; border-radius:2px; background:var(--ds-accent); pointer-events:none;}
        #dsFolderPanel .dsConvRow.on .dsConvBar{display:block;}
        #dsFolderPanel .dsConvTitle{flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
        #dsFolderPanel .dsOut{background:none; border:1px solid var(--ds-divider); color:var(--ds-sub);
            border-radius:7px; padding:2px 9px; cursor:pointer; font-size:12px; flex:0 0 auto;}
        #dsFolderPanel .dsOut:hover{color:#ff8585; border-color:#ff8585;}

        /* 自绘标题 tooltip：配色/圆角/字号/内边距对齐官网 .ds-tooltip（实测 rgb(44,44,46) / #fff / 12px / 4px 8px / radius 10px） */
        .dsFolderTip{position:fixed; z-index:3000; background:#2c2c2e; color:#fff;
            font-size:12px; line-height:1.5; padding:4px 8px; border-radius:10px;
            max-width:560px; pointer-events:none; word-break:break-all;}

        .dsTag{display:inline-block; margin-left:6px; font-size:11px; font-weight:600;
            padding:1px 6px; border-radius:5px; vertical-align:middle; line-height:1.4;}

        /* 文件夹选择浮层 */
        #dsFolderPop .dsmpItem{padding:8px 12px; border-radius:8px; cursor:pointer; color:var(--ds-text);
            display:flex; align-items:center; gap:8px; font-size:13.5px;}
        #dsFolderPop .dsmpItem:hover{background:var(--ds-hover);}
        #dsFolderPop .dsmpSep{height:1px; background:var(--ds-border); margin:4px 0;}

        /* 鼠标从官方菜单项滑到「移动到文件夹」后，官方项高亮态残留 */
        .ds-dropdown-menu:has([data-ds-move]:hover) .ds-dropdown-menu-option:not([data-ds-move]){
            background:transparent !important; box-shadow:none !important; outline:none !important;
        }`;
        function injectCss() {
            if (document.getElementById(FOLDER_CSS_ID)) return;
            const st = document.createElement('style');
            st.id = FOLDER_CSS_ID;
            st.textContent = FOLDER_CSS;
            document.head.appendChild(st);
        }
        function removeCss() { const st = document.getElementById(FOLDER_CSS_ID); if (st) st.remove(); }

        function destroy() {
            removeCss();
            // 移除注入的 --ds-* CSS 变量（复原官网原生配色源）
            const rs = document.documentElement.style;
            ['--ds-text','--ds-sub','--ds-hover','--ds-active-bg','--ds-accent','--ds-divider','--ds-border']
                .forEach((k) => rs.removeProperty(k));
        }
        return { folderColor, shadeHex, isDark, applyTheme, injectCss, destroy };
    }

    function createFolderSidebar(store, { folderColor, shadeHex, isDark }) {
        const sessionIdOf = (a) => {
            const m = (a.getAttribute('href') || '').match(/\/s\/([^/?#]+)/);
            return m ? m[1] : null;
        };
        const linkSelector = 'a[href^="/a/chat/s/"]';
        const nativeLinks = () => document.querySelectorAll(linkSelector);
        const nativeNodeFor = sid => Array.from(nativeLinks()).find(a => sessionIdOf(a) === sid);
        const currentSid = () => (location.pathname.match(/\/s\/([^/]+)/) || [])[1] || null;

        /* ---------- 面板定位（挂点沿用 v0.8.1/v0.9.x 稳定方案） ---------- */
        function findNewChatBtn() {
            const texts = ['开启新对话', '新对话', '开始新对话'];
            const span = [...document.querySelectorAll('span')].find((x) => texts.includes(x.textContent.trim()));
            if (span) return span.closest('[class*="ds-button"]') || span.parentElement;
            return [...document.querySelectorAll('button,div,a')].find((x) => texts.includes((x.textContent || '').trim())) || null;
        }
        function findScrollContainer() {
            // 优先：从任意会话链接向上找 overflow:auto/scroll 祖先（列表滚动容器）
            const link = document.querySelector(linkSelector);
            if (link) {
                let el = link.parentElement;
                while (el) {
                    const cs = getComputedStyle(el);
                    if (cs.overflowY === 'auto' || cs.overflowY === 'scroll') return el;
                    el = el.parentElement;
                }
            }
            // 兜底：链接尚未渲染（SPA 加载/导航竞态）时，从「新对话」按钮向上找侧栏根，
            // 再于其后代中定位唯一的滚动容器——避免误插到滚动容器外被钉死在顶部。
            const btn = findNewChatBtn();
            let root = btn;
            while (root && root !== document.body) {
                const s = [...root.querySelectorAll('*')].find((d) => {
                    const cs = getComputedStyle(d);
                    return cs.overflowY === 'auto' || cs.overflowY === 'scroll';
                });
                if (s) return s;
                root = root.parentElement;
            }
            return null;
        }
        /* ---- 「置顶」分组容器定位 ----
           原生结构：[置顶 sticky 头 → 置顶会话容器 → 分隔线]，父级即「置顶」分组容器。
           两个用途：① 面板锚点（插在分组容器之后，避免夹在「置顶」标题与其会话之间）；
           ② 归档隐藏时跳过置顶分组内的行（置顶是显式行为，不能因归档进文件夹而从置顶区消失）。 */
        let pinnedGroupEl = null;
        function findPinnedGroup() {
            if (pinnedGroupEl && pinnedGroupEl.isConnected) return pinnedGroupEl;
            const sc = findScrollContainer();
            if (!sc) return null;
            const head = [...sc.querySelectorAll('div')].find((d) => {
                if ((d.textContent || '').trim() !== '置顶') return false;
                const cs = getComputedStyle(d);
                return cs.position === 'sticky' && d.clientHeight > 0 && d.clientHeight < 60
                    && (d.innerText || '').trim() === '置顶';
            });
            pinnedGroupEl = (head && head.parentElement) ? head.parentElement : null;
            return pinnedGroupEl;
        }

        /* ---- 归档可见性：已收进文件夹的会话从原生历史列表隐藏（避免点它时官方滚回原位） ----
           例外：「置顶」分组内的行不隐藏——置顶是用户的显式行为，若因归档进文件夹就整组消失，
           等于置顶功能被脚本静默废掉（实测：脚本开启时置顶会话容器高度归 0）。 */
        function syncArchiveVisibility(all) {
            const validFolders = new Set(store.folders.map(f => f.id));
            const pg = findPinnedGroup();
            all.forEach((a) => {
                const sid = sessionIdOf(a);
                const isPinned = !!(pg && pg.contains(a));
                if (!isPinned && sid && Object.hasOwn(store.links, sid) && validFolders.has(store.links[sid])) {
                    if (a.style.display !== 'none') { a.style.display = 'none'; a.dataset.dsArchived = '1'; }
                } else if (a.dataset.dsArchived === '1') {
                    a.style.display = ''; delete a.dataset.dsArchived;
                }
            });
        }

        /* ---- 原生「选择对话」（多选）模式互斥 ----
           两者选择态互不相通（原生选择圈只给原生行、文件夹树无任何选择控件），
           多选态下继续展示文件夹树没有意义 → 整区隐藏（display:none），退出后自动恢复。 */
        function syncSelectModeLock() {
            const panel = document.getElementById('dsFolderPanel');
            if (!panel) return;
            const listRoot = (pinnedGroupEl && pinnedGroupEl.isConnected && pinnedGroupEl.parentElement)
                ? pinnedGroupEl.parentElement : findScrollContainer();
            const inSelectMode = !!(listRoot && listRoot.querySelector('.ds-checkbox'));
            panel.classList.toggle('dsSelectModeHidden', inSelectMode);
        }

        /* ---------- 标签 / 标题 ---------- */
        function titleOf(a) {
            const label = a.querySelector('div.c08e6e93') || a;
            const text = Array.from(label.childNodes, n => n.matches?.('.dsTag') ? '' : n.textContent).join('');
            return text.trim() || '未命名对话';
        }
        function refreshTags(links) {
            const dark = isDark();
            const names = new Map(store.folders.map(f => [f.id, f.name]));
            links.forEach((a) => {
                const sid = sessionIdOf(a);
                const fid = store.links[sid] || null;
                const titleEl = a.querySelector('div.c08e6e93');
                if (!titleEl) return;
                const existing = titleEl.querySelector('.dsTag');
                if (names.has(fid)) {
                    const name = names.get(fid) || '';
                    if (existing && existing.textContent === name && existing.dataset.fid === fid
                        && existing.dataset.dark === String(dark)) return;
                    const c = folderColor(fid);
                    const tag = existing || document.createElement('span');
                    tag.className = 'dsTag';
                    tag.textContent = name;
                    tag.dataset.fid = fid;
                    tag.dataset.dark = String(dark);
                    tag.style.background = c + '30';
                    tag.style.color = dark ? c : shadeHex(c, -0.48);
                    if (!existing) titleEl.appendChild(tag);
                } else if (existing) { existing.remove(); }
            });
        }

        function destroy() {
            // 复位归档隐藏：把 syncArchiveVisibility 藏起来的官方会话行全部还原（不越权动原生结构）
            document.querySelectorAll('a[data-ds-archived]').forEach(a => { a.style.display = ''; delete a.dataset.dsArchived; });
            pinnedGroupEl = null;
            document.querySelectorAll('.dsTag').forEach((el) => el.remove());
        }

        return {
            sessionIdOf, linkSelector, nativeLinks, nativeNodeFor, currentSid, titleOf,
            findScrollContainer, findPinnedGroup, syncArchiveVisibility, syncSelectModeLock,
            refreshTags, destroy,
        };
    }

    function createFolderPin({ findPinnedGroup }) {
        let pinGroupCollapsed = !!GM_getValue(STORAGE_PIN_COLLAPSED, false);   // 原生「置顶」分组折叠态

        /* ---- 原生「置顶」分组折叠 ----
           取「置顶」分组容器内的 sticky 头作为可点击标题；折叠 = 隐藏容器内除标题外的所有兄弟。
           用 document 级事件委托 + 我们自己的稳定类 .ds-pin-head，不依赖官网 hash 类名、不怕 React 重渲染；
           折叠态每轮 schedule 重放（React 重建会重置 inline display / class）。 */
        function findPinHeader() {
            const pg = findPinnedGroup();
            if (!pg) return null;
            return [...pg.children].find((c) => {
                const cs = getComputedStyle(c);
                return cs.position === 'sticky' && (c.innerText || '').trim().startsWith('置顶');
            }) || null;
        }
        function applyPinCollapse() {
            const pg = findPinnedGroup();
            const head = findPinHeader();
            if (!pg || !head) return;
            head.classList.add('ds-pin-head');                                  // 稳定类：样式与事件委托的挂钩
            head.classList.toggle('dsPinCollapsed', pinGroupCollapsed);
            [...pg.children].forEach((c) => {
                if (c === head) return;
                if (pinGroupCollapsed) {
                    if (c.style.display !== 'none') { c.style.display = 'none'; c.dataset.dsPinHidden = '1'; }
                } else if (c.dataset.dsPinHidden === '1') {
                    c.style.display = ''; delete c.dataset.dsPinHidden;         // 只还原自己藏过的，不动其它逻辑的 display
                }
            });
        }
        let pinClickHandler = null;
        function bindPinClick() {
            if (pinClickHandler) return;
            pinClickHandler = (e) => {
                const head = e.target && e.target.closest ? e.target.closest('.ds-pin-head') : null;
                if (!head) return;
                const pg = findPinnedGroup();
                if (!pg || head.parentElement !== pg) return;        // 只认当前置顶组的标题
                if (document.querySelector('.ds-checkbox')) return;  // 原生多选态下不响应折叠
                pinGroupCollapsed = !pinGroupCollapsed;
                GM_setValue(STORAGE_PIN_COLLAPSED, pinGroupCollapsed);
                applyPinCollapse();
            };
            document.addEventListener('click', pinClickHandler, true);
        }
        function unbindPinClick() {
            if (pinClickHandler) { document.removeEventListener('click', pinClickHandler, true); pinClickHandler = null; }
        }
        function resetPinCollapseUi() {
            unbindPinClick();
            const pg = findPinnedGroup();
            if (pg) [...pg.children].forEach((c) => { if (c.dataset.dsPinHidden === '1') { c.style.display = ''; delete c.dataset.dsPinHidden; } });
            document.querySelectorAll('.ds-pin-head').forEach((h) => h.classList.remove('ds-pin-head', 'dsPinCollapsed'));
        }

        /* 置顶折叠能力开关（由设置面板驱动）：开启则绑定点击并应用折叠态；关闭则解绑并还原被折叠节点。 */
        function setPinCollapsible(enabled) {
            if (!folderManagerEnabled) return;   // 文件夹模块未启用时无需处理
            if (enabled) { bindPinClick(); applyPinCollapse(); }
            else { resetPinCollapseUi(); }
        }

        return {
            bindPinClick, applyPinCollapse, setPinCollapsible, resetPinCollapseUi,
            reload() { pinGroupCollapsed = !!GM_getValue(STORAGE_PIN_COLLAPSED, false); },
        };
    }

    function createFolderTree(store, sidebar, { applyTheme }) {
        const { nativeLinks, nativeNodeFor, sessionIdOf, currentSid, titleOf, findScrollContainer,
            findPinnedGroup, syncArchiveVisibility, refreshTags } = sidebar;
        const { isExpanded, toggleExpanded } = store;

        function ensurePanel() {
            applyTheme();
            let panel = document.getElementById('dsFolderPanel');
            if (panel) {
                // 已存在：沿祖先链判断是否已在滚动容器内。面板经「置顶」sticky 行挂入其所在内容包装层
                // （如 _3098d02，overflow:visible），真正的列表 scroller（_6d215eb ds-scroll-area）在其
                // 上方若干层——只查直接父级会误判为"未挂载"，导致每轮 schedule 重挂 + renderFolders 重建
                // .dsList（真实 mutation）→ observer → schedule 的无限刷新循环。
                let inScroller = false;
                let anc = panel.parentElement;
                while (anc && anc !== document.body) {
                    const ov = getComputedStyle(anc).overflowY;
                    if (ov === 'auto' || ov === 'scroll') { inScroller = true; break; }
                    anc = anc.parentElement;
                }
                if (inScroller) {
                    // 位置校验（v4.9.1 修正自愈判据）：仅当面板**挂在正确锚点**时才认作稳态 → 零扫描早退。
                    // 此前判据为「不在「置顶」分组内即稳态」，语义过宽：若面板曾被兜底挂到滚动容器最顶部
                    // （页面早期 sticky「置顶」头尚未渲染时 `findPinnedGroup()` 返回 null 所走的兜底路径），
                    // 该条件恒成立 → 守卫误判稳态、永不复位，导致面板长期卡在错误位置并残留 22px 死空白。
                    // 现改为直接核对锚点：有「置顶」分组时面板须紧跟其后；无分组时须为滚动容器首子节点。
                    const pg = findPinnedGroup();
                    const sc0 = findScrollContainer();
                    const anchored = pg ? (panel.previousElementSibling === pg) : (sc0 && sc0.firstChild === panel);
                    if (anchored) return;   // 位置正确 → 稳态早退（避免每轮 schedule 重挂引发无限刷新循环）
                    // 位置不正确（夹在置顶分组内 / 兜底挂在最顶而分组已出现 / 误插容器外）→ 继续走下方重挂迁移
                }
                // 面板在文档中但不在滚动容器内（误插残留/容器被替换）→ 继续走下方重挂
            }
            const sc = findScrollContainer();
            if (!sc) return;   // 侧栏/滚动容器尚未就绪：暂不挂载，等下次 schedule 重试（避免误插容器外被钉死）
            if (!panel) {
                panel = document.createElement('div');
                panel.id = 'dsFolderPanel';
                panel.innerHTML = `
                <div class="dsfh">
                    <span class="dsHeadTitle" title="${store.collapsed ? '展开全部' : '折叠全部'}" role="button" tabindex="0">
                        <b>文件夹</b><svg class="dsHeadCaret" viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3.5 6 8 10.5 12.5 6"/></svg>
                    </span>
                    <button class="dsNew" title="新建文件夹">＋ 新建</button>
                </div>
                <div class="dsList"></div>`;
                const headTitle = panel.querySelector('.dsHeadTitle');
                const foldAll = () => { store.toggleCollapsed(); setCollapsedUI(); };
                headTitle.addEventListener('click', foldAll);
                headTitle.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); foldAll(); }
                });
                panel.querySelector('.dsNew').addEventListener('click', () => {
                    store.expandPanel();          // 新建时自动展开，方便立即看到新夹
                    setCollapsedUI();                 // 先更新面板，创建成功时一并保存
                    onCreateFolder();
                });
            }
            // 挂入/重挂入滚动容器（若面板此前被误插到别处则自动迁移，修复升级前的残留）
            // 锚点 = 「置顶」分组容器之后：原生是 [置顶 sticky 头 → 置顶会话 → 分隔线]，
            // 若插在 sticky 头之后会夹在「置顶」标题与置顶会话之间，把分组切断。
            const pg = findPinnedGroup();
            if (pg) {
                if (panel.previousElementSibling !== pg) pg.insertAdjacentElement('afterend', panel);
                if (panel.style.paddingTop !== '') panel.style.paddingTop = '';   // 正常位置：对齐原生「分组头→首行」零间距节奏，无需为悬浮按钮预留
            } else {
                if (sc.firstChild !== panel) sc.insertBefore(panel, sc.firstChild);   // 兜底：无置顶分组时插到列表最顶
                if (panel.style.paddingTop !== '22px') panel.style.paddingTop = '22px';         // 顶部让开原生悬浮「多选」按钮带
            }
            setCollapsedUI();   // 挂载后再应用折叠态（原在创建块调用时面板未入 DOM，getElementById 找不到 → no-op，导致刷新后 store.collapsed 不生效）
            return true; // 本轮重新挂载，交给调度器用同一份会话快照渲染
        }

        /* ---- 面板整体折叠态 UI（数据在 store.collapsed；纯 class 由 CSS 控制显示） ---- */
        function setCollapsedUI() {
            const panel = document.getElementById('dsFolderPanel');
            if (!panel) return;
            panel.classList.toggle('collapsed', !!store.collapsed);
            const t = panel.querySelector('.dsHeadTitle');
            if (t) t.title = store.collapsed ? '展开全部' : '折叠全部';
        }

        /* ---------- 树形渲染 ---------- */
        /* 文件夹行图标：折叠 = 空心文件夹；展开 = 打开文件夹（实心） */
        const ICON_FOLDER_CLOSED = "<svg width=\"15\" height=\"15\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linejoin=\"round\"><path d=\"M3.2 6.2A1.7 1.7 0 0 1 4.9 4.5h4.6l2 2.2h7.6a1.7 1.7 0 0 1 1.7 1.7v9.6a1.7 1.7 0 0 1-1.7 1.7H4.9a1.7 1.7 0 0 1-1.7-1.7V6.2Z\"/></svg>";
        const ICON_FOLDER_OPEN = "<svg width=\"15\" height=\"15\" viewBox=\"0 0 48 48\" fill=\"none\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M18.561296999999968 6.675137999999947 C20.10129699999993 6.675137999999947 21.214296999999988 6.655137999999965 22.263296999999966 6.95513799999992 C23.14329699999996 7.195137999999929 23.972296999999912 7.595137999999906 24.708296999999902 8.145137999999974 C25.586296999999945 8.78513799999996 26.2612969999999 9.675137999999947 27.21229699999992 10.885137999999984 L28.316296999999963 12.28513799999996 C28.489296999999965 12.505137999999988 28.578296999999907 12.625137999999993 28.64729699999998 12.695137999999929 C28.653296999999952 12.70513799999992 28.659296999999924 12.71513799999991 28.663296999999943 12.71513799999991 C28.67029699999989 12.71513799999991 28.67829699999993 12.71513799999991 28.68829699999992 12.71513799999991 C28.792296999999962 12.725137999999902 28.93529699999999 12.725137999999902 29.21629699999994 12.725137999999902 H31.78629699999999 C33.304296999999906 12.725137999999902 34.39429699999994 12.71513799999991 35.33429699999999 12.945137999999929 C37.98429699999997 13.605137999999897 40.054296999999906 15.675137999999947 40.71429699999999 18.325137999999924 C40.90429699999993 19.105137999999897 40.9342969999999 19.9751379999999 40.9342969999999 21.105137999999897 C41.88429699999995 22.145137999999974 42.544296999999915 23.44513799999993 42.784296999999924 24.865138 C42.96429699999999 25.885137999999984 42.824297 26.915137999999956 42.574297 28.005137999999874 C42.3142969999999 29.09513800000002 41.89429699999994 30.415137999999956 41.38429699999995 32.055138000000056 C40.604296999999974 34.515137999999865 40.114296999999965 36.155137999999965 39.17429699999991 37.44513799999993 C38.02429699999993 39.03513799999985 36.39429699999994 40.2251379999999 34.534296999999924 40.84513800000002 C33.614296999999965 41.155137999999965 32.62529699999993 41.265137999999865 31.412296999999967 41.305138000000056 C31.322296999999935 41.31513800000005 31.229296999999974 41.32513800000004 31.134296999999947 41.32513800000004 H29.179296999999906 C29.033296999999948 41.32513800000004 28.885296999999923 41.32513800000004 28.73429699999997 41.32513800000004 H19.135296999999923 C18.568296999999916 41.32513800000004 18.03229699999997 41.32513800000004 17.52529699999991 41.32513800000004 C16.134296999999947 41.31513800000005 14.95629699999995 41.29513799999984 13.955296999999973 41.21513799999991 C12.57729699999993 41.10513800000001 11.375296999999932 40.865138 10.266296999999895 40.305138000000056 C8.497297000000003 39.395137999999974 7.060296999999991 37.96513799999991 6.158296999999948 36.19513799999993 C5.593296999999893 35.08513800000003 5.356296999999927 33.88513799999998 5.243296999999984 32.505137999999874 C5.1332969999999705 31.145137999999974 5.134296999999947 29.46513799999991 5.134296999999947 27.365138 V17.675137999999947 C5.134296999999947 16.095137999999906 5.132296999999994 14.805137999999943 5.218296999999893 13.755137999999988 C5.305296999999996 12.685137999999938 5.492296999999894 11.70513799999992 5.9562969999999495 10.795137999999952 C6.680296999999996 9.375137999999993 7.835296999999969 8.225137999999902 9.256296999999904 7.495137999999997 C10.167296999999962 7.035137999999961 11.141296999999895 6.845137999999906 12.211296999999945 6.755137999999988 C13.260296999999923 6.675137999999947 14.554296999999906 6.675137999999947 16.134296999999947 6.675137999999947 H18.561296999999968 z M20.65729699999997 22.325138000000038 C17.73829699999999 22.325138000000038 16.777296999999976 22.35513800000001 16.002297 22.665137999999956 C15.240296999999941 22.96513799999991 14.56729699999994 23.45513799999992 14.04929699999991 24.09513800000002 C13.523296999999957 24.745137999999884 13.204296999999997 25.645137999999974 12.324297000000001 28.435137999999938 C11.695296999999982 30.425137999999947 11.260296999999923 31.805138000000056 11.023296999999957 32.88513799999998 C10.787296999999967 33.95513799999992 10.800297 34.505137999999874 10.89729699999998 34.88513799999998 C11.141296999999895 35.81513800000005 11.73429699999997 36.63513799999998 12.556296999999972 37.145137999999974 C12.884296999999947 37.35513800000001 13.406296999999995 37.525137999999856 14.496296999999913 37.62513799999999 C15.339296999999988 37.70513799999992 16.385296999999923 37.71513799999991 17.76829699999996 37.7251379999999 C18.181296999999972 37.7251379999999 18.622297000000003 37.7251379999999 19.094296999999983 37.7251379999999 H28.96029699999997 C31.627297 37.7251379999999 32.59429699999998 37.69513799999993 33.39429699999994 37.42513799999995 C34.544296999999915 37.04513799999984 35.544296999999915 36.31513800000005 36.26429699999994 35.33513800000003 C36.77429699999993 34.62513799999999 37.09429699999998 33.68513799999994 37.94429699999989 30.9751379999999 C38.48429699999997 29.275137999999856 38.854296999999974 28.10513800000001 39.0642969999999 27.185137999999938 C39.284296999999924 26.275137999999856 39.294296999999915 25.795137999999838 39.23429699999997 25.4751379999999 C39.08429699999999 24.615138 38.64429699999994 23.83513800000003 37.99429699999996 23.265137999999865 C37.98429699999997 23.255137999999874 37.97429699999998 23.245137999999884 37.954297 23.235137999999893 C37.74429699999996 23.045137999999838 37.49429699999996 22.885137999999984 37.23429699999997 22.745137999999884 C36.954297 22.60513800000001 36.49429699999996 22.46513799999991 35.554296999999906 22.395137999999974 C34.614296999999965 22.325138000000038 33.38429699999995 22.325138000000038 31.610296999999946 22.325138000000038 H20.65729699999997 z M16.134296999999947 10.27513799999997 C14.49429699999996 10.27513799999997 13.37329699999998 10.27513799999997 12.504296999999951 10.345137999999906 C11.657296999999971 10.415137999999956 11.210296999999969 10.545137999999952 10.891296999999895 10.70513799999992 C10.148296999999957 11.085137999999915 9.543296999999939 11.685137999999938 9.16429699999992 12.435137999999938 C9.002296999999999 12.755137999999988 8.875296999999932 13.195137999999929 8.806296999999972 14.045137999999952 C8.735296999999946 14.915137999999956 8.73429699999997 16.03513799999996 8.73429699999997 17.675137999999947 V27.84513800000002 C8.7852969999999 27.685137999999938 8.838296999999898 27.515137999999865 8.892296999999985 27.34513800000002 C9.67829699999993 24.865138 10.191296999999963 23.135137999999984 11.257296999999994 21.825138000000038 C12.16429699999992 20.70513799999992 13.340296999999964 19.845137999999906 14.675297 19.315137999999934 C16.24429699999996 18.69513799999993 18.048296999999934 18.7251379999999 20.65729699999997 18.7251379999999 H31.610296999999946 C33.33429699999999 18.7251379999999 34.72429699999998 18.7251379999999 35.83429699999999 18.805137999999943 C36.284296999999924 18.845137999999906 36.73429699999997 18.895137999999974 37.15429699999993 18.9751379999999 C36.75429699999995 17.7251379999999 35.74429699999996 16.76513799999998 34.454297 16.435137999999938 C34.054296999999906 16.335137999999915 33.52429699999993 16.325137999999924 31.78629699999999 16.325137999999924 H28.875296999999932 C28.51529699999992 16.325137999999924 28.103296999999998 16.305137999999943 27.70229699999993 16.19513799999993 C27.278296999999952 16.075137999999924 26.87929699999995 15.875137999999993 26.524296999999933 15.615138000000002 C26.07729699999993 15.295137999999952 25.746296999999913 14.845137999999906 25.485296999999946 14.515137999999979 L24.381296999999904 13.105137999999897 C23.305296999999996 11.735137999999893 22.965296999999964 11.325137999999924 22.576296999999954 11.045137999999952 C22.191296999999963 10.755137999999988 21.757296999999994 10.545137999999952 21.297296999999958 10.415137999999956 C20.833296999999902 10.295137999999952 20.30329699999993 10.27513799999997 18.561296999999968 10.27513799999997 H16.134296999999947 z\" fill=\"currentColor\"/></svg>";

        function renderFolders(links = nativeLinks()) {
            const list = document.querySelector('#dsFolderPanel .dsList');
            if (!list) return;
            syncArchiveVisibility(links);
            const bySession = new Map();
            for (const link of links) bySession.set(sessionIdOf(link), link);
            const byFolder = new Map();
            for (const [sid, fid] of Object.entries(store.links)) {
                if (!byFolder.has(fid)) byFolder.set(fid, []);
                byFolder.get(fid).push(sid);
            }
            list.innerHTML = '';

            const activeSid = currentSid();

            store.folders.forEach((f) => {
                const sids = byFolder.get(f.id) || [];

                // 文件夹树行
                const row = document.createElement('div');
                row.className = 'dsItem';
                row.innerHTML = `
                    <button class="dsCaret" title="${isExpanded(f.id) ? '收起' : '展开'}">${isExpanded(f.id) ? ICON_FOLDER_OPEN : ICON_FOLDER_CLOSED}</button>
                    <span class="dsName"></span>
                    <span class="dsCount">${sids.length}</span>
                    <span class="dsOps">
                        <button data-act="rename">改名</button>
                        <button data-act="del">删除</button>
                    </span>`;
                row.querySelector('.dsName').textContent = f.name;
                row.querySelector('.dsCaret').addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    toggleExpanded(f.id); renderFolders();
                });
                // 点文件夹行（排除箭头与操作钮）：切换展开/折叠
                row.addEventListener('click', (ev) => {
                    if (ev.target.dataset.act) return;
                    if (ev.target.classList.contains('dsCaret')) return;
                    toggleExpanded(f.id); renderFolders();
                });
                row.querySelector('[data-act="rename"]').addEventListener('click', (ev) => { ev.stopPropagation(); onRenameFolder(f); });
                row.querySelector('[data-act="del"]').addEventListener('click', (ev) => { ev.stopPropagation(); onDeleteFolder(f); });
                list.appendChild(row);

                // 展开时：内嵌该文件夹内会话行
                if (sids.length && isExpanded(f.id)) {
                    const wrap = document.createElement('div');
                    wrap.className = 'dsFoldBody';
                    wrap.dataset.folder = f.id;
                    for (const sid of sids) {
                        const native = bySession.get(sid);
                        if (!native) continue;
                        const on = activeSid === sid;
                        const cr = document.createElement('div');
                        cr.className = 'dsConvRow' + (on ? ' on' : '');
                        const bar = document.createElement('span');
                        bar.className = 'dsConvBar';
                        const cvT = document.createElement('span');
                        cvT.className = 'dsConvTitle';
                        cr.appendChild(bar);
                        cr.appendChild(cvT);
                        cvT.textContent = titleOf(native);
                        bindTitleTip(cvT, cvT.textContent);
                        cr.addEventListener('click', () => {
                            // 路由变化与树重绘之间有延迟，不能用渲染时的高亮状态决定是否跳转。
                            if (currentSid() === sid) return;
                            nativeNodeFor(sid)?.click();
                        });
                        const out = document.createElement('button');
                        out.className = 'dsOut';
                        out.textContent = '移出';
                        out.addEventListener('click', (ev) => {
                            ev.stopPropagation();
                            store.move(sid, null); resyncFolders();
                        });
                        cr.appendChild(out);
                        wrap.appendChild(cr);
                    }
                    list.appendChild(wrap);
                }
            });

            if (store.folders.length === 0) {
                const e = document.createElement('div');
                e.className = 'dsEmpty';
                e.textContent = '还没有文件夹，点「+ 新建」';
                list.appendChild(e);
            }
        }

        /* ---------- 自绘标题 tooltip（对齐官网 .ds-tooltip：bg #2c2c2e / #fff / 12px / 4px 8px / radius 10px；仅标题溢出时触发） ---------- */
        let _dsConvTip = null;
        function ensureConvTip() {
            if (_dsConvTip && _dsConvTip.isConnected) return _dsConvTip;
            _dsConvTip = document.createElement('div');
            _dsConvTip.className = 'dsFolderTip';
            document.body.appendChild(_dsConvTip);
            return _dsConvTip;
        }
        function hideConvTip() { if (_dsConvTip) _dsConvTip.style.display = 'none'; }
        function positionConvTip(anchor) {
            const t = ensureConvTip();
            const a = anchor.getBoundingClientRect();
            t.style.display = 'block';
            t.style.left = '0px'; t.style.top = '0px';
            const tw = t.offsetWidth, th = t.offsetHeight;
            let left = a.left + 8;
            if (left + tw > window.innerWidth - 8) left = Math.max(8, window.innerWidth - tw - 12);
            let top = a.bottom + 6;
            if (top + th > window.innerHeight - 8) top = a.top - th - 6;
            t.style.left = left + 'px';
            t.style.top = top + 'px';
        }
        function bindTitleTip(el, fullText) {
            el.addEventListener('mouseenter', () => {
                if (el.scrollWidth > el.clientWidth) {
                    ensureConvTip().textContent = fullText;
                    positionConvTip(el);
                }
            });
            el.addEventListener('mouseleave', hideConvTip);
        }

        /* ---- 树形与标签同步（共用）：数据改动后的重建入口 ---- */
        function resyncFolders() {
            const links = nativeLinks();
            refreshTags(links);
            renderFolders(links);
        }

        /* ---------- 文件夹操作 ---------- */
        function onCreateFolder() {
            const name = prompt('新建文件夹名称：', '新建文件夹');
            if (name === null) return;
            const t = name.trim(); if (!t) return;
            store.create(t); renderFolders();
        }
        function onRenameFolder(f) {
            const name = prompt('重命名文件夹：', f.name);
            if (name === null) return;
            const t = name.trim(); if (!t) return;
            store.rename(f, t); resyncFolders();
        }
        function onDeleteFolder(f) {
            if (!confirm(`删除文件夹「${f.name}」？其中的对话会回到「全部对话」。`)) return;
            store.remove(f.id);
            resyncFolders();
        }

        function destroy() {
            if (_dsConvTip) { _dsConvTip.remove(); _dsConvTip = null; }   // 清掉自绘 tooltip 残留节点
            const panel = document.getElementById('dsFolderPanel'); if (panel) panel.remove();
        }

        return { ensurePanel, renderFolders, resyncFolders, setCollapsedUI, hideConvTip, destroy };
    }

    function createFolderMenu(store, { sessionIdOf, linkSelector }, { isDark, folderColor }, { resyncFolders }) {
        let fCurrentMenuSid = null;   // 当前打开三点菜单所属的会话
        let lastMenuOpenAt = 0;       // 最近一次点击打开官方 ⋯ 菜单的时刻（capture click 记录）
        let lastRealMoveAt = 0;       // 最近一次真实指针位移时刻（捕获阶段记录）
        function recordPointer() { lastRealMoveAt = Date.now(); }
        const menuSelector = '.ds-dropdown-menu[role="menu"]';

        /* ---------- 官方三点菜单注入 ---------- */
        function escapeHtml(s) {
            return (s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        }
        // 记录当前打开菜单所属会话（关闭时不记录）。按下/点击三点按钮即视为打开官方菜单：
        // React portal 可复用浮层容器会在重现菜单时，若该项恰在指针正下方而指针没动，也会合成 mouseenter。
        // 这里分别记住「按下时刻」与「最近一次真实指针位移」，供 openOnHover 判定是否为“伪悬停”。
        function rememberMenuTime(e) {
            if (!folderManagerEnabled) return;
            if (e.target.closest('#dsFolderPop, [data-ds-move]')) return;   // 我们自己的浮层/项不算打开官方菜单
            lastMenuOpenAt = Date.now();
        }
        function rememberMenuSession(e) {
            if (!folderManagerEnabled) return;
            const btn = e.target.closest('[class*="ds-button"]');
            if (!btn) return;
            const link = btn.closest(linkSelector);
            if (!link) return;
            const sid = sessionIdOf(link);
            if (sid) fCurrentMenuSid = sid;
        }

        function injectMoveToFolder(menu) {
            if (menu.querySelector('[data-ds-move]')) return;
            const item = document.createElement('div');
            item.className = 'ds-dropdown-menu-option ds-dropdown-menu-option--none';
            item.setAttribute('role', 'menuitem');
            item.dataset.dsMove = '1';
            item.innerHTML = `
                <div class="ds-dropdown-menu-option__icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg>
                </div>
                <div class="ds-dropdown-menu-option__label">移动到文件夹</div>`;
            // 鼠标从官方菜单项滑到本项后，官方项的高亮态残留修复
            const clearNativeHighlight = () => {
                menu.querySelectorAll('.ds-dropdown-menu-option').forEach((o) => {
                    if (o === item) return;
                    o.removeAttribute('data-highlighted');
                    if (o.getAttribute('data-state') === 'active') o.setAttribute('data-state', '');
                    o.removeAttribute('aria-selected');
                    [...o.classList].forEach((c) => { if (/highlight|active/i.test(c)) o.classList.remove(c); });
                });
            };
            item.addEventListener('mouseenter', clearNativeHighlight);
            item.addEventListener('pointerenter', clearNativeHighlight);
            // 悬停即展开次级菜单（仿 Windows 右键二级菜单）
            const openOnHover = () => {
                if (document.getElementById('dsFolderPop')) return;
                // 防「伪悬停」误展开：点击三点按钮重现当前菜单时，若该项恰在指针正下方而指针没动，
                // 浏览器仍会合成一个 mouseenter。判定——菜单刚被打开(pointerdown 距今 <300ms)且
                // 自该打开后没有任何真实指针位移(lastRealMoveAt 停在更早) —— 视为伪事件，先不展开，
                // 等用户真正把光标移入该项才 `mouseenter`/`pointerenter`（届时已有新位移）自然打开。v4.7.0
                if (Date.now() - lastMenuOpenAt < 300 && lastRealMoveAt < lastMenuOpenAt) return;
                cancelClosePopup();
                if (fCurrentMenuSid) openFolderPopup(fCurrentMenuSid, item);
            };
            item.addEventListener('mouseenter', openOnHover);
            item.addEventListener('pointerenter', openOnHover);
            item.addEventListener('mouseleave', scheduleClosePopup);
            item.addEventListener('mouseenter', cancelClosePopup);
            item.addEventListener('click', (ev) => {
                ev.preventDefault(); ev.stopPropagation();
                if (document.getElementById('dsFolderPop')) return;
                if (fCurrentMenuSid) openFolderPopup(fCurrentMenuSid, item);
            });
            menu.appendChild(item);
        }

        // 悬停意图计时：离开浮层/锚点后稍候再关，避免穿梭 4px 间隙闪烁
        let dsPopupCloseTimer = null;
        function scheduleClosePopup() { clearTimeout(dsPopupCloseTimer); dsPopupCloseTimer = setTimeout(closeFolderPopup, 220); }
        function cancelClosePopup() { clearTimeout(dsPopupCloseTimer); dsPopupCloseTimer = null; }
        let popupBindTimer = null;
        function closeFolderPopup() {
            clearTimeout(popupBindTimer);
            document.removeEventListener('click', closeFolderPopup);
            clearTimeout(dsPopupCloseTimer); dsPopupCloseTimer = null;
            const p = document.getElementById('dsFolderPop'); if (p) p.remove();
        }
        function openFolderPopup(sid, anchor) {
            closeFolderPopup();
            const dark = isDark();
            const pop = document.createElement('div');
            pop.id = 'dsFolderPop';
            pop.style.cssText = `position:fixed;z-index:2000;background:${dark ? '#2a2e3a' : '#ffffff'};
                border:1px solid var(--ds-border);border-radius:10px;padding:5px;min-width:175px;
                box-shadow:0 10px 30px rgba(0,0,0,.4);font-size:13.5px;color:var(--ds-text);
                max-height:calc(100vh - 16px);overflow:auto;`;
            let html = '';
            for (const f of store.folders) {
                html += `<div class="dsmpItem" data-fid="${escapeHtml(f.id)}">
                    <span style="width:9px;height:9px;border-radius:50%;background:${folderColor(f.id)};display:inline-block;"></span>${escapeHtml(f.name)}</div>`;
            }
            html += `<div class="dsmpSep"></div>
                <div class="dsmpItem" data-fid="__new__">+ 新建文件夹…</div>
                <div class="dsmpItem" data-fid="__none__">移出文件夹（未分类）</div>`;
            pop.innerHTML = html;
            document.body.appendChild(pop);

            // 级联定位：锚点右侧展开，放不下翻左侧，垂直对齐夹紧在视口内
            const r = anchor.getBoundingClientRect();
            const pw = pop.offsetWidth, ph = pop.offsetHeight, gap = 4;
            let left = r.right + gap;
            if (left + pw > window.innerWidth - 8) { left = r.left - pw - gap; if (left < 8) left = 8; }
            let top = r.top - 2;
            top = Math.max(8, Math.min(top, window.innerHeight - ph - 8));
            pop.style.left = left + 'px';
            pop.style.top = top + 'px';

            pop.addEventListener('mouseenter', cancelClosePopup);
            pop.addEventListener('mouseleave', scheduleClosePopup);
            pop.addEventListener('click', (ev) => {
                const it = ev.target.closest('.dsmpItem');
                if (!it) return;
                const fid = it.dataset.fid;
                if (fid === '__new__') {
                    const name = prompt('新建文件夹名称：', '新建文件夹');
                    if (name === null) return;
                    const t = name.trim(); if (!t) return;
                    store.create(t, sid);
                } else {
                    store.move(sid, fid === '__none__' ? null : fid);
                }
                // 收敛「移动」：仅移除我们自己的浮层，绝不把祖级官方浮层容器 .ds-floating-container 设 display:none。
                // 原因：官方该容器跨会话复用（React portal 只在首开时创建、之后复用），若我们用内联 none 藏死它，
                // 之后再次点 ⋯ 菜单只会渲染进这个永久隐藏的容器 → 表现为“菜单点不开/无反应”。
                // 官方菜单的关闭由 DeepSeek 自身的点击/ESC 语义处理，这里不越权接管。
                closeFolderPopup();
                resyncFolders();
            });
            popupBindTimer = setTimeout(() => document.addEventListener('click', closeFolderPopup, { once: true }), 0);
        }
        function injectMenus() {
            if (!folderManagerEnabled) return;
            document.querySelectorAll(menuSelector).forEach((menu) => {
                const t = menu.textContent || '';
                if (!/重命名/.test(t) || !/删除/.test(t)) return; // 仅会话菜单
                injectMoveToFolder(menu);
            });
        }

        function bind() {
            document.addEventListener('pointermove', recordPointer, { capture: true, passive: true });
            document.addEventListener('pointerdown', rememberMenuTime, true);
            document.addEventListener('click', rememberMenuSession, true);
        }

        function destroy() {
            document.removeEventListener('pointermove', recordPointer, true);
            document.removeEventListener('pointerdown', rememberMenuTime, true);
            document.removeEventListener('click', rememberMenuSession, true);
            fCurrentMenuSid = null;
            closeFolderPopup();
            document.querySelectorAll('[data-ds-move]').forEach((el) => el.remove());
        }

        return { menuSelector, injectMenus, closeFolderPopup, bind, destroy };
    }

    function createFolderScheduler(sidebar, tree, menu, pin) {
        const { linkSelector, currentSid, nativeLinks, refreshTags, syncArchiveVisibility, syncSelectModeLock } = sidebar;
        const { ensurePanel, renderFolders } = tree;
        const { menuSelector, injectMenus } = menu;

        /* ---------- 由外层驱动的刷新（取代原自持 observer；v0.9.2 导航守卫防自循环） ---------- */
        let folderPending = null;
        let folderLastSid = currentSid();
        const nativeSelector = `${linkSelector}, ${menuSelector}, .ds-checkbox, .ds-scroll-area, aside, nav`;
        const ownSelector = '#dsFolderPanel, #dsFolderPop, .dsTag, [data-ds-move]';
        let treeDirty = false;
        function needsRefresh(m) {
            if (!folderManagerEnabled) return false;
            if (currentSid() !== folderLastSid) return true;
            const host = m.target.nodeType === 1 ? m.target : m.target.parentElement;
            if (!host || host.closest(ownSelector)) return false;
            if (host.closest(menuSelector)) return true;
            if (host.closest('.ds-markdown, #ds-control-panel-overlay')) return false;
            if (host.closest(linkSelector)) {
                if (m.type !== 'characterData' && [...m.addedNodes, ...m.removedNodes].every(n => n.matches?.(ownSelector))) return false;
                treeDirty = true;
                return true;
            }
            if (m.type === 'characterData') return m.target.data.trim() === '置顶';
            for (const node of [...m.addedNodes, ...m.removedNodes]) {
                if (node.nodeType === 3) {
                    if (node.textContent.trim() === '置顶') return true;
                    continue;
                }
                if (node.nodeType !== 1) continue;
                if (node.id === 'dsFolderPanel' && !node.isConnected) return true;
                if (node.matches(ownSelector) || node.matches('.ds-markdown, #ds-control-panel-overlay')) continue;
                if (node.matches(nativeSelector) || node.querySelector(nativeSelector)) {
                    treeDirty = true;
                    return true;
                }
                if (host.closest('aside, nav') || (!node.childElementCount && node.textContent.trim() === '置顶')) return true;
            }
            return false;
        }
        function schedule() {
            if (!folderManagerEnabled) return;
            if (folderPending) return;
            folderPending = setTimeout(() => {
                folderPending = null;
                const mounted = ensurePanel();
                const links = nativeLinks();
                refreshTags(links);
                injectMenus();
                const cur = currentSid();
                if (mounted || treeDirty || cur !== folderLastSid) {
                    folderLastSid = cur;
                    treeDirty = false;
                    renderFolders(links);
                } else {
                    syncArchiveVisibility(links);
                }
                syncSelectModeLock();    // 原生多选态下禁用文件夹树交互（模式互斥）
                if (pinGroupCollapsible) pin.applyPinCollapse();   // 重放「置顶」分组折叠态（React 重建会重置；仅开关开启时）
            }, 120);
        }
        function cancelSchedule() { if (folderPending) { clearTimeout(folderPending); folderPending = null; } }

        function invalidate() {
            treeDirty = true;
            schedule();
        }

        return { needsRefresh, schedule, cancelSchedule, invalidate };
    }

    // 文件夹管理复用核心观察器。仅在启用期间挂载页面元素和监听器。
    const folderUnit = (() => {
        const store = createFolderStore();
        const theme = createFolderTheme();
        const sidebar = createFolderSidebar(store, theme);
        const pin = createFolderPin(sidebar);
        const tree = createFolderTree(store, sidebar, theme);
        const menu = createFolderMenu(store, sidebar, theme, tree);
        const scheduler = createFolderScheduler(sidebar, tree, menu, pin);
        let active = false;

        function on() {
            if (active) return;
            active = true;
            menu.bind();
            window.addEventListener('popstate', scheduler.schedule);
            theme.injectCss();
            theme.applyTheme();
            if (pinGroupCollapsible) pin.bindPinClick();
            scheduler.schedule();
        }

        function off() {
            if (!active) return;
            active = false;
            window.removeEventListener('popstate', scheduler.schedule);
            scheduler.cancelSchedule();
            pin.resetPinCollapseUi();
            menu.destroy();
            tree.destroy();
            sidebar.destroy();
            theme.destroy();
        }

        function refreshData() {
            store.reload();
            pin.reload();
            if (!active) return;
            menu.closeFolderPopup();
            tree.hideConvTip();
            tree.setCollapsedUI();
            scheduler.invalidate();
        }

        return {
            on, off, refreshData, isDark: theme.isDark,
            schedule: scheduler.schedule, needsRefresh: scheduler.needsRefresh,
            setPinCollapsible: pin.setPinCollapsible,
        };
    })();

    runtime.register({
        id: 'folder',
        init() { if (folderManagerEnabled) folderUnit.on(); },
        onMutation({ records }) {
            if (!folderManagerEnabled) return;
            // needsRefresh 同时记录树的脏标记，不能在菜单变化处短路。
            let refresh = false;
            for (const record of records) if (folderUnit.needsRefresh(record)) refresh = true;
            if (refresh) folderUnit.schedule();
        },
        onSettingsChange(has) {
            if (has(STORAGE_FOLDER_MANAGER)) {
                if (folderManagerEnabled) folderUnit.on();
                else folderUnit.off();
            }
            if (has(STORAGE_PIN_COLLAPSIBLE)) folderUnit.setPinCollapsible(pinGroupCollapsible);
            if (has(STORAGE_FOLDER_DATA, STORAGE_PIN_COLLAPSED)) folderUnit.refreshData();
        },
        destroy() { folderUnit.off(); },
    });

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

    function createMdConverter({ ATTR, isEl, tag, isInside, headingLevel }) {
        const lf = (s) => String(s).replace(/\r\n?/g, '\n');                       // CRLF → LF
        const stripNl = (s) => lf(s).replace(/^\n+/, '').replace(/\n+$/, '');     // 去首尾换行
        const maxRun = (s, ch) => { let best = 0, cur = 0; for (const c of s) { if (c === ch) { cur++; if (cur > best) best = cur; } else cur = 0; } return best; };
        // 反引号自适应：比内容中最长反引号串多 1（至少 min）。代码块内含 ``` 时否则必然被提前闭合。
        const fenceOf = (s, min) => '`'.repeat(Math.max(min, maxRun(s, '`') + 1));
        // 行内代码：前后含空格时补空格包裹（CommonMark 规定）
        const inlineCodeWrap = (s) => { const f = fenceOf(s, 1); return f + ((s.startsWith(' ') || s.endsWith(' ')) ? ' ' + s + ' ' : s) + f; };
        // 表格单元格：换行折叠为空格 + 转义竖线
        const cellText = (s) => lf(s).replace(/\n+/g, ' ').replace(/\|/g, '\\|').trim();
        const escLinkText = (s) => String(s).replace(/\\/g, '\\\\').replace(/\[/g, '\\[').replace(/\]/g, '\\]');
        // ---------- 转换引擎：13 条规则（顺序敏感） ----------
        // 规则表顺序决定了嵌套处理：先"吞内容"的块级，再行内。首个命中即用。
        function findCodeChild(el) {
            return [...el.children].find(c => tag(c) === 'code') || el.querySelector('code') || null;
        }

        const RULE_CODE_BLOCK = {
            name: 'code-block',
            filter: (el) => tag(el) === 'pre' && !!findCodeChild(el),
            replacement(el) {
                const code = findCodeChild(el);
                if (!code) return '';
                const lang = String(
                    code.getAttribute(ATTR.LANG) ?? el.getAttribute(ATTR.LANG) ?? ''
                ).trim();
                const body = stripNl(lf(code.textContent ?? '')).replace(/\n+$/g, '');
                const f = fenceOf(body, 3);
                return f + lang + '\n' + body + '\n' + f + '\n\n';
            },
        };

        const RULE_INLINE_CODE = {
            name: 'inline-code',
            filter: (el) => tag(el) === 'code' && !isInside(el, ['pre']),
            replacement(el) {
                const t = el.textContent ?? '';
                return t.trim() ? inlineCodeWrap(t) : '';
            },
        };

        const RULE_MATH = {
            name: 'math',
            filter: (el) => {
                const mt = el.getAttribute(ATTR.MATH);
                const tex = el.getAttribute(ATTR.TEX);
                return (mt === 'inline' || mt === 'block') && typeof tex === 'string' && tex.trim().length > 0;
            },
            replacement(el) {
                const mt = el.getAttribute(ATTR.MATH);
                const tex = lf(el.getAttribute(ATTR.TEX) ?? '').trim();
                if (!tex) return '';
                return mt === 'inline' ? '$' + tex.replace(/\n+/g, ' ') + '$' : '$$\n' + tex + '\n$$\n\n';
            },
        };

        const RULE_TABLE = {
            name: 'table',
            filter: (el) => tag(el) === 'table',
            replacement(el, _content, ctx) {
                const rows = [...el.querySelectorAll('tr')];
                if (!rows.length) return '';
                const cells = (row) => [...row.children].filter(c => tag(c) === 'td' || tag(c) === 'th');
                // 表头：首个含 th 的行；都没有则首行充作表头
                let header = rows.find(r => cells(r).some(c => tag(c) === 'th')) || null;
                let body;
                if (header) body = rows.filter(r => r !== header);
                else { header = rows[0]; body = rows.slice(1); }
                if (!header) return '';
                const conv = (row) => cells(row).map(c => cellText(stripNl(ctx.api.children(c, ctx.state))));
                const hc = conv(header);
                const bc = body.map(conv);
                const cols = Math.max(1, hc.length, ...bc.map(r => r.length));
                const pad = (arr) => '| ' + Array.from({ length: cols }, (_, i) => arr[i] ?? '').join(' | ') + ' |';
                const sep = pad(Array.from({ length: cols }, () => '---'));
                return pad(hc) + '\n' + sep + (bc.length ? '\n' + bc.map(pad).join('\n') : '') + '\n\n';
            },
        };

        const RULE_HEADING = {
            name: 'heading',
            filter: (el) => headingLevel(tag(el)) > 0,
            replacement(el, content) {
                const lv = headingLevel(tag(el));
                const t = stripNl(content).trim();
                return t ? '#'.repeat(lv) + ' ' + t + '\n\n' : '';
            },
        };

        const RULE_HR = {
            name: 'hr',
            filter: (el) => tag(el) === 'hr',
            replacement: () => '---\n\n',
        };

        const RULE_BLOCKQUOTE = {
            name: 'blockquote',
            filter: (el) => tag(el) === 'blockquote',
            replacement(_el, content) {
                const s = stripNl(content).trim();
                if (!s) return '';
                return lf(s).split('\n').map(l => (l.trim() ? '> ' + l : '>')).join('\n') + '\n\n';
            },
        };

        const RULE_LIST = {
            name: 'list',
            filter: (el) => tag(el) === 'ul' || tag(el) === 'ol' || tag(el) === 'li',
            replacement(el, _content, ctx) {
                const t = tag(el);
                // 容器 ul / ol：整体缩进交给子 li 处理，这里只负责外层换行
                if (t === 'ul' || t === 'ol') {
                    const inner = stripNl(ctx.api.children(el, {
                        listDepth: ctx.state.listDepth + 1,
                        listIndent: ctx.state.listIndent,
                    })).replace(/\n+$/g, '');
                    if (!inner.trim()) return '';
                    return (tag(el.parentElement) === 'li' ? '\n' : '') + inner + '\n\n';
                }
                // li：marker + 续行缩进对齐
                const parent = el.parentElement;
                let marker;
                if (tag(parent) === 'ol') {
                    const raw = String(parent.getAttribute('start') ?? '').trim();
                    const n = Number.parseInt(raw, 10);
                    const base = Number.isFinite(n) ? n : 1;
                    const idx = [...parent.children].filter(c => tag(c) === 'li').indexOf(el);
                    marker = (base + (idx >= 0 ? idx : 0)) + '.';
                } else {
                    marker = '-';
                }
                // 每层缩进 2 空格；续行缩进 = 缩进 + marker 长度 + 1（与首行文字左对齐）
                const indent = ctx.state.listIndent || '  '.repeat(Math.max(0, ctx.state.listDepth - 1));
                const contIndent = indent + ' '.repeat(marker.length + 1);
                const inner = stripNl(ctx.api.children(el, {
                    listDepth: ctx.state.listDepth,
                    listIndent: contIndent,
                })).trim();
                if (!inner) return '';
                const lines = lf(inner).split('\n');
                const first = lines[0] ?? '';
                const nested = first.startsWith(contIndent) && /^([-*+]|\d+\.)\s+/.test(first.trimStart());
                const out = nested ? [indent + marker] : [indent + marker + ' ' + first.trim()];
                for (let i = nested ? 0 : 1; i < lines.length; i++) {
                    const l = lines[i] ?? '';
                    if (!l.trim()) continue;
                    out.push(l.startsWith(contIndent) ? l : contIndent + l.trim());
                }
                return out.join('\n') + '\n';
            },
        };

        const RULE_PARAGRAPH = {
            name: 'paragraph',
            filter: (el) => tag(el) === 'p',
            replacement(_el, content, ctx) {
                const t = stripNl(content).trim();
                if (!t) return '';
                return ctx.state.listDepth > 0 ? t + '\n' : t + '\n\n';   // 列表内单换行，列表外双换行
            },
        };

        const RULE_LINK = {
            name: 'link',
            filter: (el) => tag(el) === 'a',
            replacement(el, content) {
                const href = String(el.getAttribute('href') ?? '').trim();
                const text = stripNl(content).trim() || String(el.textContent ?? '').trim() || href;
                return href ? '[' + escLinkText(text) + '](' + href + ')' : text;
            },
        };

        const RULE_IMAGE = {
            name: 'image',
            filter: (el) => tag(el) === 'img',
            replacement(el) {
                const src = String(el.getAttribute('src') ?? '').trim();
                if (!/^https?:\/\//i.test(src)) return '';    // 跳过 data:/blob: 等内联大图
                const alt = String(el.getAttribute('alt') ?? '').trim();
                return '![' + alt.replace(/[\[\]]/g, '') + '](' + src + ')';
            },
        };

        const RULE_STRONG = {
            name: 'strong',
            filter: (el) => tag(el) === 'strong' || tag(el) === 'b',
            replacement(_el, content) {
                const t = stripNl(content).trim();
                return t ? '**' + t + '**' : '';
            },
        };

        const RULE_EMPHASIS = {
            name: 'emphasis',
            filter: (el) => tag(el) === 'em' || tag(el) === 'i',
            replacement(_el, content) {
                const t = stripNl(content).trim();
                return t ? '*' + t + '*' : '';
            },
        };

        const RULES = [
            RULE_CODE_BLOCK, RULE_INLINE_CODE, RULE_MATH, RULE_TABLE,
            RULE_HEADING, RULE_HR, RULE_BLOCKQUOTE, RULE_LIST,
            RULE_PARAGRAPH, RULE_LINK, RULE_IMAGE, RULE_STRONG, RULE_EMPHASIS,
        ];

        const INIT_STATE = { listDepth: 0, listIndent: '' };

        function convertNode(api, n, state) {
            if (n.nodeType === Node.TEXT_NODE) {
                const v = n.nodeValue ?? '';
                // HTML 排版换行（含换行且 trim 后为空）必须丢弃，否则 Markdown 里会留下多余空格
                if (/[^\S\r\n]*[\r\n][^\S\r\n]*/.test(v) && v.trim() === '') return '';
                return lf(v).replace(/\n+/g, ' ').replace(/[\t\f\v]+/g, ' ');
            }
            if (!isEl(n)) {
                if (n.nodeType === Node.DOCUMENT_NODE || n.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
                    return api.children(n, state);
                }
                return '';
            }
            const t = tag(n);
            if (t === 'script' || t === 'style') return '';
            if (t === 'br') return '\n';
            const ctx = { api, state };
            const rule = RULES.find(r => { try { return r.filter(n, ctx); } catch (e) { return false; } });
            if (!rule) return api.children(n, state);   // 无规则 → 透明穿透
            try {
                return rule.replacement(n, api.children(n, state), ctx);
            } catch (e) {
                return api.children(n, state);
            }
        }

        const converter = {
            children(node, state) {
                let out = '';
                node.childNodes.forEach(n => { out += convertNode(this, n, state); });
                return out;
            },
            convert(root) {
                const raw = convertNode(this, root, Object.assign({}, INIT_STATE));
                // 收尾：CRLF→LF → 三个及以上换行压成两个 → 去首尾空白
                return lf(raw).replace(/\n{3,}/g, '\n\n').trim();
            },
        };
        const toMarkdown = (wrap) => {
            const md = converter.convert(wrap);
            return md.trim() ? md.trim() : null;
        };

        return { toMarkdown };
    }

    function createMdContent({ SEL, ATTR, OWN_ATTR_PREFIX, isEl, tag, isInside }) {
        // ---------- 规范化：把 DeepSeek 的 DOM 洗成引擎认识的语义 DOM ----------

        // 表格外层滚动壳脱壳（.ds-scroll-area 会架空 table 的父子关系）
        function unwrapTableShell(root) {
            root.querySelectorAll(SEL.SCROLL_AREA).forEach(shell => {
                const tb = shell.querySelector('table');
                if (tb && shell.parentNode) shell.parentNode.replaceChild(tb, shell);
            });
        }

        // KaTeX → data-ds-md-tex / data-ds-md-math（从 MathML 的 annotation 里取回原始 LaTeX 源码）
        // 引擎只需认自有属性，与官网 KaTeX 内部结构解耦。
        function normalizeMath(root) {
            const mark = (el, tex, isDisplay) => {
                const span = document.createElement('span');
                span.setAttribute(ATTR.NODE, 'math');
                span.setAttribute(ATTR.TEX, tex);
                span.setAttribute(ATTR.MATH, isDisplay ? 'block' : 'inline');
                try { el.replaceWith(span); } catch (e) { /* 已脱离文档则忽略 */ }
            };
            root.querySelectorAll(SEL.KATEX_DISPLAY).forEach(el => {
                const ann = el.querySelector('annotation[encoding="application/x-tex"]');
                const tex = String((ann && ann.textContent) || '').trim();
                if (tex) mark(el, tex, true);
            });
            root.querySelectorAll(SEL.KATEX).forEach(el => {
                if (el.closest(SEL.KATEX_DISPLAY)) return;
                const ann = el.querySelector('annotation[encoding="application/x-tex"]');
                let tex = String((ann && ann.textContent) || '').trim();
                if (!tex) return;
                tex = tex.replace(/\r\n?|\n/g, ' ').replace(/\s{2,}/g, ' ').trim();
                mark(el, tex, false);
            });
        }

        // 代码块：提取语言 → 剥离 banner/装饰 svg → 合成 <code> 包裹
        // 真实 DOM 的 pre 只有语法高亮 span，没有 <code>，需要自己合成。
        const CODE_OP_LABEL = /^(复制|下载|展开|收起|编辑|运行|预览|copy|download|expand|collapse|edit|run)$/i;
        function normalizeCodeBlocks(root) {
            root.querySelectorAll(SEL.CODE_BLOCK).forEach(block => {
                const banner = block.querySelector(SEL.CODE_BANNER);
                let lang = '';
                if (banner) {
                    // 双 Tab（代码/图表）→ mermaid
                    const tabs = [...banner.querySelectorAll('div[role="tab"], .ds-segmented-button')]
                        .map(e => String(e.textContent || '').trim().toLowerCase())
                        .filter(Boolean);
                    if (tabs.includes('图表') && tabs.includes('代码')) lang = 'mermaid';
                    // 否则取 banner 内首个非操作按钮的短文本（banner 文案 = "语言\n复制\n下载\n展开"）
                    if (!lang) {
                        for (const sp of banner.querySelectorAll('span')) {
                            const s = String(sp.textContent || '').trim();
                            if (!s || s.length > 40 || CODE_OP_LABEL.test(s)) continue;
                            lang = s.split(/\s+/)[0].trim().toLowerCase();
                            if (lang) break;
                        }
                    }
                    banner.remove();
                }
                [...block.children].forEach(c => { if (tag(c) === 'svg') c.remove(); });
                const pre = block.querySelector('pre');
                if (!pre) return;
                [...pre.children].forEach(c => { if (tag(c) === 'svg') c.remove(); });
                let code = pre.querySelector('code');
                if (!code) {
                    code = document.createElement('code');
                    code.innerHTML = pre.innerHTML;
                    pre.innerHTML = '';
                    pre.appendChild(code);
                }
                if (lang) code.setAttribute(ATTR.LANG, lang);
            });
        }

        // <ol> 只保留 start（其余属性归零），<li> 去掉 value
        function normalizeLists(root) {
            root.querySelectorAll('ol').forEach(ol => {
                let start = 1;
                const n = Number.parseInt(String(ol.getAttribute('start') ?? '').trim(), 10);
                if (Number.isFinite(n)) start = n;
                [...ol.attributes].forEach(a => ol.removeAttribute(a.name));
                ol.setAttribute('start', String(start));
            });
            root.querySelectorAll('li').forEach(li => li.removeAttribute('value'));
        }

        // 纯文本 div → <p>（用户消息体没有 <p>，不补则得不到段落换行）
        // 注意排除自有标记元素：section 容器必须保持 <div>，否则模板装饰的 insertBefore 会产出
        // 非法的 <p> 嵌套（浏览器会重排，装饰失效）。
        const BLOCKISH = 'table, pre, ul, ol, blockquote, hr, h1, h2, h3, h4, h5, h6, .md-code-block';
        function isSimpleTextDiv(el) {
            if (tag(el) !== 'div') return false;
            try {
                if ([...el.attributes].some(a => a.name.startsWith(OWN_ATTR_PREFIX))) return false;
            } catch (e) { /* 忽略 */ }
            try {
                if (el.querySelector(BLOCKISH)) return false;
                if (el.querySelector('div')) return false;
                return !!String(el.textContent || '').trim();
            } catch (e) { return false; }
        }
        function divToParagraph(root) {
            // 自内向外替换，避免上层判定被下层替换结果影响
            [...root.querySelectorAll('div')].reverse().forEach(d => {
                if (!isSimpleTextDiv(d)) return;
                const p = document.createElement('p');
                p.innerHTML = d.innerHTML;
                try { d.replaceWith(p); } catch (e) { /* 忽略 */ }
            });
        }

        // 行内图标标记（引用角标 / 联网标识）
        // 实测结构：<span class="_2ed5dee" style="display:inline">
        //             <span style="opacity:0;margin:0 6.455px">-</span>        ← 隐藏占位，撑宽度
        //             <span style="position:absolute;left:50%">…14×14 svg…</span>  ← 悬浮图标层
        //           </span>
        // 判据用「样式特征」而非哈希类名：含 absolute 或 opacity:0 的装饰子层，且剥掉装饰后仅剩
        // 极短编号（或空）。这样官网改版换类名也不失效。
        const ABS_RE = /position\s*:\s*absolute/i;
        const ZERO_RE = /opacity\s*:\s*0(?:\.0+)?/i;
        const styleOf = (el) => String((el && el.getAttribute && el.getAttribute('style')) || '');
        function isCitationBadge(el) {
            const t = tag(el);
            if (t !== 'span' && t !== 'a') return false;
            if (isInside(el, ['pre', 'code', 'katex'])) return false;
            const kids = [...el.children];
            const hasAbs = kids.some(c => ABS_RE.test(styleOf(c)));
            const hasZero = kids.some(c => ZERO_RE.test(styleOf(c)));
            if (!hasAbs && !hasZero) return false;
            // 剥掉装饰子层后，剩余文本必须为空或极短的引用编号
            const clone = el.cloneNode(true);
            clone.querySelectorAll('svg').forEach(s => s.remove());
            clone.querySelectorAll('*').forEach(c => {
                const st = styleOf(c);
                if (ABS_RE.test(st) || ZERO_RE.test(st)) { try { c.remove(); } catch (e) { /* 忽略 */ } }
            });
            const rest = String(clone.textContent || '').replace(/[\s\u200b\ufeff\u200c\u200d]+/g, '');
            return rest.length <= 3;
        }

        // 噪音清理：引用角标 → 按钮/图标 → 装饰 svg → 空 span 解包
        // 注意顺序：角标判据依赖「绝对定位层 + 装饰 svg」，必须先于删 svg 执行。
        function stripNoise(root) {
            [...root.querySelectorAll('a, span')].forEach(n => {
                if (!n.parentNode) return;
                if (!isCitationBadge(n)) return;
                try { n.remove(); } catch (e) { /* 忽略 */ }
            });
            // 角标剥离后可能留下空链接（只剩 href）→ 一并清掉
            [...root.querySelectorAll('a')].forEach(n => {
                if (!n.parentNode) return;
                if (String(n.textContent || '').trim()) return;
                if (n.querySelector('img')) return;
                try { n.remove(); } catch (e) { /* 忽略 */ }
            });
            root.querySelectorAll('button, [role="button"], .ds-icon').forEach(n => {
                try { n.remove(); } catch (e) { /* 忽略 */ }
            });
            // 数学已抽成自有 span，其余 svg 均为装饰
            root.querySelectorAll('svg').forEach(n => {
                if (isInside(n, ['katex'])) return;
                try { n.remove(); } catch (e) { /* 忽略 */ }
            });
            [...root.querySelectorAll('span')].forEach(n => {
                if (!n.parentNode) return;
                if (n.closest('.katex, .katex-display')) return;
                const attrs = [...n.attributes].map(a => a.name);
                if (attrs.some(a => a.startsWith(OWN_ATTR_PREFIX))) return;   // 自有标记不展开
                if (attrs.includes('class')) return;                         // 带 class 的 span 保守保留
                if (String(n.textContent || '').trim()) return;              // 有文字则保留
                try {                                                        // 无 class 无属性的空 span → 解包
                    while (n.firstChild) n.parentNode.insertBefore(n.firstChild, n);
                    n.remove();
                } catch (e) { /* 忽略 */ }
            });
        }

        // 八步规范化（各自容错，单点失败不阻断其余）
        function normalizeContent(doc, root, opts) {
            const steps = [
                () => unwrapTableShell(root),
                () => normalizeMath(root),
                () => normalizeCodeBlocks(root),
                () => normalizeLists(root),
                () => divToParagraph(root),
                () => stripNoise(root),
            ];
            steps.forEach(fn => { try { fn(); } catch (e) { console.warn('[deepseektool] 导出规范化步骤失败：', e); } });
        }

        // ---------- 提取：DeepSeek DOM → 语义消息 ----------

        // AI 答案根：取消息内第一个「不在思考区里」的 .ds-markdown。
        // 陷阱：思考过程正文自身也是 .ds-markdown，且在文档顺序上位于答案之前，
        // 直接 querySelector('.ds-markdown') 会错拿到思考内容。
        // 用显式过滤（`closest('.ds-think-content')`）而非 CSS `:not(.a .b)`，兼容性更好。
        function resolveAiContent(msgEl) {
            let all = [];
            try { all = [...msgEl.querySelectorAll(SEL.AI_CONTENT)]; } catch (e) { return null; }
            for (const el of all) {
                let inThink = false;
                try { inThink = !!el.closest(SEL.THINK_CONTENT); } catch (e) { inThink = false; }
                if (!inThink) return el;
            }
            return null;
        }

        // 思考过程正文：直接取 .ds-think-content（语义类名，实测稳定）。
        // 注意结构陷阱：思考正文并不在折叠条的兄弟层，而是挂在折叠条容器（._245c867）的祖父层
        // （._74c0879）下 —— 一条消息可能有多个 .ds-think-content（分片流式输出），需全部收集。
        // 另需排除「已阅读 N 个网页」这类联网标识（同为 .ds-think-content，但不是思考过程）。
        const WEB_READ_RE = /^已阅读\s*\d+\s*个网页$/;
        function collectReasoningNodes(msgEl) {
            let nodes = [];
            try { nodes = [...msgEl.querySelectorAll(SEL.THINK_CONTENT)]; } catch (e) { return []; }
            return nodes.filter(n => {
                const txt = String(n.textContent || '').trim();
                if (!txt) return false;
                return !WEB_READ_RE.test(txt);
            });
        }

        // 用户文本根：优先语义类名 .ds-collapsible-text，回退「直接子级中文本最长且无 AI 内容/媒体/按钮」
        function resolveUserRoot(msgEl) {
            const collapsible = msgEl.querySelector(SEL.COLLAPSIBLE);
            if (collapsible) return collapsible;
            let best = null, bestLen = 0;
            [...msgEl.children].forEach(c => {
                if (!isEl(c)) return;
                try {
                    if ([...c.querySelectorAll(SEL.AI_CONTENT)].some(x => !x.closest(SEL.THINK_CONTENT))) return;
                } catch (e) { /* 忽略 */ }
                if (c.querySelector('img, video, canvas, figure, button, [role="button"]')) return;
                const len = String(c.textContent || '').trim().length;
                if (len > bestLen) { bestLen = len; best = c; }
            });
            return best;
        }

        // 只保留「思考体 + 答案体」，其余（折叠条 / 操作栏 / 引用来源 / 附件缩略图 / 头像）一律丢弃。
        // 这比逐个枚举待删选择器稳健得多 —— 官网加任何新的装饰层都不会污染输出。
        // 产出的是**语义 DOM**（不做字符串转换），以便模板装饰阶段在其上插入 h1/p/blockquote。
        //
        // 拆成「来源 → 语义 DOM」两步，是因为长对话必须靠快照导出（虚拟列表会把滚过的消息卸载）：
        // 快照存的是原始素材（HTML 串），导出时用同一个函数还原，保证两条路径产出一致。
        function wrapFromSource(role, src, opts) {
            if (!src) return null;
            const wrap = document.createElement('div');
            const fill = (host, html) => {
                if (!html) return;
                const tmp = document.createElement('div');
                tmp.innerHTML = html;
                while (tmp.firstChild) host.appendChild(tmp.firstChild);
            };
            if (role === 'assistant') {
                if (opts.includeReasoning && src.reasoningHTML) {
                    const bq = document.createElement('blockquote');
                    fill(bq, src.reasoningHTML);
                    if (bq.firstChild) wrap.appendChild(bq);
                }
                if (!src.answerHTML) return null;
                const sec = document.createElement('div');
                sec.setAttribute(ATTR.SECTION, 'answer');
                fill(sec, src.answerHTML);
                wrap.appendChild(sec);
            } else {
                if (!src.questionHTML) return null;
                const sec = document.createElement('div');
                sec.setAttribute(ATTR.SECTION, 'question');
                fill(sec, src.questionHTML);
                wrap.appendChild(sec);
            }
            normalizeContent(document, wrap, opts);
            return wrap;
        }

        return { resolveAiContent, collectReasoningNodes, resolveUserRoot, normalizeContent, wrapFromSource };
    }

    function createMdTemplates({ ATTR, tag, headingLevel }) {
        // ==================== 内容模板 ====================
        // 模板清单与装饰实现。
        // 装饰产出语义 DOM（h1/h2/p/blockquote），正好喂给上面的转换引擎直接得到 Markdown。
        // 模板清单里多加一项「原样输出」（无装饰），它也是本工具此前的默认行为。
        const TEMPLATE_PLAIN = { id: 'plain', name: '原样输出', desc: '不加任何标识前缀，原样导出问答内容' };
        const TEMPLATES = [
            { id: 'conversation', name: '简洁对话',   desc: '简洁的问答格式，用「提问」与「回答」标识每轮对话' },
            { id: 'structured',   name: '结构化笔记', desc: '以序号标题概括问题，附完整问题详情与标注前缀的回答' },
            { id: 'knowledgeDoc', name: '知识文档',   desc: '将问题作为章节标题，回答作为正文，适合整理成文档' },
            { id: 'rolePlay',     name: '角色对话',   desc: '用「我说」与「DeepSeek说」标识每轮对话，适合还原真实交流场景' },
        ];
        const QUESTION_TEMPLATES = [
            { id: 'qPlainText',  name: '问题清单（纯文本）', desc: '以纯文本序号列出问题，便于复制到聊天或笔记' },
            { id: 'qStructured', name: '问题清单（结构化）', desc: '以序号标题概括提问，附完整问题详情，适合整理问题清单' },
            { id: 'qOutline',    name: '问题大纲',           desc: '以每个提问作为章节标题，适合梳理需求与待解决问题' },
            { id: 'qCards',      name: '问题卡片',           desc: '以 Q1/Q2 卡片形式整理提问，适合快速回顾' },
        ];

        const secOf = (wrap, name) => wrap.querySelector('[' + ATTR.SECTION + '="' + name + '"]');
        // 全量问题文本：**保留换行**（仅归一 CRLF），换行交给调用方转成 `<br>`。
        // 注意不要在这个函数里压空白 —— 换行要留给调用方转成 <br>，否则多段提问会被挤成一行。
        const fullText = (el) => String((el && (el.innerText || el.textContent)) || '').replace(/\r\n?/g, '\n').trim();
        // 单行化：连续空白压成一个空格，仅用于「摘要」与「长度判断」。
        const oneLine = (s) => String(s || '').replace(/\s+/g, ' ').trim();
        const shorten = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n) + '...' : s; };
        // 用新节点替换元素内容，但保留其 class / id / 其余属性
        function replaceInner(el, nodes) {
            const cls = el.className, id = el.id;
            const attrs = [];
            try { [...el.attributes].forEach(a => { if (a.name !== 'class' && a.name !== 'id') attrs.push([a.name, a.value]); }); } catch (e) { /* 忽略 */ }
            el.innerHTML = '';
            el.className = cls;
            if (id) el.id = id;
            attrs.forEach(([k, v]) => { try { el.setAttribute(k, v); } catch (e) { /* 忽略 */ } });
            (Array.isArray(nodes) ? nodes : [nodes]).forEach(n => { if (n) el.appendChild(n); });
        }
        function injectBefore(el, node) {
            if (!node) return;
            if (el.firstChild) el.insertBefore(node, el.firstChild);
            else el.appendChild(node);
        }
        // 问题正文折叠成单段（`<br>` 分节），不保留原有块级结构。
        function collapseToParagraph(sec) {
            const text = fullText(sec);
            const p = document.createElement('p');
            p.setAttribute('style', 'margin:0');
            String(text).split('\n').forEach((line, i) => {
                if (i > 0) p.appendChild(document.createElement('br'));
                p.appendChild(document.createTextNode(line));
            });
            replaceInner(sec, p);
        }
        // 内容标题整体降一级（h1→h2 …），仅当内容里存在 h1 时才降
        // 目的：让正文标题层级落在模板插入的 h1 之下
        function demoteHeadings(sec) {
            let hasH1 = false;
            try { hasH1 = !!sec.querySelector('h1'); } catch (e) { hasH1 = false; }
            if (!hasH1) return;
            let list = [];
            try { list = [...sec.querySelectorAll('h1, h2, h3, h4, h5, h6')]; } catch (e) { return; }
            for (let i = list.length - 1; i >= 0; i--) {
                const h = list[i];
                if (!h || !h.parentNode) continue;
                const lv = headingLevel(tag(h));
                if (!lv || lv >= 6) continue;
                const nh = document.createElement('h' + Math.min(lv + 1, 6));
                try { [...h.attributes].forEach(a => nh.setAttribute(a.name, a.value)); } catch (e) { /* 忽略 */ }
                while (h.firstChild) nh.appendChild(h.firstChild);
                try { h.parentNode.replaceChild(nh, h); } catch (e) { /* 忽略 */ }
            }
        }
        const boldLabel = (text) => {
            const p = document.createElement('p');
            p.setAttribute('style', 'margin:0;margin-bottom:8px');
            const s = document.createElement('strong');
            s.textContent = text;
            p.appendChild(s);
            return p;
        };
        // 结构化笔记 / 问题清单（结构化）：序号 h1 + 摘要，超长时补「问题详情」。
        // 摘要用**单行化文本**判断长度与截断；「问题详情」用**保留换行**的全文（换行转 <br>）
        function structuredHeader(sec, index, hLevel) {
            const level = Math.min(Math.max(hLevel || 1, 1), 6);
            const full = fullText(sec);
            const sum = oneLine(full);
            const box = document.createElement('div');
            box.setAttribute('style', 'margin-bottom:8px');
            const h = document.createElement('h' + level);
            h.textContent = index + '、' + shorten(sum, 15);
            box.appendChild(h);
            if (sum.length > 15) {
                const detail = document.createElement('div');
                detail.setAttribute('style', 'margin-top:4px;margin-bottom:12px;color:#666');
                const p = document.createElement('p');
                p.setAttribute('style', 'margin:0');
                const s = document.createElement('strong');
                s.textContent = '问题详情：';
                p.appendChild(s);
                p.appendChild(document.createElement('br'));
                const lines = full.split('\n');
                lines.forEach((line, i) => {
                    p.appendChild(document.createTextNode(line));
                    if (i < lines.length - 1) p.appendChild(document.createElement('br'));
                });
                detail.appendChild(p);
                box.appendChild(detail);
            }
            replaceInner(sec, box);
        }
        // 知识文档（h1）/ 问题大纲（h2）：序号标题，层级由调用方传入。
        function outlineHeader(sec, index, hLevel, maxLen) {
            const level = Math.min(Math.max(hLevel || 2, 1), 6);
            const h = document.createElement('h' + level);
            h.textContent = index + '. ' + shorten(oneLine(fullText(sec)), maxLen);
            replaceInner(sec, h);
        }

        const TEMPLATE_DECORATORS = {
            conversation: {
                onUser: (wrap) => { const s = secOf(wrap, 'question'); if (s) { collapseToParagraph(s); injectBefore(s, boldLabel('提问：')); } },
                onAi: (wrap) => { const s = secOf(wrap, 'answer'); if (s) injectBefore(s, boldLabel('回答：')); },
            },
            structured: {
                onUser: (wrap, n) => { const s = secOf(wrap, 'question'); if (s) structuredHeader(s, n, 1); },
                onAi: (wrap) => { const s = secOf(wrap, 'answer'); if (!s) return; injectBefore(s, boldLabel('回答（Answer）：')); demoteHeadings(s); },
            },
            knowledgeDoc: {
                // 序号标题用 h1（章节标题与 structured 同级）
                onUser: (wrap, n) => { const s = secOf(wrap, 'question'); if (s) outlineHeader(s, n, 1, 60); },
                onAi: (wrap) => { const s = secOf(wrap, 'answer'); if (s) demoteHeadings(s); },
            },
            rolePlay: {
                // 角色对话 onUser：折叠成单段 + 「我说：」。折叠不可省，否则多段提问会破坏格式
                onUser: (wrap) => { const s = secOf(wrap, 'question'); if (s) { collapseToParagraph(s); injectBefore(s, boldLabel('我说：')); } },
                onAi: (wrap) => { const s = secOf(wrap, 'answer'); if (s) injectBefore(s, boldLabel('DeepSeek说：')); },
            },
            qStructured: {
                onUser: (wrap, n) => { const s = secOf(wrap, 'question'); if (s) structuredHeader(s, n, 1); },
                onAi: () => { },
            },
            qOutline: {
                // 序号标题默认 h2（n=2）
                onUser: (wrap, n) => { const s = secOf(wrap, 'question'); if (s) outlineHeader(s, n, 2, 60); },
                onAi: () => { },
            },
            qCards: {
                onUser: (wrap, n) => {
                    const s = secOf(wrap, 'question');
                    if (!s) return;
                    const box = document.createElement('div');
                    box.setAttribute('style', 'margin-bottom:8px');
                    const h = document.createElement('h1');
                    h.setAttribute('style', 'margin:0;margin-bottom:4px;color:#4f46e5');
                    h.textContent = 'Q' + n + '：';
                    box.appendChild(h);
                    const bq = document.createElement('blockquote');
                    bq.setAttribute('style', 'margin:0 0 8px 0;padding:8px 16px;border-left:3px solid #4f46e5;color:#555;background:rgba(79,70,229,0.04);border-radius:0 6px 6px 0');
                    const p = document.createElement('p');
                    p.setAttribute('style', 'margin:0');
                    fullText(s).split('\n').forEach((line, i, arr) => {
                        p.appendChild(document.createTextNode(line));
                        if (i < arr.length - 1) p.appendChild(document.createElement('br'));
                    });
                    bq.appendChild(p);
                    box.appendChild(bq);
                    replaceInner(s, box);
                },
                onAi: () => { },
            },
            qPlainText: {
                onUser: (wrap, n) => {
                    const s = secOf(wrap, 'question');
                    if (!s) return;
                    const p = document.createElement('p');
                    p.setAttribute('style', 'margin:0');
                    p.appendChild(document.createTextNode(n + '. '));
                    fullText(s).split('\n').forEach((line, i) => {
                        if (i > 0) p.appendChild(document.createElement('br'));
                        p.appendChild(document.createTextNode(line));
                    });
                    replaceInner(s, p);
                },
                onAi: () => { },
            },
        };
        // 按选中内容返回可选模板清单：
        // 只有提问（无回答）→ 问题清单类；否则 → 问答类
        function templatesFor(hasUser, hasAi) {
            const base = (hasUser && !hasAi) ? QUESTION_TEMPLATES : TEMPLATES;
            return [TEMPLATE_PLAIN].concat(base);
        }
        const templateNameOf = (id) => {
            if (!id) return '';
            if (id === TEMPLATE_PLAIN.id) return TEMPLATE_PLAIN.name;
            const hit = TEMPLATES.concat(QUESTION_TEMPLATES).find(t => t.id === id);
            return hit ? hit.name : '';
        };

        return { TEMPLATE_PLAIN, TEMPLATES, QUESTION_TEMPLATES, TEMPLATE_DECORATORS, templatesFor, templateNameOf };
    }

    function createMdPreview({ OWN_ATTR_PREFIX }, { wrapFromSource }) {
        // ==================== 模板预览 ====================
        // 每张模板卡上方都有一段 132px 的「缩微排版预览」，用真实选中内容渲染，
        // 让用户在点之前就看懂模板长什么样。这里按同样思路实现，但复用自己的标准化 DOM。

        // 采集预览素材：既有问答时最多 2 组；只选提问时最多 8 条
        // 入参是记录数组 [{role, src}]，因此**已滚出视野的消息也能参与预览**。
        function extractPreview(recs) {
            const questions = [], answers = [];
            const hasAi = recs.some(r => r.role === 'assistant');
            for (const rec of recs) {
                let wrap = null;
                try { wrap = wrapFromSource(rec.role, rec.src, { includeReasoning: false }); } catch (e) { wrap = null; }
                if (!wrap) continue;
                // 剥掉自有属性与 style/class/id，只留语义标签（strong/code/table…），交给预览 CSS 接管
                try {
                    [...wrap.querySelectorAll('*')].forEach(n => {
                        [...n.attributes].forEach(a => {
                            if (a.name.startsWith(OWN_ATTR_PREFIX) || a.name === 'style' || a.name === 'class' || a.name === 'id') {
                                n.removeAttribute(a.name);
                            }
                        });
                    });
                } catch (e) { /* 忽略 */ }
                const html = String(wrap.innerHTML || '').trim();
                if (!html) continue;
                if (rec.role === 'assistant') answers.push(html); else questions.push(html);
                if (hasAi) {
                    if (questions.length >= 2 && answers.length >= 2) break;
                } else if (questions.length >= 8) break;
            }
            return { questions, answers };
        }

        // 按纯文本长度截断但**保留 DOM 结构**
        function clipHtml(html, limit) {
            if (!html) return '';
            const holder = document.createElement('div');
            holder.innerHTML = html;
            if (String(holder.textContent || '').length <= limit) return html;
            let used = 0;
            const out = document.createElement('div');
            const walk = (node, parent) => {
                if (used >= limit) return false;
                if (node.nodeType === Node.TEXT_NODE) {
                    const room = limit - used;
                    const text = node.textContent || '';
                    if (text.length > room) {
                        parent.appendChild(document.createTextNode(text.slice(0, room) + '...'));
                        used = limit;
                        return false;
                    }
                    parent.appendChild(node.cloneNode(true));
                    used += text.length;
                } else if (node.nodeType === Node.ELEMENT_NODE) {
                    const el = node.cloneNode(false);
                    parent.appendChild(el);
                    for (const child of node.childNodes) if (!walk(child, el)) return false;
                }
                return true;
            };
            for (const child of holder.childNodes) if (!walk(child, out)) break;
            return out.innerHTML;
        }
        // 取纯文本摘要并转义
        function plainHtml(html, limit) {
            if (!html) return '';
            const holder = document.createElement('div');
            holder.innerHTML = html;
            const text = String(holder.textContent || '').replace(/\s+/g, ' ').trim();
            if (!text) return '';
            const cut = text.length > limit ? text.slice(0, limit) + '...' : text;
            const esc = document.createElement('div');
            esc.textContent = cut;
            return esc.innerHTML;
        }
        const pvC = (inner, mod) => (inner ? `<div class="ds-md-pv-c${mod ? ' ' + mod : ''}">${inner}</div>` : '');

        // 每套模板的缩微预览骨架（自有 ds-md-pv-* 前缀，避免与页面样式冲突）
        function previewHtml(id, texts) {
            const q = (texts && texts.questions) || [];
            const a = (texts && texts.answers) || [];
            const n = q[0] || '', o = q[1] || '', r = q[2] || '', i = q[3] || '', s4 = q[4] || '', s5 = q[5] || '';
            const l = a[0] || '', d = a[1] || '';
            const line = (cls, html) => `<div class="ds-md-pv-line${cls ? ' ' + cls : ''}">${html}</div>`;
            const H1 = 'ds-md-pv-line--h1', BOLD = 'ds-md-pv-line--bold', ACC = 'ds-md-pv-line--accent';
            const MUTED = 'ds-md-pv-c--muted';
            const div = '<div class="ds-md-pv-div"></div>';
            const gap = '<div class="ds-md-pv-gap"></div>';
            const sec = (inner) => `<div class="ds-md-pv-sec">${inner}</div>`;

            const maps = {
                plain: () => sec(pvC(clipHtml(n, 200))) +
                    (l ? gap + sec(pvC(clipHtml(l, 200))) : ''),
                structured: () => sec(
                    line(H1, '1、' + plainHtml(n, 15)) +
                    line(BOLD, '问题详情：') +
                    pvC(clipHtml(n, 100), MUTED) + gap +
                    line(BOLD, '回答（Answer）：') + pvC(clipHtml(l, 150))
                ) + (o ? div + sec(
                    line(H1, '2、' + plainHtml(o, 15)) +
                    line(BOLD, '问题详情：') +
                    pvC(clipHtml(o, 100), MUTED) + gap +
                    line(BOLD, '回答（Answer）：') + pvC(clipHtml(d, 150))
                ) : ''),
                conversation: () => sec(
                    line(BOLD, '提问：') + pvC(clipHtml(n, 100), MUTED) + gap +
                    line(BOLD, '回答：') + pvC(clipHtml(l, 200))
                ) + (o ? div + sec(
                    line(BOLD, '提问：') + pvC(clipHtml(o, 100), MUTED) + gap +
                    line(BOLD, '回答：') + pvC(clipHtml(d, 200))
                ) : ''),
                knowledgeDoc: () => sec(
                    line(H1, '1. ' + plainHtml(n, 40)) + pvC(clipHtml(l, 250))
                ) + (o ? gap + sec(
                    line(H1, '2. ' + plainHtml(o, 40)) + pvC(clipHtml(d, 250))
                ) : ''),
                rolePlay: () => sec(
                    line(BOLD, '我说：') + pvC(clipHtml(n, 100), MUTED) + gap +
                    line(BOLD, 'DeepSeek说：') + pvC(clipHtml(l, 200))
                ) + (o ? div + sec(
                    line(BOLD, '我说：') + pvC(clipHtml(o, 100), MUTED) + gap +
                    line(BOLD, 'DeepSeek说：') + pvC(clipHtml(d, 200))
                ) : ''),
                qStructured: () => sec(
                    line(H1, '1、' + plainHtml(n, 15)) +
                    line(BOLD, '问题详情：') + pvC(clipHtml(n, 160), MUTED)
                ) + (o ? div + sec(
                    line(H1, '2、' + plainHtml(o, 15)) +
                    line(BOLD, '问题详情：') + pvC(clipHtml(o, 160), MUTED)
                ) : ''),
                qOutline: () => sec(line(H1, '1. ' + plainHtml(n, 60))) +
                    (o ? sec(line(H1, '2. ' + plainHtml(o, 60))) : '') +
                    (r ? sec(line(H1, '3. ' + plainHtml(r, 60))) : '') +
                    (i ? sec(line(H1, '4. ' + plainHtml(i, 60))) : '') +
                    (s4 ? sec(line(H1, '5. ' + plainHtml(s4, 60))) : ''),
                qCards: () => `<div class="ds-md-pv-card">` +
                    line(ACC + ' ' + BOLD, 'Q1：') +
                    `<div class="ds-md-pv-quote">${pvC(clipHtml(n, 140))}</div></div>` +
                    (o ? `<div class="ds-md-pv-card">` +
                        line(ACC + ' ' + BOLD, 'Q2：') +
                        `<div class="ds-md-pv-quote">${pvC(clipHtml(o, 140))}</div></div>` : ''),
                qPlainText: () => sec(
                    line('', '1. ' + plainHtml(n, 92)) +
                    (o ? line('', '2. ' + plainHtml(o, 92)) : '') +
                    (r ? line('', '3. ' + plainHtml(r, 92)) : '') +
                    (i ? line('', '4. ' + plainHtml(i, 92)) : '') +
                    (s4 ? line('', '5. ' + plainHtml(s4, 92)) : '') +
                    (s5 ? line('', '6. ' + plainHtml(s5, 92)) : '')
                ),
            };
            const fn = maps[id];
            return fn ? fn() : '';
        }

        return { extractPreview, previewHtml };
    }

    function createMdRecords({ SEL }, { resolveAiContent, collectReasoningNodes, resolveUserRoot }) {
        const msgsInDom = () => [...document.querySelectorAll(SEL.MESSAGE)];
        // ---------- 稳定键 / 来源快照 / 全对话扫描 ----------
        // 三者配合才能把长对话导全：
        //
        // 为什么必须这样做：DeepSeek 用虚拟列表渲染，**只渲染可视窗口内的消息**；
        // 一旦滚过去，React 会卸载这些节点。所以
        //   ① 选择状态必须按「稳定键」而非元素引用保存（否则滚出视野就丢选中）；
        //   ② 必须在消息可见的当下就**快照**其原始素材，导出时才有东西可用。

        // 稳定键：优先虚拟列表项 key（跨滚动不变），回退 DOM 序号
        function stableKeyOf(msgEl, index) {
            try {
                const item = msgEl && msgEl.closest ? msgEl.closest(SEL.VIRTUAL_ITEM) : null;
                const k = item && item.getAttribute('data-virtual-list-item-key');
                if (k && String(k).trim()) return 'vk:' + String(k).trim();
            } catch (e) { /* 忽略 */ }
            const i = typeof index === 'number' ? index : msgsInDom().indexOf(msgEl);
            return 'ix:' + (i >= 0 ? i : 0);
        }
        // 稳定键排序（同前缀按数字，否则按中文序）
        function compareStableKeys(a, b) {
            const parse = (s) => {
                const m = /^([a-z]+):(-?\d+)$/i.exec(String(s == null ? '' : s).trim());
                return m ? { p: m[1].toLowerCase(), n: Number(m[2]) } : null;
            };
            const x = parse(a), y = parse(b);
            if (x && y && x.p === y.p) return x.n - y.n;
            return String(a).localeCompare(String(b), 'zh-Hans-CN');
        }

        // 来源快照：只存**原始素材**（问题体 / 思考体 / 答案体的 HTML），与导出选项解耦，
        // 这样「包含思考过程」等选项在导出时才生效，不污染快照。
        function snapshotSource(msgEl, role, ai) {
            if (!msgEl) return null;
            if (role === 'assistant') {
                if (!ai) return null;
                let reasoningHTML = '';
                try {
                    const nodes = collectReasoningNodes(msgEl);
                    if (nodes.length) reasoningHTML = nodes.map(n => n.outerHTML).join('');
                } catch (e) { /* 忽略 */ }
                return { role, reasoningHTML, answerHTML: ai.outerHTML };
            }
            const root = resolveUserRoot(msgEl);
            if (!root) return null;
            return { role, questionHTML: root.outerHTML };
        }

        const sourceCache = new Map();   // key -> { key, role, src }
        const orderList = new Set(); // 插入顺序即对话顺序
        let scanDone = false;

        const noteOrder = keys => keys.forEach(key => { if (key) orderList.add(key); });
        const orderedKeys = () => [...orderList].filter(k => sourceCache.has(k));

        // 把当前 DOM 里的可见消息写入缓存（可见的重取，保证流式内容最新；已滚过的保留旧快照）
        function rememberMessages(onMessage) {
            const list = msgsInDom();
            const keys = [];
            list.forEach((el, i) => {
                const key = stableKeyOf(el, i);
                const ai = resolveAiContent(el);
                const role = ai ? 'assistant' : 'user';
                let src = null;
                try { src = snapshotSource(el, role, ai); } catch (e) { src = null; }
                if (onMessage) onMessage(el, key, !ai);
                if (!src) return;
                sourceCache.set(key, { key, role, src });
                keys.push(key);
            });
            noteOrder(keys);
            return keys;
        }

        // 找出承载消息列表的滚动容器
        // 滚动容器定位：从虚拟列表容器出发，沿祖先链向上逐级检查。
        // 找第一个 overflowY ∈ {auto,scroll} 且确实可滚动的元素。
        // ⚠ 绝不能全页扫 .ds-scroll-area —— 实测页面上有 30+ 个（代码块横向滚动区、侧栏、以及
        //   装饰性的 .ds-scroll-area__gutters），"第一个可滚动的"往往**根本不含消息**；
        //   一旦滚错容器，扫描会静默地一条也采集不到。
        function findScrollContainer() {
            let list = null;
            try { list = document.querySelector(SEL.VIRTUAL_LIST); } catch (e) { list = null; }
            if (list) {
                let node = list.parentElement;
                while (node && node !== document.body) {
                    let oy = '';
                    try { oy = String(getComputedStyle(node).overflowY || ''); } catch (e) { oy = ''; }
                    if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 4) return node;
                    node = node.parentElement;
                }
            }
            // 回退：整页滚动（非虚拟化或列表未用内层滚动时）
            try {
                const se = document.scrollingElement;
                if (se && se.scrollHeight > se.clientHeight) return se;
            } catch (e) { /* 忽略 */ }
            return null;
        }
        const isVirtualized = () => !!document.querySelector(SEL.VIRTUAL_LIST);
        const maxScrollTop = (sc) => (sc ? Math.max(0, sc.scrollHeight - sc.clientHeight) : 0);
        const nextPaint = (n) => new Promise(res => {
            const tick = (k) => (k <= 0 ? res() : requestAnimationFrame(() => tick(k - 1)));
            tick(Math.max(1, n || 1));
        });
        // 窗口签名：当前渲染出来的消息键序列（不变即视为稳定）
        const windowSignature = () => msgsInDom().map((el, i) => stableKeyOf(el, i)).join(',');

        // 等待窗口稳定：连续两次签名一致即返回（上限 24 次）
        async function waitWindowStable(sc, maxTries) {
            const tries = maxTries || 24;
            let prev = '';
            for (let i = 0; i < tries; i++) {
                await nextPaint(1);
                const sig = windowSignature();
                if (sig && sig === prev) return true;
                prev = sig;
            }
            return !!prev;
        }

        // 单步采集：滚到指定位置 → 等稳定 → 记录窗口内消息
        async function captureAt(sc, top) {
            sc.scrollTop = Math.max(0, Math.min(maxScrollTop(sc), Math.round(top)));
            await waitWindowStable(sc);
            // 图表态代码块先切回代码视图，保证快照里 pre 有内容
            try { if (needsCodeViewSwitch(document)) await ensureCodeView(document); } catch (e) { /* 忽略 */ }
            // 内容还没渲染出来时，多给几次机会
            let keys = rememberMessages();
            for (let i = 0; i < 3 && !keys.length; i++) {
                await new Promise(r => setTimeout(r, 40));
                await waitWindowStable(sc);
                keys = rememberMessages();
            }
            return keys;
        }

        // 全对话扫描：逐步滚过整段对话，边滚边快照（滚到位置 → 等窗口稳定 → 采集）
        async function scanAll(onScanning) {
            if (scanDone) return true;
            const sc = findScrollContainer();
            if (!sc || maxScrollTop(sc) < 40) { scanDone = true; rememberMessages(); return true; }
            const original = sc.scrollTop;
            const step = Math.max(240, Math.floor(0.45 * sc.clientHeight));
            orderList.clear();                    // 按滚动顺序重建对话顺序
            onScanning(true);
            try {
                let pos = 0, guard = 0;
                while (guard < 400) {
                    guard++;
                    const keys = await captureAt(sc, pos);
                    if (!keys.length && pos >= maxScrollTop(sc)) break;
                    if (pos >= maxScrollTop(sc)) break;
                    const next = Math.min(maxScrollTop(sc), pos + step);
                    if (next <= pos + 1 || guard === 400) break;
                    pos = next;
                }
                if (pos + 1 < maxScrollTop(sc)) {
                    showToast('对话过长，扫描尚未到底，已停止批量选择');
                    return false;
                }
                // 再冲几次底部，确保末尾消息被渲染
                for (let i = 0; i < 3; i++) await captureAt(sc, maxScrollTop(sc));
                // 兜底：扫描期间始终没进过窗口的键，按稳定键排序后补到末尾。
                // 注意不能就地比较「当前下标」——那等于不排序；必须交给 compareStableKeys。
                noteOrder([...sourceCache.keys()].filter(k => !orderList.has(k)).sort(compareStableKeys));
                scanDone = true;
                return true;
            } finally {
                sc.scrollTop = original;
                await waitWindowStable(sc);
                rememberMessages();               // 恢复视野后刷新一次可见消息
                onScanning(false);
            }
        }

        // ---------- 图表态代码块切回「代码」视图 ----------
        // 图表态代码块：双 Tab（代码/图表）且当前不在代码视图 → 需要切换。
        // **不需要主世界注入**：DOM 在两个 world 间共享，React 的委托监听挂在 document 上，
        // 沙箱内 click() 派发的真实事件它能收到 —— 顺带绕开页面 CSP 拦截内联脚本的风险。
        const TAB_SEL = 'div[role="tab"], .ds-segmented-button';
        function getSwitchTabs(block) {
            let tabs = [];
            try { tabs = [...block.querySelectorAll(TAB_SEL)]; } catch (e) { return { hasCode: false, hasDiagram: false, codeSelected: false, codeTab: null }; }
            let hasCode = false, hasDiagram = false, codeSelected = false, codeTab = null;
            tabs.forEach(t => {
                const text = String(t.textContent || '').trim();
                if (!text) return;
                const low = text.toLowerCase();
                const sel = t.getAttribute('aria-selected') === 'true' ||
                    (t.classList && t.classList.contains('ds-segmented-button--selected'));
                if (text.includes('代码') || low.includes('code')) { hasCode = true; codeTab = t; if (sel) codeSelected = true; }
                if (text.includes('图表') || low.includes('chart') || low.includes('diagram')) hasDiagram = true;
            });
            return { hasCode, hasDiagram, codeSelected, codeTab };
        }
        function needsCodeViewSwitch(scope) {
            let blocks = [];
            try { blocks = [...scope.querySelectorAll(SEL.CODE_BLOCK)]; } catch (e) { return false; }
            for (const b of blocks) {
                const t = getSwitchTabs(b);
                if (!t.hasCode || !t.hasDiagram) continue;
                if (!t.codeSelected) return true;
                let hasPre = false;
                try { hasPre = !!(b.querySelector('pre code') || b.querySelector('pre')); } catch (e) { hasPre = false; }
                if (!hasPre) return true;
            }
            return false;
        }
        // 切回代码视图并轮询等待（6 × 30ms）
        async function ensureCodeView(scope) {
            if (!scope) return false;
            let blocks = [];
            try { blocks = [...scope.querySelectorAll(SEL.CODE_BLOCK)]; } catch (e) { return false; }
            let clicked = false;
            blocks.forEach(b => {
                const t = getSwitchTabs(b);
                if (!t.hasCode || !t.hasDiagram || t.codeSelected) return;
                try { if (t.codeTab) { t.codeTab.click(); clicked = true; } } catch (e) { /* 忽略 */ }
            });
            if (!clicked) return false;
            for (let i = 0; i < 6; i++) {
                await new Promise(r => setTimeout(r, 30));
                if (!needsCodeViewSwitch(scope)) return true;
            }
            return false;
        }
        // 采集当前对话的记录（键驱动）。虚拟列表下会先刷新可见消息的来源快照，
        // 已滚过的消息保留早先的快照 —— 两者合起来才是「整段对话」。
        function collectRecords() {
            rememberMessages();
            // pending：已虚拟化但尚未扫描时，窗口外还有消息（扫描后即为 0）
            let pending = 0;
            try {
                if (isVirtualized() && !scanDone) {
                    const sc = findScrollContainer();
                    if (sc && maxScrollTop(sc) > 40) pending = -1;   // -1 = 数量未知
                }
            } catch (e) { pending = 0; }
            return { keys: orderedKeys(), pending };
        }
        function reset() {
            sourceCache.clear();
            orderList.clear();
            scanDone = false;
        }

        // 非虚拟列表一次采集即可完成，只有虚拟列表需要启动滚动扫描。
        function captureIfComplete() {
            if (scanDone) return true;
            if (isVirtualized()) return false;
            scanDone = true;
            rememberMessages();
            return true;
        }

        return { reset, msgsInDom, stableKeyOf, rememberMessages, orderedKeys,
            getRecord: key => sourceCache.get(key), collectRecords, captureIfComplete, scanAll,
            isComplete: () => scanDone || !isVirtualized(), needsCodeViewSwitch, ensureCodeView };
    }

    function createMdFormats({ collectRecords, getRecord }, { toMarkdown },
        { normalizeContent, wrapFromSource }, { TEMPLATE_DECORATORS, templateNameOf }) {
        // ---------- 文件名生成 ----------
        const FALLBACK_TITLE = 'DeepSeek对话';
        function resolveTitle() {
            let t = String(document.title || '').trim();
            const SUFFIX = ' - DeepSeek';
            if (t.endsWith(SUFFIX)) t = t.slice(0, -SUFFIX.length).trim();
            return t || FALLBACK_TITLE;
        }
        const pad2 = (n) => String(n).padStart(2, '0');
        // 文件名时间戳：YYYY-MM-DD-HH-mm（带时分，避免同日多次导出互相覆盖）
        function formatExportDate(d) {
            const t = (d instanceof Date && !Number.isNaN(d.getTime())) ? d : new Date();
            return `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}-${pad2(t.getHours())}-${pad2(t.getMinutes())}`;
        }
        // 空格→下划线、Windows 非法字符→下划线、截断到 limit 字（默认 50）
        const FILENAME_MAX = 50;
        function sanitizeFilename(name, limit) {
            return (String(name == null ? '' : name).trim() || FALLBACK_TITLE)
                .replace(/\s+/g, '_')
                .replace(/[<>:"/\\|?*]/g, '_')
                .substring(0, typeof limit === 'number' && limit > 0 ? limit : FILENAME_MAX);
        }
        function buildFilename(ext) {
            const base = resolveTitle();
            const stamp = mdExportAppendDate ? formatExportDate() : '';
            // 时间戳必须原样保留：先按「总长 - 时间戳 - 连接符」截标题，再拼接。
            // 若先拼后截（旧实现），长标题会把时间戳整段截掉，「避免重名覆盖」的承诺即失效。
            if (!stamp) return sanitizeFilename(base) + '.' + ext;
            const room = FILENAME_MAX - stamp.length - 1;
            return sanitizeFilename(base, room > 0 ? room : FILENAME_MAX) + '-' + stamp + '.' + ext;
        }
        function download(text, filename, mime) {
            const blob = new Blob([text], { type: mime || 'text/markdown;charset=utf-8' });   // 不写 BOM：Markdown / JSON 都按 UTF-8 原文
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            a.style.display = 'none';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 100);
        }

        // opts: { includeReasoning, templateId, selectedKeys(Set<string>|null) }
        // 注意：**没有**「仅导出 AI 回答」这类选项 —— 导出哪些消息由勾选态决定
        //（勾选态已提供「全选提问 / 全选AI回答」）。在弹窗里再放一个同类开关会与之打架。
        function buildMarkdown(opts) {
            const o = opts && typeof opts === 'object' ? opts : {};
            const includeReasoning = o.includeReasoning === true;
            const templateId = o.templateId || null;
            const sel = o.selectedKeys instanceof Set ? o.selectedKeys : null;

            const { keys, pending } = collectRecords();
            if (!keys.length) return { ok: false, error: '未找到对话消息，请确认已打开一个对话。' };

            const list = sel ? keys.filter(k => sel.has(k)) : keys;
            if (!list.length) return { ok: false, error: '没有选中的消息。' };

            const recs = list.map(k => getRecord(k)).filter(Boolean);
            if (!recs.length) return { ok: false, error: '没有可导出的内容。' };

            const hasUser = recs.some(r => r.role === 'user');
            const hasAi = recs.some(r => r.role === 'assistant');
            const dec = templateId && TEMPLATE_DECORATORS[templateId] ? TEMPLATE_DECORATORS[templateId] : null;

            const parts = [];
            let aiCount = 0, userCount = 0, reasoningFound = 0;
            recs.forEach(rec => {
                const wrap = wrapFromSource(rec.role, rec.src, { includeReasoning });
                if (!wrap) return;
                // 模板装饰：用户消息序号自增（供模板编号使用）
                if (rec.role === 'user') userCount++;
                if (dec) {
                    const fn = rec.role === 'user' ? dec.onUser : dec.onAi;
                    try { if (typeof fn === 'function') fn(wrap, userCount); } catch (e) { console.warn('[deepseektool] 模板装饰失败：', e); }
                }
                const md = toMarkdown(wrap);
                if (!md) return;
                if (rec.role === 'assistant') {
                    aiCount++;
                    // 「勾了导出思考过程却什么都没多」是高频困惑点 —— 统计实际命中数，交给提示层回显
                    if (includeReasoning && rec.src && rec.src.reasoningHTML) reasoningFound++;
                }
                parts.push(md);
            });
            if (!parts.length) return { ok: false, error: '对话内容为空。' };
            const head = '# ' + resolveTitle() + '\n\n';
            const body = parts.join('\n\n---\n\n');
            return { ok: true, md: head + body + '\n', count: parts.length, aiCount, pending, hasUser, hasAi, reasoningFound };
        }

        // ---------- JSON 导出 ----------
        // 每条消息一条记录，content 为 Markdown 文本（保留代码块 / 表格 / 公式），
        // reasoning 单独成字段 —— 消费方不必再靠分隔符或前缀去拆内容。
        const JSON_SCHEMA = 'deepseektool.export.v1';
        function reasoningMarkdown(src) {
            if (!src || !src.reasoningHTML) return '';
            const box = document.createElement('div');
            box.innerHTML = src.reasoningHTML;
            normalizeContent(document, box, {});
            return toMarkdown(box) || '';
        }
        function buildJson(opts) {
            const o = opts && typeof opts === 'object' ? opts : {};
            const includeReasoning = o.includeReasoning === true;
            const sel = o.selectedKeys instanceof Set ? o.selectedKeys : null;

            const { keys, pending } = collectRecords();
            if (!keys.length) return { ok: false, error: '未找到对话消息，请确认已打开一个对话。' };
            const list = sel ? keys.filter(k => sel.has(k)) : keys;
            if (!list.length) return { ok: false, error: '没有选中的消息。' };

            const messages = [];
            let reasoningFound = 0;
            list.forEach(k => {
                const rec = getRecord(k);
                if (!rec) return;
                const wrap = wrapFromSource(rec.role, rec.src, { includeReasoning: false });
                if (!wrap) return;
                const content = toMarkdown(wrap);
                if (!content) return;
                const item = { index: messages.length, role: rec.role, content };
                if (rec.role === 'assistant' && includeReasoning) {
                    const reasoning = reasoningMarkdown(rec.src);
                    if (reasoning) { item.reasoning = reasoning; reasoningFound++; }
                }
                messages.push(item);
            });
            if (!messages.length) return { ok: false, error: '对话内容为空。' };

            const payload = {
                schema: JSON_SCHEMA,
                contentFormat: 'markdown',   // content / reasoning 都是 Markdown 文本，消费方按此解析
                title: resolveTitle(),
                url: String(location.href || ''),
                exportedAt: new Date().toISOString(),
                messageCount: messages.length,
                messages,
            };
            return {
                ok: true,
                text: JSON.stringify(payload, null, 2) + '\n',
                count: messages.length,
                pending,
                reasoningFound,
            };
        }
        function runExport(o, picked) {
            const isJson = !!o && o.format === 'json';
            let r;
            try {
                r = isJson
                    ? buildJson({ includeReasoning: o.includeReasoning, selectedKeys: picked })
                    : buildMarkdown({ includeReasoning: o.includeReasoning, templateId: o.templateId, selectedKeys: picked });
            } catch (e) {
                console.error('[deepseektool] 导出失败：', e);
                showToast('导出失败：' + (e && e.message ? e.message : '未知错误'));
                return false;
            }
            if (!r.ok) { showToast(r.error); return false; }
            if (isJson) {
                download(r.text, buildFilename('json'), 'application/json;charset=utf-8');
                // 把实际生效的选项写进提示 —— 「怎么少了内容」这类疑问必须一眼可见，而不是静默发生
                let jtip = `已导出 ${r.count} 条消息为 JSON`;
                if (o.includeReasoning) {
                    jtip += r.reasoningFound
                        ? '（含思考过程，见 reasoning 字段）'
                        : '；未发现「已思考」内容，需先在页面上展开过才会被导出';
                }
                if (r.pending < 0) jtip += '；对话较长，建议先点「全选」扫描后再导出';
                showToast(jtip, (o.includeReasoning && !r.reasoningFound) || r.pending < 0 ? 5200 : 4200);
                return true;
            }
            download(r.md, buildFilename('md'));
            // 把实际生效的选项写进提示 —— 「怎么少了内容」这类疑问必须一眼可见，而不是静默发生
            let tip = `已导出 ${r.count} 条消息为 Markdown`;
            const extras = [];
            if (o.includeReasoning) extras.push('含思考过程');
            const tplName = templateNameOf(o.templateId);
            if (tplName) extras.push('模板：' + tplName);
            if (extras.length) tip += `（${extras.join(' · ')}）`;
            // 勾了「导出思考过程」但一条都没取到 → 明确告知原因，不要静默无声
            if (o.includeReasoning && !r.reasoningFound) {
                tip += '；未发现「已思考」内容，需先在页面上展开过才会被导出';
            }
            if (r.pending < 0) tip += '；对话较长，建议先点「全选」扫描后再导出';
            showToast(tip, (o.includeReasoning && !r.reasoningFound) || r.pending < 0 ? 5200 : 4200);
            return true;
        }

        return { buildMarkdown, buildJson, runExport };
    }

    function createMdDialog({ CLS }, { orderedKeys, getRecord },
        { TEMPLATE_PLAIN, TEMPLATES, QUESTION_TEMPLATES, templatesFor },
        { extractPreview, previewHtml }) {
        let dialogEl = null;
        let dialogCleanup = null;
        // ---------- 模态框（两步：导出内容 → 内容模板） ----------
        // Markdown 进入模板选择，JSON 直接导出。记忆仅用于预填。
        // 弹窗选项的唯一来源：用户上次勾了「记住我的选择」才生效；否则一律走硬编码默认值。
        // 绝不回落读旧设置键 —— 那会让一个已从设置面板移除的开关继续隐形生效。
        // 默认「导出思考过程 = 开」。
        const DEFAULT_INCLUDE_REASONING = true;
        const ALL_TEMPLATE_IDS = new Set(
            [TEMPLATE_PLAIN.id].concat(TEMPLATES.map(t => t.id), QUESTION_TEMPLATES.map(t => t.id))
        );
        function currentPrefs() {
            let saved = null;
            try { saved = JSON.parse(GM_getValue(STORAGE_MD_EXPORT_PREFS, '') || 'null'); } catch (e) { saved = null; }
            // 只有用户真的勾过「记住我的选择」才会有落库值；没有就用默认
            const hasSaved = !!saved && typeof saved === 'object';
            const s = hasSaved ? saved : {};
            return {
                includeReasoning: typeof s.includeReasoning === 'boolean' ? s.includeReasoning : DEFAULT_INCLUDE_REASONING,
                templateId: ALL_TEMPLATE_IDS.has(s.templateId) ? s.templateId : TEMPLATE_PLAIN.id,
                remember: s.remember === true,
            };
        }
        function savePrefs(p) {
            try { GM_setValue(STORAGE_MD_EXPORT_PREFS, JSON.stringify(p)); } catch (e) { /* 忽略 */ }
        }
        // 清除记忆 = 清掉「记住我的选择」+ 一并归零 v1 遗留键（否则老用户会一直被隐形开关影响）
        function clearPrefs() {
            try { GM_setValue(STORAGE_MD_EXPORT_PREFS, ''); } catch (e) { /* 忽略 */ }
            LEGACY_MD_KEYS.forEach(k => { try { GM_setValue(k, false); } catch (e) { /* 忽略 */ } });
        }
        function openDialog(selectedKeys, onConfirm) {
            // 从缓存取记录（可能包含已滚出视野的消息）—— 这正是长对话能导全的原因
            const recs = orderedKeys().filter(k => selectedKeys.has(k)).map(k => getRecord(k)).filter(Boolean);
            if (!recs.length) { showToast('请先选择要导出的消息'); return; }
            closeDialog();

            const hasUser = recs.some(r => r.role === 'user');
            const hasAi = recs.some(r => r.role === 'assistant');
            const nUser = recs.filter(r => r.role === 'user').length;
            const nAi = recs.length - nUser;
            const prefs = currentPrefs();
            const tplList = templatesFor(hasUser, hasAi);
            const previewTexts = extractPreview(recs);   // 模板卡缩微预览的素材（最多 2 组问答）

            const modal = document.createElement('div');
            modal.className = CLS.MODAL;
            modal.innerHTML = `
                <div class="${CLS.DIALOG}" role="dialog" aria-modal="true" aria-label="导出对话内容">
                    <div class="ds-md-dlg-header">
                        <h2 class="${CLS.TITLE}">选择导出内容</h2>
                        <button type="button" class="ds-md-dlg-close" aria-label="关闭">✕</button>
                    </div>
                    <div class="ds-md-dlg-body">
                        <div class="ds-md-step ${CLS.STEP_CONTENT}">
                            <p class="${CLS.SUB}">即将导出 ${recs.length} 条消息（提问 ${nUser} 条 · 回答 ${nAi} 条）：</p>
                            <div class="ds-md-field">
                                <div class="ds-md-field-label">导出格式</div>
                                <div class="ds-md-format-options">
                                    <button type="button" class="${CLS.FMT_BTN} is-active" data-format="md"><span>Markdown</span></button>
                                    <button type="button" class="${CLS.FMT_BTN}" data-format="json"><span>JSON</span></button>
                                </div>
                            </div>
                        </div>
                        <div class="ds-md-step ${CLS.STEP_TEMPLATE}" style="display:none">
                            <div class="ds-md-tpl-head">
                                <button type="button" class="${CLS.BACK}">‹ 返回</button>
                                <p class="${CLS.SUB} ds-md-tpl-sub">点击所需模板即可导出：</p>
                            </div>
                            <div class="ds-md-template-options"></div>
                        </div>
                    </div>
                    <div class="ds-md-dlg-footer">
                        <div class="ds-md-footer-left">
                            <label class="ds-md-opt"><input type="checkbox" class="ds-md-switch ds-md-chk-reasoning"><span>导出思考过程</span><em class="ds-md-hint">需页面上展开过「已思考」</em></label>
                            <label class="${CLS.REMEMBER}"><input type="checkbox" class="ds-md-chk-remember"><span>记住我的选择，后续不再询问</span></label>
                        </div>
                        <div class="${CLS.ACTIONS}">
                            <button type="button" class="${CLS.CANCEL_DLG}">重新选择</button>
                        </div>
                    </div>
                </div>`;

            const q = (s) => modal.querySelector('.' + s);
            const stepContent = q(CLS.STEP_CONTENT);
            const stepTemplate = q(CLS.STEP_TEMPLATE);
            const titleEl = q(CLS.TITLE);
            const subEl = q(CLS.SUB);
            const tplSub = modal.querySelector('.ds-md-tpl-sub');
            const tplBox = modal.querySelector('.ds-md-template-options');
            const rememberWrap = q(CLS.REMEMBER);
            const rememberChk = modal.querySelector('.ds-md-chk-remember');
            const actions = q(CLS.ACTIONS);
            const reasoningChk = modal.querySelector('.ds-md-chk-reasoning');
            const backBtn = q(CLS.BACK);

            // 预填（来自上次「记住我的选择」）
            reasoningChk.checked = prefs.includeReasoning;
            rememberChk.checked = prefs.remember;

            const readOpts = () => ({
                includeReasoning: !!reasoningChk.checked,
                templateId: null,
            });

            const persist = (templateId) => {
                // 未勾选 = 用户明确表示「这次不要记住」→ 必须把既有记忆清掉。
                // 只做「不写入」会让上一轮的 remember:true 继续生效，下次仍然预填（隐形状态）。
                if (!rememberChk.checked) {
                    try { GM_setValue(STORAGE_MD_EXPORT_PREFS, ''); } catch (e) { /* 忽略 */ }
                    return;
                }
                const o = readOpts();
                savePrefs({ includeReasoning: o.includeReasoning, templateId, remember: true });
            };

            const finish = (templateId) => {
                const o = readOpts();
                o.templateId = templateId;
                o.format = 'md';
                persist(templateId);
                closeDialog();
                onConfirm(o);
            };

            // JSON 是结构化数据，没有「内容模板」这一层 → 点格式即导出，不进步 2。
            // 因此这里**不写偏好**：remember 开关在步 1 是隐藏的，落库等于让看不见的控件改写记忆。
            const finishJson = () => {
                const o = readOpts();
                o.templateId = null;
                o.format = 'json';
                closeDialog();
                onConfirm(o);
            };

            const showContentStep = (animate) => {
                stepContent.style.display = '';
                stepTemplate.style.display = 'none';
                titleEl.textContent = '选择导出内容';
                subEl.textContent = `即将导出 ${recs.length} 条消息（提问 ${nUser} 条 · 回答 ${nAi} 条）：`;
                actions.hidden = false;
                rememberWrap.hidden = true;    // 步 1 还没选模板，无可记住的内容
                modal.querySelector('.' + CLS.DIALOG).classList.remove('is-template-step');
                // 仅「从模板步返回」时播滑入动画（首次打开不播）
                if (animate) {
                    stepContent.classList.add('step-slide-back');
                    requestAnimationFrame(() => stepContent.classList.remove('step-slide-back'));
                }
            };
            const showTemplateStep = () => {
                stepContent.style.display = 'none';
                stepTemplate.style.display = '';
                titleEl.textContent = '选择内容模板';
                if (tplSub) tplSub.textContent = '点击所需模板即可导出：';
                actions.hidden = true;
                rememberWrap.hidden = false;
                modal.querySelector('.' + CLS.DIALOG).classList.add('is-template-step');
                // 模板清单已按选中内容（是否只有提问）确定，与步 1 的选项无关
                renderTemplates();
                stepTemplate.classList.add('step-slide-in');
                requestAnimationFrame(() => stepTemplate.classList.remove('step-slide-in'));
            };

            function renderTemplates() {
                tplBox.innerHTML = '';
                tplList.forEach(t => {
                    const card = document.createElement('button');
                    card.type = 'button';
                    card.className = CLS.TPL_CARD;
                    card.dataset.template = t.id;
                    if (t.id === prefs.templateId) card.classList.add('is-remembered');
                    // 结构：上半 = 132px 缩微预览，下半 = 名称 + 描述
                    const pv = document.createElement('div');
                    pv.className = 'ds-md-pv';
                    pv.innerHTML = previewHtml(t.id, previewTexts);
                    const info = document.createElement('div');
                    info.className = 'ds-md-tpl-info';
                    const nm = document.createElement('span');
                    nm.className = 'ds-md-tpl-name';
                    nm.textContent = t.name;
                    const ds = document.createElement('span');
                    ds.className = 'ds-md-tpl-desc';
                    ds.textContent = t.desc;
                    info.appendChild(nm);
                    info.appendChild(ds);
                    card.appendChild(pv);
                    card.appendChild(info);
                    card.addEventListener('click', () => finish(t.id));
                    tplBox.appendChild(card);
                });
            }

            // 格式卡：Markdown 进步 2 选内容模板；JSON 就地导出
            modal.querySelectorAll('.' + CLS.FMT_BTN).forEach(btn => {
                btn.addEventListener('click', () => {
                    if (btn.dataset.format === 'json') { finishJson(); return; }
                    showTemplateStep();
                });
            });
            backBtn.addEventListener('click', () => showContentStep(true));
            q(CLS.CANCEL_DLG).addEventListener('click', () => { closeDialog(); });   // 回到选择态（不退出）
            modal.querySelector('.ds-md-dlg-close').addEventListener('click', () => { closeDialog(); });
            modal.addEventListener('click', (e) => { if (e.target === modal) closeDialog(); });

            const onKey = (e) => { if (e.key === 'Escape') closeDialog(); };
            document.addEventListener('keydown', onKey);
            dialogCleanup = () => document.removeEventListener('keydown', onKey);

            showContentStep();
            document.body.appendChild(modal);
            dialogEl = modal;
            return true;
        }

        function closeDialog() {
            if (dialogCleanup) { try { dialogCleanup(); } catch (e) { /* 忽略 */ } dialogCleanup = null; }
            if (dialogEl) { try { dialogEl.remove(); } catch (e) { /* 忽略 */ } dialogEl = null; }
        }

        return { openDialog, clearPrefs };
    }

    function createMdSelection({ SEL, CLS }, { resolveAiContent, resolveUserRoot }, records, { openDialog }, { runExport }) {
        const { msgsInDom, stableKeyOf, rememberMessages, orderedKeys, getRecord,
            needsCodeViewSwitch, ensureCodeView } = records;

        // ---------- 右上角提示条（毛玻璃底 + 旋转环） ----------
        let noticeEl = null;
        function showNotice(text) {
            hideNotice();
            noticeEl = document.createElement('div');
            noticeEl.className = 'ds-md-notice';
            noticeEl.innerHTML = '<div class="ds-md-notice-content">' +
                '<span class="ds-md-notice-spinner"><i class="ds-md-notice-ring"></i></span>' +
                '<span class="ds-md-notice-message"></span></div>';
            noticeEl.querySelector('.ds-md-notice-message').textContent = text;
            document.body.appendChild(noticeEl);
        }
        function hideNotice() {
            if (!noticeEl) return;
            const el = noticeEl;
            noticeEl = null;
            try {
                el.classList.add('closing');
                setTimeout(() => { try { el.remove(); } catch (e) { /* 忽略 */ } }, 200);
            } catch (e) { try { el.remove(); } catch (e2) { /* 忽略 */ } }
        }
        const selectedKeys = new Set();      // 选中的**稳定键**（不是元素引用）
        let selectionActive = false;
        let selObserver = null;
        let controlsEl = null;
        let syncTimer = null;
        // ---------- 会话守卫 ----------
        // SPA 切换对话时，消息 DOM 会被整段替换，但本单元的 sourceCache / orderList / selectedKeys
        // 仍是上一段对话的键。若不失效，导出会把两段对话拼在一起（稳定键还可能撞号）。
        // 语义对齐：页面变化 → 清空缓存与选中 → 退出勾选态，并明确告知用户。
        const sessionIdOf = () => {
            const m = String(location.pathname || '').match(/\/s\/([^/]+)/);
            return m ? m[1] : '';
        };
        let selectionSid = '';
        function resetSelectionCache() {
            selectedKeys.clear();
            records.reset();
        }
        function guardSessionChange() {
            if (!selectionActive) return false;
            const sid = sessionIdOf();
            if (sid === selectionSid) return false;
            selectionSid = sid;
            resetSelectionCache();
            stopSelection();
            showToast('检测到对话切换，已退出导出选择');
            return true;
        }


        function attachCheckbox(msgEl, isUser, key) {
            if (!msgEl) return;
            const k = key || stableKeyOf(msgEl);
            let wrap = null, cb = null;
            try { wrap = msgEl.querySelector('.' + CLS.CB_WRAP); } catch (e) { wrap = null; }
            if (wrap) {
                cb = wrap.querySelector('.' + CLS.CB);
                wrap.classList.toggle(CLS.CB_USER, isUser);
                wrap.classList.toggle(CLS.CB_AI, !isUser);
            } else {
                wrap = document.createElement('div');
                wrap.className = CLS.CB_WRAP + ' ' + (isUser ? CLS.CB_USER : CLS.CB_AI);
                cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.className = CLS.CB;
                cb.setAttribute('aria-label', '选择此条消息');
                cb.addEventListener('change', (e) => {
                    e.stopPropagation();
                    // 每次现算键：React 会重建节点，闭包里捕获的旧节点可能已脱离文档
                    const live = stableKeyOf(msgEl);
                    if (e.target.checked) selectedKeys.add(live); else selectedKeys.delete(live);
                    applyHighlight(msgEl, live);
                    updateControls();
                });
                wrap.appendChild(cb);
                // 挂载前确保定位上下文（否则 absolute 复选框会跑到页面左上角）
                if (getComputedStyle(msgEl).position === 'static') msgEl.style.position = 'relative';
                msgEl.appendChild(wrap);
            }
            if (cb) { cb.dataset.mdKey = k; cb.checked = selectedKeys.has(k); }
        }

        function syncCheckboxes() {
            if (!selectionActive) return;       // 已退出勾选态（含会话守卫触发）时不得再注入复选框
            if (guardSessionChange()) return;   // 切换对话后不再往新会话里画上一轮的勾选
            // 同一次遍历复用稳定键与角色，避免非虚拟列表逐条回查整页消息。
            rememberMessages((el, key, isUser) => {
                attachCheckbox(el, isUser, key);
                applyHighlight(el, key, isUser);
            });
        }

        function removeCheckboxes() {
            document.querySelectorAll('.' + CLS.CB_WRAP).forEach(el => {
                try {
                    const msg = el.closest ? el.closest(SEL.MESSAGE) : null;
                    if (msg) msg.style.position = '';
                } catch (e) { /* 忽略 */ }
                el.remove();
            });
            document.querySelectorAll('.' + CLS.SELECTED).forEach(el => {
                el.classList.remove(CLS.SELECTED, CLS.SEL_USER, CLS.SEL_AI);
                el.style.position = '';
            });
        }

        function highlightTarget(msgEl, isUser) {
            if (!msgEl || !isUser) return msgEl;
            try {
                const r = resolveUserRoot(msgEl);
                if (r && r !== msgEl) return r;
            } catch (e) { /* 忽略 */ }
            return msgEl;
        }
        function clearHighlight(msgEl, keep) {
            if (!msgEl || !msgEl.querySelectorAll) return;
            const clear = (n) => {
                if (!n || n === keep) return;
                try { n.classList.remove(CLS.SELECTED, CLS.SEL_USER, CLS.SEL_AI); } catch (e) { /* 忽略 */ }
            };
            clear(msgEl);
            try { msgEl.querySelectorAll('.' + CLS.SELECTED).forEach(clear); } catch (e) { /* 忽略 */ }
        }
        function applyHighlight(msgEl, key, isUser = !resolveAiContent(msgEl)) {
            if (!msgEl) return;
            const on = selectedKeys.has(key);
            try {
                const cb = msgEl.querySelector('.' + CLS.CB);
                if (cb) cb.checked = on;
            } catch (e) { /* 忽略 */ }
            const t = highlightTarget(msgEl, isUser);
            clearHighlight(msgEl, t);
            if (!t) return;
            t.classList.toggle(CLS.SELECTED, on);
            t.classList.remove(CLS.SEL_USER, CLS.SEL_AI);
            if (on) t.classList.add(isUser ? CLS.SEL_USER : CLS.SEL_AI);
        }

        function createControls() {
            const box = document.createElement('div');
            box.className = CLS.CONTROLS;
            const mk = (cls, text, onClick) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = cls;
                b.textContent = text;
                b.addEventListener('click', e => { e.stopPropagation(); onClick(); });
                return b;
            };
            const all = mk(CLS.SELECT_ALL, '全选', () => { void selectAll(); });
            const user = mk(CLS.SELECT_USER, '全选提问', () => { void selectByRole('user'); });
            const ai = mk(CLS.SELECT_AI, '全选AI回答', () => { void selectByRole('assistant'); });
            const exp = mk(CLS.EXPORT_SEL, '导出选中 (0)', () => { void exportSelected(); });
            const cancel = mk(CLS.CANCEL, '取消', () => stopSelection());
            const hint = document.createElement('div');
            hint.className = CLS.HINT;
            hint.textContent = '可手动勾选想要导出的内容';
            const tail = document.createElement('div');
            tail.className = 'ds-md-cancel-wrap';
            tail.appendChild(cancel);
            tail.appendChild(hint);
            box.appendChild(all);
            box.appendChild(user);
            box.appendChild(ai);
            box.appendChild(exp);
            box.appendChild(tail);
            return box;
        }

        let busyCount = 0;   // 进行中的扫描次数（>0 时禁用控制条按钮）
        function updateControls() {
            if (!controlsEl) return;
            const total = orderedKeys().length;
            const n = selectedKeys.size;
            const q = (s) => controlsEl.querySelector('.' + s);
            const expBtn = q(CLS.EXPORT_SEL);
            const allBtn = q(CLS.SELECT_ALL);
            const userBtn = q(CLS.SELECT_USER);
            const aiBtn = q(CLS.SELECT_AI);
            const hint = q(CLS.HINT);
            const busy = busyCount > 0;
            // 文案判据是「页面上有没有可导出的消息」(total)，不是「选没选中」(n)。
            // 用 n 判会让刚进入勾选态的用户看到红字「当前页无对话内容」——而消息明明就在眼前。
            const hasContent = total > 0;
            const complete = records.isComplete();
            if (hint) {
                hint.textContent = hasContent ? '可手动勾选想要导出的内容' : '当前页无对话内容';
                hint.classList.toggle('is-ok', hasContent);   // 有内容 → 灰字提示；无内容 → 红字警告
            }
            [allBtn, userBtn, aiBtn].forEach(b => { if (b) b.disabled = busy || !hasContent; });
            if (expBtn) {
                expBtn.textContent = `导出选中 (${n})`;
                expBtn.disabled = busy || n <= 0;
            }
            // 「取消全选」只在确认已扫描完整时才出现，否则会暗示「已经没有更多消息了」
            if (allBtn) allBtn.textContent = (n > 0 && n === total && complete) ? '取消全选' : '全选';
        }

        // 需要时先扫全对话（虚拟列表下才真正滚动；短对话直接标记完成）
        async function ensureScanned() {
            if (guardSessionChange()) return false;
            if (records.captureIfComplete()) return true;
            busyCount++;
            updateControls();
            try {
                return await records.scanAll(scanning => {
                    if (scanning) showNotice('正在扫描整段对话，请稍候…');
                    else hideNotice();
                    controlsEl?.classList.toggle(CLS.SCANNING, scanning);
                    document.body.classList.toggle(CLS.SCANNING, scanning);
                });
            } catch (e) {
                console.warn('[deepseektool] 扫描对话失败：', e);
                return false;
            } finally {
                busyCount = Math.max(0, busyCount - 1);
                syncCheckboxes();
                updateControls();
            }
        }

        async function selectAll() {
            if (!await ensureScanned()) return;
            const keys = orderedKeys();
            const willSelect = selectedKeys.size < keys.length;
            selectedKeys.clear();
            if (willSelect) keys.forEach(k => selectedKeys.add(k));
            syncCheckboxes();
            updateControls();
        }
        async function selectByRole(role) {
            if (!await ensureScanned()) return;
            selectedKeys.clear();
            orderedKeys().forEach(k => {
                const rec = getRecord(k);
                if (rec && rec.role === role) selectedKeys.add(k);
            });
            syncCheckboxes();
            updateControls();
        }

        function startObserver() {
            stopObserver();
            selObserver = new MutationObserver(muts => {
                let need = false;
                for (const m of muts) {
                    if (m.type !== 'childList' || !m.addedNodes.length) continue;
                    for (const node of m.addedNodes) {
                        if (node.nodeType !== Node.ELEMENT_NODE) continue;
                        // 只认「新增了消息或含消息的子树」；复选框自身注入不会命中 → 不自激
                        if ((node.matches && node.matches(SEL.MESSAGE)) ||
                            (node.querySelector && node.querySelector(SEL.MESSAGE))) { need = true; break; }
                    }
                    if (need) break;
                }
                if (!need) return;
                clearTimeout(syncTimer);
                syncTimer = setTimeout(() => { if (selectionActive) { syncCheckboxes(); updateControls(); } }, 150);
            });
            selObserver.observe(document.body, { childList: true, subtree: true });
        }
        function stopObserver() {
            clearTimeout(syncTimer);
            syncTimer = null;
            if (selObserver) { try { selObserver.disconnect(); } catch (e) { /* 忽略 */ } selObserver = null; }
        }

        function startSelection() {
            if (selectionActive) return true;
            if (!msgsInDom().length) { showToast('当前页无对话内容'); return false; }
            selectionActive = true;
            // 每次进入都是全新会话：清空上轮的键、顺序与快照（避免跨对话残留）
            resetSelectionCache();
            selectionSid = sessionIdOf();
            busyCount = 0;
            document.body.classList.add(CLS.ACTIVE);
            syncCheckboxes();
            controlsEl = createControls();
            document.body.appendChild(controlsEl);
            updateControls();
            startObserver();
            document.addEventListener('keydown', onSelectionKey, true);
            return true;
        }

        function onSelectionKey(e) {
            if (!selectionActive) return;
            if (e.key !== 'Escape') return;
            if (document.querySelector('.' + CLS.MODAL)) return;   // 模态框打开时 Esc 归模态框处理
            e.stopPropagation();
            stopSelection();
        }

        function stopSelection() {
            if (!selectionActive) return;
            selectionActive = false;
            selectedKeys.clear();
            document.body.classList.remove(CLS.ACTIVE, CLS.SCANNING);
            document.removeEventListener('keydown', onSelectionKey, true);
            stopObserver();
            hideNotice();
            removeCheckboxes();
            if (controlsEl) { try { controlsEl.remove(); } catch (e) { /* 忽略 */ } controlsEl = null; }
        }

        async function exportSelected() {
            if (guardSessionChange()) return false;
            if (!selectedKeys.size) { showToast('请先选择要导出的消息'); return false; }
            // 导出前确保已扫全（长对话下窗口外的消息只有扫过才有内容）
            const scanned = await ensureScanned();
            if (!scanned) {
                // 会话切换时 guardSessionChange 已给出提示并清空选择；只有普通扫描失败才补一条。
                if (selectedKeys.size) showToast('扫描未完成，已取消导出');
                return false;
            }
            // 图表态代码块切回代码视图并刷新快照 —— 否则 pre 为空，导出会丢代码
            try {
                if (needsCodeViewSwitch(document)) {
                    showNotice('正在切换代码视图…');
                    await ensureCodeView(document);
                    hideNotice();
                    rememberMessages();
                }
            } catch (e) { hideNotice(); }
            if (!selectedKeys.size) { showToast('请先选择要导出的消息'); return false; }
            return openDialog(selectedKeys, options => {
                // 退出选择会清空选中键，导出使用确认时的快照。
                const snapshot = new Set(selectedKeys);
                stopSelection();
                runExport(options, snapshot);
            });
        }

        // 菜单命令入口：直接进入勾选态
        function beginExportFlow() {
            if (!mdExportEnabled) { showToast('对话导出已关闭，请在「设置 → 对话导出」中开启'); return false; }
            return startSelection();
        }

        return { beginExportFlow, startSelection, stopSelection, exportSelected, isSelecting: () => selectionActive };
    }

    // ==================== 对话导出（Markdown / JSON） ====================
    // 对话 → Markdown / JSON 的完整导出链路。
    //
    // 链路：提取（页面 DOM → 语义 DOM）→ 规范化（公式/代码/列表/表格/噪音）
    //       → 模板装饰 → 规则驱动转换（13 条规则，深度优先）→ 收尾归一 → Blob 下载
    // JSON 走同一条提取与转换管线，只是把结果装进「一条消息一条记录」的结构，不再套模板。
    //
    // 若干刻意的设计取舍：
    //   1. 自有属性统一带 data-ds-md-* 前缀，不与页面既有属性冲突；
    //   2. 只依赖页面自身的 DOM 结构，不依赖任何注入式的运行时状态；
    //   3. 转换引擎为自研规则表，不引入任何第三方 Markdown 库。
    const mdExportUnit = (() => {
        const common = createMdCommon();
        const content = createMdContent(common);
        const converter = createMdConverter(common);
        const templates = createMdTemplates(common);
        const preview = createMdPreview(common, content);
        const records = createMdRecords(common, content);
        const formats = createMdFormats(records, converter, content, templates);
        const dialog = createMdDialog(common, records, templates, preview);
        const selection = createMdSelection(common, content, records, dialog, formats);

        return {
            ...selection,
            clearPrefs: dialog.clearPrefs,
            buildMarkdown: formats.buildMarkdown,
            buildJson: formats.buildJson,
            SEL: common.SEL, ATTR: common.ATTR,
        };
    })();

    runtime.register({
        id: 'markdown',
        onConversationExport({ restart }) {
            if (restart) mdExportUnit.stopSelection();
            mdExportUnit.beginExportFlow();
        },
        onClearConversationExportPrefs() {
            mdExportUnit.clearPrefs();
            showToast('已清除记住的导出偏好');
        },
        onSettingsReset() {
            mdExportUnit.clearPrefs();
            mdExportUnit.stopSelection();
        },
        onSettingsChange(has) {
            if (has(STORAGE_MD_EXPORT_ENABLED) && !mdExportEnabled) mdExportUnit.stopSelection();
        },
        destroy() { if (mdExportUnit.isSelecting()) mdExportUnit.stopSelection(); },
    });

    function createCodeImageSource() {
        // ---------- 语言提取（来自 banner 文案，排除操作按钮文字） ----------
        const OP_LABEL = /^(复制|下载|展开|收起|编辑|运行|预览|导出|copy|download|expand|collapse|edit|run)$/i;
        function extractLang(block) {
            const banner = block.querySelector('.md-code-block-banner-wrap');
            if (!banner) return '';
            for (const sp of banner.querySelectorAll('span')) {
                const s = String(sp.textContent || '').trim();
                if (!s || s.length > 40 || OP_LABEL.test(s)) continue;
                return s.split(/\s+/)[0].toLowerCase();
            }
            return '';
        }

        // ---------- 克隆清洗（绝不改原 DOM） ----------
        function cloneCodeBlockPre(block) {
            if (!block) return null;
            const clone = block.cloneNode(true);
            const stripSvg = (root) => {
                [...root.children].forEach(c => { if (c.tagName && c.tagName.toLowerCase() === 'svg') c.remove(); });
            };
            // 整条 banner（语言标签 + 官网按钮 + 折叠/导出按钮）与装饰 svg 一并剔除
            clone.querySelectorAll('.md-code-block-banner-wrap').forEach(el => el.remove());
            clone.querySelectorAll('.ds-fold-btn, .ds-code-export-btn, .table-internal-buttons').forEach(el => el.remove());
            clone.removeAttribute('data-fold-processed');
            stripSvg(clone);
            const pre = clone.querySelector('pre');
            if (!pre) return null;
            // 清折叠态（仅在克隆体上操作）
            pre.style.maxHeight = '';
            pre.style.overflow = '';
            pre.style.display = '';
            pre.classList.remove('ds-fold-preview', 'ds-fold-hidden');
            pre.style.removeProperty('--ds-fold-limit');
            delete pre.dataset.origMaxHeight;
            delete pre.dataset.origOverflow;
            delete pre.dataset.origDisplay;
            stripSvg(pre);
            return pre;
        }

        return { extractLang, cloneCodeBlockPre };
    }

    function createCodeImageTheme() {
        const MONO_STACK = 'Menlo, Monaco, Consolas, "Cascadia Mono", "Ubuntu Mono", "DejaVu Sans Mono", "Liberation Mono", "JetBrains Mono", "Fira Code", Courier, monospace';

        // 背景预设：渐变 / 纯色 / 透明
        const BG_PRESETS = [
            { id: 'grad-indigo', css: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', label: '靛蓝渐变' },
            { id: 'grad-sunset', css: 'linear-gradient(135deg, #fa709a 0%, #fee140 100%)', label: '日落渐变' },
            { id: 'grad-mint', css: 'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)', label: '薄荷渐变' },
            { id: 'grad-ocean', css: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)', label: '海洋渐变' },
            { id: 'grad-night', css: 'linear-gradient(135deg, #232526 0%, #414345 100%)', label: '深空渐变' },
            { id: 'solid-gray', css: '#e9edf2', label: '浅灰' },
            { id: 'solid-dark', css: '#1e1e24', label: '墨黑' },
            { id: 'transparent', css: 'transparent', label: '透明' },
        ];
        const bgCssOf = (id) => {
            const hit = BG_PRESETS.filter(p => p.id === id)[0];
            return hit ? hit.css : BG_PRESETS[0].css;
        };

        // 浅色 / 深色代码色板。
        // 取值来源：官网真机实测（comment / keyword / function / operator / constant / punctuation）
        // + 标准 One Light / One Dark 对剩余 token 类型的约定。
        // ⚠️ 这份色板只负责「导出底色与页面当前底色**不一致**」的跨主题场景；
        //    底色一致时以 harvestTokenColors() 采到的页面实测色为准（见 buildShotCss）。
        const THEME_LIGHT = {
            name: 'light', bg: '#f3f4f6', text: '#383a42',
            comment: '#a0a1a7', prolog: '#a0a1a7', cdata: '#a0a1a7',
            keyword: '#a626a4', boolean: '#b76b01',
            string: '#50a14f', 'template-string': '#50a14f', 'template-punctuation': '#50a14f',
            'attr-value': '#50a14f', char: '#50a14f', regex: '#50a14f', variable: '#50a14f', inserted: '#50a14f',
            number: '#b76b01', constant: '#b76b01', symbol: '#b76b01', 'attr-name': '#b76b01',
            'class-name': '#b76b01', deleted: '#b76b01',
            tag: '#e45649', selector: '#e45649',
            function: '#4078f2', 'function-variable': '#4078f2', atrule: '#4078f2', operator: '#4078f2',
            property: '#e45649', 'literal-property': '#e45649',
            url: '#0184bc',
            parameter: '#383a42', punctuation: '#383a42',
        };
        const THEME_DARK = {
            name: 'dark', bg: '#282c34', text: '#abb2bf',
            comment: '#5c6370', prolog: '#5c6370', cdata: '#5c6370',
            keyword: '#c678dd',
            string: '#98c379', 'template-string': '#98c379', 'template-punctuation': '#98c379',
            'attr-value': '#98c379', char: '#98c379', regex: '#98c379', variable: '#98c379',
            inserted: '#98c379', selector: '#98c379', builtin: '#98c379',
            number: '#d19a66', constant: '#d19a66', boolean: '#d19a66',
            'attr-name': '#d19a66', 'class-name': '#d19a66', atrule: '#d19a66',
            function: '#61afef', 'function-variable': '#61afef',
            property: '#e06c75', 'literal-property': '#e06c75', tag: '#e06c75', symbol: '#e06c75',
            deleted: '#e06c75', important: '#e06c75',
            operator: '#56b6c2', url: '#56b6c2',
            parameter: '#abb2bf', punctuation: '#abb2bf',
        };

        function resolveTheme(opts) {
            if (opts.theme === 'light') return THEME_LIGHT;
            if (opts.theme === 'dark') return THEME_DARK;
            return isPageDark() ? THEME_DARK : THEME_LIGHT;
        }

        const isPageDark = () => document.body.classList.contains('dark');

        // ---------- 页面实测 token 颜色采集 ----------
        // 为什么需要它：官网高亮色定义在跨域样式表 / CSS-in-JS 里，cssRules 读不到，
        // 自建色板又只能覆盖「我们想得到的」token 类型 —— 实测真机 html 代码块用的是
        // tag / attr-name / attr-value，一度全部落在色板之外，导致 1264/1270 个
        // 本来有颜色的 token 在导出图上掉回纯文字色。
        // 但「当前页面正在渲染的 token」其计算色一定读得到：就地按类名采集，
        // 既不依赖任何外部定义，也能自动覆盖官网后续新增的 token 类型。
        // 仅用于「导出底色 == 页面当前底色」；跨主题时仍走自建色板，否则明暗会串味。
        const TOKEN_CLS_OK = /^[A-Za-z_][\w-]*$/;
        const RESERVED_KEYS = ['name', 'bg', 'text'];
        function harvestTokenColors(root) {
            const map = {};
            if (!root || !root.querySelectorAll) return map;
            root.querySelectorAll('.token').forEach(el => {
                let color;
                String(el.className).split(/\s+/).forEach(c => {
                    if (!c || c === 'token' || RESERVED_KEYS.indexOf(c) >= 0) return;
                    if (!TOKEN_CLS_OK.test(c) || c in map) return;
                    // 同类型 token 只需首个有效颜色，避免每个词都读计算样式。
                    color ??= getComputedStyle(el).color;
                    if (color) map[c] = color;
                });
            });
            return map;
        }

        // ---------- 组装样式（自建，不依赖官网规则） ----------
        // liveColors：由 harvestTokenColors() 在**原 DOM** 上采到的「类名 → 计算色」。
        // 只有「导出底色 == 页面当前底色」时才用它（完全还原官网观感）；
        // 跨主题时忽略，改用自建色板，否则浅色 token 会被搬到深色底上。
        function buildShotCss(opts, theme, liveColors) {
            const palette = Object.assign({}, theme);
            if (liveColors && (theme.name === 'dark') === isPageDark()) {
                Object.keys(liveColors).forEach(k => { palette[k] = liveColors[k]; });
            }
            const tokenRules = Object.keys(palette)
                .filter(k => RESERVED_KEYS.indexOf(k) === -1)
                .map(k => `.ds-shot-root .token.${k}{color:${palette[k]} !important;}`)
                .join('');
            const gutter = opts.lineNumbers ? `
                .ds-shot-root pre{counter-reset:ds-shot-line;}
                .ds-shot-root pre > span{counter-increment:ds-shot-line;}
                .ds-shot-root pre > span::before{
                    content:counter(ds-shot-line);display:inline-block;min-width:2.1em;padding-right:1em;
                    text-align:right;opacity:.4;
                }` : '';
            return `
                *{box-sizing:border-box;}
                html,body{margin:0;padding:0;}
                body{display:inline-block;}
                .ds-shot-root{display:inline-block;}
                .ds-shot-root pre{
                    margin:0;padding:16px;display:block;
                    font-family:${MONO_STACK};
                    font-size:${opts.fontSize}px;line-height:${opts.lineHeight}px;
                    color:${theme.text};background:transparent;
                    white-space:pre;overflow:visible;tab-size:4;
                }
                .ds-shot-root .token{color:${theme.text};}
                ${tokenRules}
                ${gutter}
            `;
        }

        return { BG_PRESETS, bgCssOf, resolveTheme, harvestTokenColors, buildShotCss };
    }

    function createCodeImagePreferences({ resolveTheme }) {
        const DEFAULT_OPTS = {
            bg: 'grad-indigo', window: 'macos', padding: 32, shadow: true,
            fontSize: 13, lineHeight: 22, lineNumbers: false, scale: 2, theme: '',
        };

        // ---------- 样式偏好读写（记住上次选择） ----------
        function loadPrefs() {
            try {
                if (codeImagePrefs) return typeof codeImagePrefs === 'string' ? JSON.parse(codeImagePrefs) : codeImagePrefs;
            } catch (_) { /* 数据损坏则忽略，回落默认 */ }
            return {};
        }
        function savePrefs(p) {
            try { saveSetting(STORAGE_CODE_IMAGE_PREFS, JSON.stringify(p)); } catch (_) { /* 忽略 */ }
        }

        function initialOptions() {
            const opts = Object.assign({}, DEFAULT_OPTS, loadPrefs());
            if (!opts.theme) opts.theme = resolveTheme(opts).name;
            return opts;
        }

        return { initialOptions, savePrefs };
    }

    function createCodeImageRenderer({ cloneCodeBlockPre }, { resolveTheme, harvestTokenColors, buildShotCss, bgCssOf }) {
        // ---------- 组装合成 DOM（背景 / 卡片 / 窗口 chrome / 代码体） ----------
        function buildShotDom(pre, opts, theme) {
            const root = document.createElement('div');
            root.className = 'ds-shot-root';
            root.style.cssText = `display:inline-block;padding:${opts.padding}px;background:${bgCssOf(opts.bg)};`;

            const card = document.createElement('div');
            card.className = 'ds-shot-card';
            // position:relative 是必需的，不是装饰：
            // html2canvas@1.4.1 在分层渲染时，会把「未定位的 inline-block」元素的背景归到
            // 靠后的绘制分组，导致卡片底色排到子元素背景之后 —— 卡片底色会把 macOS 三点
            // 整块反盖掉（实测红点像素 424 → 0），且与代码长短无关。
            // 让卡片成为定位元素即可把它归入 positioned 分组，保证「先卡片底色、后子元素」，
            // 同时不改变任何布局与尺寸（实测节点盒与画布尺寸与修复前逐像素一致）。
            card.style.cssText = 'display:inline-block;min-width:300px;border-radius:12px;overflow:hidden;position:relative;'
                + `background:${theme.bg};`
                + (opts.shadow ? 'box-shadow:0 14px 36px rgba(0,0,0,.30),0 3px 10px rgba(0,0,0,.18);' : '');

            if (opts.window === 'macos') {
                const bar = document.createElement('div');
                bar.className = 'ds-shot-bar';
                bar.style.cssText = 'display:flex;align-items:center;gap:8px;padding:12px 16px;';
                ['#ff5f57', '#febc2e', '#28c840'].forEach(c => {
                    const dot = document.createElement('span');
                    dot.style.cssText = `width:12px;height:12px;border-radius:50%;display:block;background:${c};`;
                    bar.appendChild(dot);
                });
                card.appendChild(bar);
            }

            const body = document.createElement('div');
            body.className = 'ds-shot-body';
            body.appendChild(pre);
            card.appendChild(body);
            root.appendChild(card);
            return root;
        }

        // 预览和 PNG 使用同一份构造逻辑。先从页面读取高亮颜色，再操作副本。
        function buildShot(preEl, opts) {
            const block = preEl.closest('.md-code-block') || preEl;
            // 采色必须发生在**原 DOM** 上：克隆体已脱离文档，getComputedStyle 取不到值
            const liveColors = harvestTokenColors(block);
            const cleanPre = cloneCodeBlockPre(block);
            if (!cleanPre) throw new Error('未找到代码内容');
            const theme = resolveTheme(opts);
            const css = buildShotCss(opts, theme, liveColors);
            const dom = buildShotDom(cleanPre, opts, theme);
            return { css, dom };
        }

        // ---------- 渲染为 canvas（离屏 iframe 隔离，复用既有表格导出手法） ----------
        async function renderToCanvas(preEl, opts) {
            if (!window.html2canvas) throw new Error('html2canvas 未加载');
            const { css, dom } = buildShot(preEl, opts);
            const iframe = document.createElement('iframe');
            iframe.style.cssText = 'position:fixed;left:-99999px;top:0;width:1400px;height:900px;border:0;';
            iframe.srcdoc = '<!DOCTYPE html><html><head></head><body></body></html>';
            try {
                await new Promise((resolve, reject) => {
                    const timer = setTimeout(() => reject(new Error('渲染环境加载超时')), 2000);
                    iframe.onload = () => { clearTimeout(timer); resolve(); };
                    document.body.appendChild(iframe);
                });
                // 直接转移已净化的克隆树，不再将长代码序列化后重新解析。
                const doc = iframe.contentDocument;
                const style = doc.createElement('style');
                style.textContent = css;
                doc.head.appendChild(style);
                const node = doc.body.appendChild(dom);
                return await window.html2canvas(node, { scale: exportScale(node, opts.scale), backgroundColor: null, logging: false });
            } finally {
                iframe.remove();
            }
        }

        return { buildShot, renderToCanvas };
    }

    function createCodeImagePreview(host, preEl, opts, { buildShot }, { savePrefs }) {
        let timer = null;
        let frame = null;

        function renderPreview() {
            const { dom, css } = buildShot(preEl, opts);
            const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
            shadow.innerHTML = '';
            const style = document.createElement('style');
            style.textContent = css;
            const wrap = document.createElement('div');
            wrap.style.cssText = 'display:inline-block;overflow:hidden;';
            wrap.appendChild(dom);
            shadow.appendChild(style);
            shadow.appendChild(wrap);
            if (frame !== null) cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                const availW = Math.max(120, host.clientWidth - 36);
                const w = dom.offsetWidth || 1;
                const k = Math.min(1, availW / w);
                dom.style.transformOrigin = 'top left';
                dom.style.transform = `scale(${k})`;
                wrap.style.width = Math.round(w * k) + 'px';
                wrap.style.height = Math.round((dom.offsetHeight || 1) * k) + 'px';
            });
        }

        function refresh() {
            clearTimeout(timer);
            timer = setTimeout(() => {
                try {
                    renderPreview();
                    savePrefs(opts);
                } catch (err) {
                    console.error('[代码导图] 预览失败:', err);
                }
            }, 30);
        }

        function destroy() {
            clearTimeout(timer);
            if (frame !== null) cancelAnimationFrame(frame);
            host.shadowRoot?.replaceChildren();
        }

        return { refresh, destroy };
    }

    function buildCodeImageControls(options, opts, BG_PRESETS, refreshPreview) {
        // ----- 选项控件辅助 -----
        const field = (labelText, controlEl, wide) => {
            const f = document.createElement('div');
            f.className = 'ds-ci-field' + (wide ? ' is-wide' : '');
            const l = document.createElement('div');
            l.className = 'ds-ci-label';
            l.textContent = labelText;
            f.appendChild(l);
            f.appendChild(controlEl);
            return f;
        };
        const seg = (items, current, onPick) => {
            const wrap = document.createElement('div');
            wrap.className = 'ds-ci-seg';
            items.forEach(it => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'ds-ci-seg-btn' + (it.value === current ? ' is-active' : '');
                b.textContent = it.label;
                b.addEventListener('click', () => {
                    wrap.querySelectorAll('.ds-ci-seg-btn').forEach(x => x.classList.remove('is-active'));
                    b.classList.add('is-active');
                    onPick(it.value);
                });
                wrap.appendChild(b);
            });
            return wrap;
        };
        const slider = (min, max, step, value, unit, onInput) => {
            const wrap = document.createElement('div');
            wrap.className = 'ds-ci-range';
            const input = document.createElement('input');
            input.type = 'range';
            input.min = min; input.max = max; input.step = step; input.value = value;
            const val = document.createElement('span');
            val.className = 'ds-ci-range-val';
            val.textContent = value + (unit || '');
            input.addEventListener('input', () => { val.textContent = input.value + (unit || ''); onInput(Number(input.value)); });
            wrap.appendChild(input);
            wrap.appendChild(val);
            return wrap;
        };
        const toggle = (labelText, checked, onChange) => {
            const l = document.createElement('label');
            l.className = 'ds-ci-switch';
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.checked = !!checked;
            input.addEventListener('change', () => onChange(input.checked));
            const s = document.createElement('span');
            s.textContent = labelText;
            l.appendChild(input);
            l.appendChild(s);
            return l;
        };

        // ----- 选项（8 项） -----
        // 1) 背景（色板，整行）
        const swRow = document.createElement('div');
        swRow.className = 'ds-ci-sw-row';
        BG_PRESETS.forEach(p => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ds-ci-sw' + (p.id === opts.bg ? ' is-active' : '') + (p.id === 'transparent' ? ' is-transparent' : '');
            b.title = p.label;
            b.setAttribute('aria-label', '背景：' + p.label);
            if (p.id !== 'transparent') b.style.background = p.css;
            b.addEventListener('click', () => {
                swRow.querySelectorAll('.ds-ci-sw').forEach(x => x.classList.remove('is-active'));
                b.classList.add('is-active');
                opts.bg = p.id;
                refreshPreview();
            });
            swRow.appendChild(b);
        });
        options.appendChild(field('背景', swRow, true));
        // 2) 窗口样式 / 8) 底色
        options.appendChild(field('窗口样式', seg(
            [{ value: 'macos', label: 'macOS 三点' }, { value: 'none', label: '无框' }],
            opts.window, v => { opts.window = v; refreshPreview(); }
        )));
        options.appendChild(field('代码底色', seg(
            [{ value: 'light', label: '浅色底' }, { value: 'dark', label: '深色底' }],
            opts.theme, v => { opts.theme = v; refreshPreview(); }
        )));
        // 3) 内边距 / 5) 字号
        options.appendChild(field('内边距', slider(16, 80, 2, opts.padding, 'px', v => { opts.padding = v; refreshPreview(); })));
        options.appendChild(field('字号', slider(12, 18, 1, opts.fontSize, 'px', v => { opts.fontSize = v; refreshPreview(); })));
        // 行高 / 7) 导出倍率
        options.appendChild(field('行高', slider(16, 30, 1, opts.lineHeight, 'px', v => { opts.lineHeight = v; refreshPreview(); })));
        options.appendChild(field('导出倍率', seg(
            [{ value: 1, label: '1x' }, { value: 2, label: '2x' }, { value: 3, label: '3x' }],
            opts.scale, v => { opts.scale = v; refreshPreview(); }
        )));
        // 4) 投影 / 6) 行号
        const toggles = document.createElement('div');
        toggles.className = 'ds-ci-toggles';
        toggles.appendChild(toggle('投影', opts.shadow, v => { opts.shadow = v; refreshPreview(); }));
        toggles.appendChild(toggle('行号', opts.lineNumbers, v => { opts.lineNumbers = v; refreshPreview(); }));
        options.appendChild(field('其他', toggles, true));
    }

    function createCodeImageOutput({ renderToCanvas }) {
        // ---------- 输出 ----------
        const canCopyImage = () => !!(navigator.clipboard && navigator.clipboard.write && window.ClipboardItem);
        function copyBlob(blob) {
            return navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
        }
        function makeFilename(lang) {
            const d = new Date();
            const p = (n) => String(n).padStart(2, '0');
            const ts = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
            return `code-${lang || 'snippet'}-${ts}.png`;
        }

        async function exportImage(preEl, opts, lang, mode) {
            const canvas = await renderToCanvas(preEl, opts);
            const blob = await canvasToBlob(canvas);
            if (!blob) throw new Error('无法生成图片数据');
            if (mode === 'copy') {
                await copyBlob(blob);
                showToast('图片已复制到剪贴板');
            } else {
                downloadBlob(blob, makeFilename(lang));
                showToast('图片已下载');
            }
        }

        return { canCopyImage, exportImage };
    }

    function createCodeImageDialog({ extractLang }, { BG_PRESETS }, preferences, renderer, { canCopyImage, exportImage }) {
        // ---------- 弹窗 ----------
        let _activeModal = null;

        function closeDialog() {
            if (_activeModal) {
                _activeModal.preview.destroy();
                _activeModal.modal.remove();
                _activeModal = null;
            }
            document.removeEventListener('keydown', onDialogKeydown, true);
        }
        function onDialogKeydown(e) {
            if (e.key === 'Escape') { e.stopPropagation(); closeDialog(); }
        }

        function openDialog(preEl) {
            if (!codeExportEnabled) { showToast('代码块导出已关闭，请在「设置 → 代码块」中开启'); return; }
            const block = preEl.closest('.md-code-block');
            if (!block) return;
            closeDialog();

            const lang = extractLang(block);
            const opts = preferences.initialOptions();
            const modal = document.createElement('div');
            modal.className = 'ds-ci-modal';
            const dialog = document.createElement('div');
            dialog.className = 'ds-ci-dialog';

            // ----- 头部 -----
            const header = document.createElement('div');
            header.className = 'ds-ci-header';
            const title = document.createElement('h3');
            title.className = 'ds-ci-title';
            title.textContent = '导出代码为图片';
            const closeBtn = document.createElement('button');
            closeBtn.type = 'button';
            closeBtn.className = 'ds-ci-close';
            closeBtn.setAttribute('aria-label', '关闭');
            closeBtn.textContent = '✕';
            closeBtn.addEventListener('click', closeDialog);
            header.appendChild(title);
            header.appendChild(closeBtn);

            // ----- 主体 -----
            const body = document.createElement('div');
            body.className = 'ds-ci-body';
            const previewWrap = document.createElement('div');
            previewWrap.className = 'ds-ci-preview-wrap';
            body.appendChild(previewWrap);

            const options = document.createElement('div');
            options.className = 'ds-ci-options';
            body.appendChild(options);

            // ----- 页脚 -----
            const footer = document.createElement('div');
            footer.className = 'ds-ci-footer';
            const copyBtn = document.createElement('button');
            copyBtn.type = 'button';
            copyBtn.className = 'ds-ci-btn';
            copyBtn.textContent = '复制图片';
            const dlBtn = document.createElement('button');
            dlBtn.type = 'button';
            dlBtn.className = 'ds-ci-btn primary';
            dlBtn.textContent = '下载 PNG';
            footer.appendChild(copyBtn);
            footer.appendChild(dlBtn);

            dialog.appendChild(header);
            dialog.appendChild(body);
            dialog.appendChild(footer);
            modal.appendChild(dialog);

            const preview = createCodeImagePreview(previewWrap, preEl, opts, renderer, preferences);
            buildCodeImageControls(options, opts, BG_PRESETS, preview.refresh);

            // ----- 导出动作 -----
            let _busy = false;
            async function runExport(mode) {
                if (_busy) return;
                _busy = true;
                copyBtn.disabled = true;
                dlBtn.disabled = true;
                const oldText = dlBtn.textContent;
                dlBtn.textContent = '生成中…';
                try {
                    await exportImage(preEl, opts, lang, mode);
                    if (_activeModal?.modal === modal) closeDialog();
                } catch (err) {
                    console.error('[代码导图] 导出失败:', err);
                    showToast('导出失败：' + ((err && err.message) || '未知错误'));
                } finally {
                    _busy = false;
                    copyBtn.disabled = !canCopyImage();
                    dlBtn.disabled = false;
                    dlBtn.textContent = oldText;
                }
            }
            dlBtn.addEventListener('click', () => runExport('download'));
            copyBtn.addEventListener('click', () => runExport('copy'));
            if (!canCopyImage()) { copyBtn.disabled = true; copyBtn.title = '当前环境不支持复制图片'; }

            document.body.appendChild(modal);
            _activeModal = { modal, preview };
            modal.addEventListener('click', (e) => { if (e.target === modal) closeDialog(); });
            document.addEventListener('keydown', onDialogKeydown, true);
            preview.refresh();
        }

        return { open: openDialog };
    }

    // ==================== 代码块导出为图片 ====================
    // 把单个代码块渲染成「窗口卡片」样式的图片：背景 + 窗口 chrome + 代码体（可选行号）。
    //
    // 关键设计（依据真实页面实测，见 .workbuddy/research/code-export-image-trace.md）：
    //   1. 官网高亮是 Prism token class（无内联色）→「浅色底 / 深色底」通过注入 CSS 覆盖实现；
    //   2. 官网 .token / .md-code-block 规则读不到 cssRules → 必须自建完整样式与 token 色板；
    //   3. 折叠态只是 max-height/overflow 的视觉裁剪，内容完整留在 DOM → 克隆后清样式即可拿全文，
    //      **绝不在原 DOM 上改动**（与表格导出同一条「克隆 + 隔离」原则）；
    //   4. 官网 pre 计算样式为 white-space:pre-wrap，但实测最宽行 829px < 内容宽 858px、未触发折行；
    //      导出统一强制 white-space:pre（不折行，卡片按最长行自适应宽），逻辑行 = 视觉行，行号 counter 1:1；
    //   5. 复用既有 html2canvas（@require）与「离屏 iframe 隔离」渲染手法，零新增依赖 / 零新增权限。
    const codeImageUnit = (() => {
        const source = createCodeImageSource();
        const theme = createCodeImageTheme();
        const preferences = createCodeImagePreferences(theme);
        const renderer = createCodeImageRenderer(source, theme);
        const output = createCodeImageOutput(renderer);
        return createCodeImageDialog(source, theme, preferences, renderer, output);
    })();

    runtime.register({
        id: 'code-image',
        onCodeImageExport: codeImageUnit.open,
    });

    // 输入区定位与尺寸监听由各功能共享。
    const composer = (() => {
        let frame = 0;
        // 取最靠底部、面积最大的可见输入框作为定锚点（排除面板 / 弹窗内的输入控件）
        const COMPOSER_SELECTOR = 'textarea, [contenteditable="true"], [role="textbox"]';
        let composerInput = null;
        let composerResize = null;
        function findComposerInput() {
            if (composerInput?.isConnected && composerInput.getClientRects().length) return composerInput;
            const nodes = document.querySelectorAll(COMPOSER_SELECTOR);
            let best = null;
            let bestScore = -Infinity;
            for (let i = 0; i < nodes.length; i++) {
                const node = nodes[i];
                if (node.closest('#ds-control-panel-overlay, #ds-settings-fab, .ds-md-modal')) continue;
                const rect = node.getBoundingClientRect();
                if (rect.width < 80 || rect.height < 20) continue;
                if (rect.bottom <= 0 || rect.top >= window.innerHeight) continue;
                const style = window.getComputedStyle(node);
                if (!style || style.display === 'none' || style.visibility === 'hidden') continue;
                const score = (rect.bottom > window.innerHeight * 0.6 ? 10000 : 0)
                    + rect.bottom + Math.min(rect.width * rect.height, 100000) / 1000;
                if (score > bestScore) { bestScore = score; best = node; }
            }
            return best;
        }

        // 从输入框向上找到含操作按钮的输入区外壳（发送 / 深度思考等按钮所在容器）
        function findComposerContainer(input) {
            const inputRect = input.getBoundingClientRect();
            let el = input.parentElement;
            for (let depth = 0; el && el !== document.body && depth < 12; depth++, el = el.parentElement) {
                const rect = el.getBoundingClientRect();
                if (rect.height > window.innerHeight * 0.75) break;
                if (rect.width + 1 < inputRect.width) continue;
                if (el.querySelector('button, [role="button"]')) return el;
            }
            return input;
        }

        function locate() {
            const input = findComposerInput();
            composerInput = input;
            const host = input && findComposerContainer(input);
            return { input, host };
        }

        function update() {
            const { host } = locate();
            if (typeof ResizeObserver !== 'undefined' && host !== composerResize?.host) {
                composerResize?.disconnect();
                composerResize = new ResizeObserver(schedule);
                composerResize.host = host;
                if (host) composerResize.observe(host);
            }
            runtime.dispatch('onComposerResize', host);
        }

        function schedule() {
            if (frame) return;
            frame = requestAnimationFrame(() => {
                frame = 0;
                update();
            });
        }

        runtime.register({
            id: 'composer',
            init(signal) {
                schedule();
                window.addEventListener('resize', schedule, { signal });
                window.visualViewport?.addEventListener('resize', schedule, { signal });
            },
            onPanelVisibilityChange(open) {
                if (!open) schedule();
            },
            onMutation({ added }) {
                if ((composerInput && !composerInput.isConnected) || added.some(node =>
                    node.matches(COMPOSER_SELECTOR) || (node.childElementCount && node.querySelector(COMPOSER_SELECTOR)))) {
                    composerInput = null;
                    schedule();
                }
            },
            destroy() {
                composerResize?.disconnect();
                composerResize = composerInput = null;
                cancelAnimationFrame(frame);
                frame = 0;
            },
        });
        return { locate };
    })();

    // ==================== 页面内设置入口（右下角悬浮按钮） ====================
    // 位置与常见悬浮设置按钮一致：right 48 / bottom 25、38×38。
    // 宽屏时按钮落在输入区右侧留白内；窄屏（输入区接近全宽）与输入区相交时自动移到其上方，
    // 避免盖住发送按钮。入口与油猴菜单、扩展弹窗并列，互为补充。
    const SETTINGS_FAB_SIZE = 38;
    const SETTINGS_FAB_RIGHT = 48;
    const SETTINGS_FAB_BOTTOM = 25;
    let _settingsFabSig = '';

    function positionSettingsFab(host) {
        const fab = document.getElementById('ds-settings-fab');
        if (!fab || fab.hidden) return;
        const rect = host?.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const sig = rect
            ? [vw, vh, Math.round(rect.left), Math.round(rect.top), Math.round(rect.right), Math.round(rect.bottom)].join(':')
            : [vw, vh, 'none'].join(':');
        if (sig === _settingsFabSig) return;   // 位置未变：避免流式渲染期间反复写内联样式
        _settingsFabSig = sig;
        if (!rect) {
            fab.style.removeProperty('right');
            fab.style.removeProperty('bottom');
            return;
        }
        const fabLeft = vw - SETTINGS_FAB_RIGHT - SETTINGS_FAB_SIZE;
        const fabTop = vh - SETTINGS_FAB_BOTTOM - SETTINGS_FAB_SIZE;
        const gap = 8;
        const overlaps = fabLeft < rect.right + gap && fabLeft + SETTINGS_FAB_SIZE > rect.left - gap
            && fabTop < rect.bottom + gap && fabTop + SETTINGS_FAB_SIZE > rect.top - gap;
        if (!overlaps) {
            // 默认位置（CSS 里的默认同位坐标）
            fab.style.removeProperty('right');
            fab.style.removeProperty('bottom');
            return;
        }
        // 与输入区相交：贴到输入区上方，右缘对齐输入区
        fab.style.right = Math.max(12, Math.round(vw - rect.right)) + 'px';
        fab.style.bottom = Math.max(12, Math.round(vh - rect.top + 12)) + 'px';
    }

    function ensureSettingsFab() {
        if (!document.body) return;
        if (document.getElementById('ds-settings-fab')) return;
        const fab = document.createElement('button');
        fab.id = 'ds-settings-fab';
        fab.className = 'ds-settings-fab';
        fab.type = 'button';
        fab.dataset.tooltip = '设置';
        fab.setAttribute('aria-label', '设置');
        fab.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">'
            + '<path d="M19.14,12.94c0.04-0.3,0.06-0.61,0.06-0.94c0-0.32-0.02-0.64-0.07-0.94l2.03-1.58c0.18-0.14,0.23-0.41,0.12-0.61'
            + ' l-1.92-3.32c-0.12-0.22-0.37-0.29-0.59-0.22l-2.39,0.96c-0.5-0.38-1.03-0.7-1.62-0.94L14.4,2.81c-0.04-0.24-0.24-0.41-0.48-0.41'
            + ' h-3.84c-0.24,0-0.44,0.17-0.48,0.41L9.18,5.18C8.59,5.42,8.06,5.74,7.56,6.12L5.17,5.16C4.95,5.08,4.7,5.15,4.59,5.36L2.67,8.68'
            + ' c-0.11,0.2-0.06,0.47,0.12,0.61l2.03,1.58C4.78,11.36,4.76,11.68,4.76,12s0.02,0.64,0.07,0.94l-2.03,1.58'
            + ' c-0.18,0.14-0.23,0.41-0.12,0.61l1.92,3.32c0.12,0.22,0.37,0.29,0.59,0.22l2.39-0.96c0.5,0.38,1.03,0.7,1.62,0.94l0.43,2.37'
            + ' c0.04,0.24,0.24,0.41,0.48,0.41h3.84c0.24,0,0.44-0.17,0.48-0.41l0.43-2.37c0.59-0.24,1.12-0.56,1.62-0.94l2.39,0.96'
            + ' c0.22,0.08,0.47,0.01,0.59-0.22l1.92-3.32C21.41,13.76,21.36,13.49,21.18,13.35L19.14,12.94z M12,15.6c-1.98,0-3.6-1.62-3.6-3.6'
            + ' s1.62-3.6,3.6-3.6s3.6,1.62,3.6,3.6S13.98,15.6,12,15.6z"></path></svg>';
        fab.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            openControlPanel();
        });
        document.body.appendChild(fab);
    }

    runtime.register({
        id: 'launcher',
        init: ensureSettingsFab,
        onComposerResize: positionSettingsFab,
        onPanelVisibilityChange(open) {
            const fab = document.getElementById('ds-settings-fab');
            if (fab) fab.hidden = open;
        },
        destroy() { _settingsFabSig = ''; },
    });

    // PR #2：发送图标自校准。空闲时不轮询；仅生成中或有页面更新时采样。
    const replyReminder = (() => {
        let timer, route, idleIcon, running, idleTicks, lastGrowth, burstStart, tail, length;
        function reset() {
            clearTimeout(timer);
            timer = null;
            route = location.pathname;
            idleIcon = '';
            running = false;
            idleTicks = lastGrowth = burstStart = 0;
            tail = null;
            length = 0;
        }
        function schedule() {
            if (!notifyOnDone || timer != null) return;
            timer = setTimeout(() => {
                timer = null;
                try { sample(); }
                catch (error) { reset(); console.error('[DS Toolbox] 回复状态检测失败', error); }
            }, 250);
        }
        function finish() {
            running = false;
            idleTicks = lastGrowth = burstStart = 0;
            if (!document.hidden) return;
            // 不传输消息内容、会话地址或标题。扩展的可选权限由弹窗申请。
            if (IS_EXTENSION_INSTANCE) {
                chrome.runtime.sendMessage({ type: 'ds-reply-done' }).catch(error => console.warn('[DS Toolbox] 通知未发送', error));
            } else if (typeof GM_notification === 'function') {
                GM_notification({ title: 'DeepSeek', text: '回复已完成', timeout: 6000 });
            }
        }
        function sample() {
            if (route !== location.pathname) reset();
            const { input, host } = composer.locate();
            const send = host?.querySelector('[role=button].ds-button--primary');
            const now = Date.now();
            if (send) {
                const icon = send.querySelector('svg path')?.getAttribute('d');
                const disabled = send.classList.contains('ds-button--disabled') || send.getAttribute('aria-disabled') === 'true';
                const empty = !String(input.value ?? input.textContent).trim();
                if (!idleIcon && icon && (disabled || (!empty && !running))) idleIcon = icon;
                const busy = !disabled && (idleIcon && icon ? icon !== idleIcon : empty);
                if (busy) {
                    running = true;
                    idleTicks = 0;
                    lastGrowth = now;
                } else if (running && ++idleTicks >= 2) finish();
            } else {
                // 没有发送按钮时，只采信同一消息持续增长，避免虚拟列表换页误报。
                idleTicks = 0;
                const messages = document.querySelectorAll('.ds-message');
                const node = messages[messages.length - 1];
                const size = node?.textContent.length || 0;
                if (node && node === tail && size > length) {
                    if (!burstStart || now - lastGrowth > 1200) burstStart = now;
                    lastGrowth = now;
                    if (now - burstStart >= 5000) running = true;
                } else if (node !== tail) burstStart = 0;
                tail = node;
                length = size;
                if (running && now - lastGrowth >= 8000) finish();
            }
            if (running) schedule();
        }
        return { reset, schedule };
    })();
    runtime.register({
        id: 'reply-reminder',
        init() { replyReminder.reset(); replyReminder.schedule(); },
        onSettingsChange(has) {
            if (has(STORAGE_NOTIFY_DONE)) { replyReminder.reset(); replyReminder.schedule(); }
        },
        onMutation: replyReminder.schedule,
        destroy: replyReminder.reset,
    });

    function observeDOM(signal) {
        const observer = new MutationObserver(records => {
            const added = [];
            for (const record of records) {
                if (record.type !== 'childList') continue;
                for (const node of record.addedNodes) {
                    if (node.nodeType === Node.ELEMENT_NODE && node.isConnected) added.push(node);
                }
            }
            runtime.dispatch('onMutation', { records, added });
        });
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
        signal.addEventListener('abort', () => observer.disconnect(), { once: true });
    }

    // 最后接入观察器，避免初始化本身触发增量任务。
    runtime.register({
        id: 'observer',
        init(signal) {
            observeDOM(signal);
            document.addEventListener('ds-storage-error', () => {
                queueMicrotask(() => showToast('设置未保存，请刷新后重试', 5000));
            }, { signal });
            document.addEventListener('ds-storage-changed', syncSettings, { signal });
        },
    });

    function init() {
        runtime.start();
        if (RUNTIME_CONFLICT) {
            setTimeout(() => showToast('检测到扩展版和油猴脚本版同时运行，请只保留一个，避免按钮重复。', 8000), 1200);
        }
        window.addEventListener('pagehide', event => {
            // bfcache 的页面会原样恢复，保留对应的运行状态。
            if (!event.persisted) runtime.stop();
        });
    }

    function dispatchSettings(changed) {
        runtime.dispatch('onSettingsChange', (...keys) => keys.some(key => changed.has(key)));
    }

    // 先更新整批设置，再通知功能，避免在半更新状态下重排页面。
    function saveSettings(entries) {
        const changed = new Set();
        for (const [key, value] of entries) {
            const def = settings.get(key);
            const normalized = normalizeSetting(def, value);
            try {
                GM_setValue(key, normalized);
            } catch {
                // 用户脚本管理器可能同步抛错。已保存的项仍需生效，面板按实际状态重建。
                if (changed.size) dispatchSettings(changed);
                runtime.dispatch('onExternalSettingsChange', new Set([...changed, key]));
                document.dispatchEvent(new CustomEvent('ds-storage-error'));
                return false;
            }
            def.assign(normalized);
            changed.add(key);
        }
        if (changed.size) dispatchSettings(changed);
        return true;
    }

    function saveSetting(key, value) {
        return saveSettings([[key, value]]);
    }

    function resetSettings() {
        if (!saveSettings(Array.from(settings, ([key, def]) => [key, def.fallback]))) return false;
        runtime.dispatch('onSettingsReset');
        return true;
    }

    // ==================== 扩展环境：跨标签设置同步 ====================
    // gm-shim 监听 chrome.storage.onChanged 并派发该事件；userscript 不会触发，监听无副作用。
    function syncSettings(event) {
        const keys = event.detail?.keys;
        if (!Array.isArray(keys)) return;
        const changed = new Set(keys.filter(key => settings.has(key)
            || key === STORAGE_FOLDER_DATA || key === STORAGE_PIN_COLLAPSED));
        if (!changed.size) return;
        loadSettings(changed);
        dispatchSettings(changed);
        runtime.dispatch('onExternalSettingsChange', changed);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
