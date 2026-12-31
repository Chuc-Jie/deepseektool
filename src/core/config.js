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
