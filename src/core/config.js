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

    // 设置的内存镜像：启动时与跨标签同步时都由 loadSettings() 统一刷新。
    let foldThreshold = 20;
    let previewLines = 0;
    let enablePreviewLines = false;
    let tableButtonsEnabled = true;
    let tableButtonsAlways = false;
    const STORAGE_THINK_DISPLAY = 'deepseek_think_display_mode';
    const STORAGE_THINK_PREVIEW_HEIGHT = 'deepseek_think_preview_height';
    const STORAGE_THINK_PREVIEW_MIN = 'deepseek_think_preview_min';
    const STORAGE_TABLE_KEEP_CITATIONS = 'deepseek_export_keep_cites';
    const STORAGE_NOTIFY_DONE = 'deepseek_notify_done';
    let thinkDisplayMode = 'legacy';
    let thinkPreviewHeight = 200;
    let thinkPreviewMin = 300;
    let tableKeepCitations = true;
    let notifyOnDone = false;
    let autoCollapseThinking = true;
    let simulateClickThinking = true;
    let tableThemeMode = 'auto';
    let tableHeadAlign = 'auto';
    let tableWidthAlgo = null;
    let tableFill = 'fill';
    let tableOverflow = 'scroll';
    let wideScreen = false;
    let wideScreenWidth = WIDE_WIDTH_DEFAULT;
    let folderManagerEnabled = false;
    let ctrlEnterEnabled = false;
    let pinGroupCollapsible = false;
    let codeBgEnhance = true;
    let codeBgLevel = 'light';
    let tableExportRounded = true;
    let mdExportEnabled = true;
    let mdExportAppendDate = true;
    let codeExportEnabled = true;
    let codeImagePrefs = null;

    // 枚举设置脏值兜底：非法值写回默认值，避免面板下拉显示空白、逻辑走进未定义分支。
    // 写回存储是必要的 —— 只在内存里兜底会让脏值每次启动都重新出现。
    function normalizeEnum(key, value, allowed, fallback) {
        if (allowed.indexOf(value) !== -1) return value;
        GM_setValue(key, fallback);
        return fallback;
    }

    // 宽屏宽度归一：夹到 [840, 1320] 并对齐 20px 网格 —— 滑轨只能落在网格上，
    // 而旧值可能是任意整数（或迁移前的档位 px）。四舍五入而非截断，脏值不会单向漂移。
    function normalizeWideWidth(value) {
        const n = Number(value);
        if (!isFinite(n)) return WIDE_WIDTH_DEFAULT;
        const clamped = Math.min(WIDE_WIDTH_MAX, Math.max(WIDE_WIDTH_MIN, n));
        const steps = Math.round((clamped - WIDE_WIDTH_MIN) / WIDE_WIDTH_STEP);
        return Math.min(WIDE_WIDTH_MAX, WIDE_WIDTH_MIN + steps * WIDE_WIDTH_STEP);
    }

    // 启动读取全部；跨页同步只读取变化键。迁移与校验沿用同一入口。
    const settingReaders = new Map([
        [STORAGE_FOLD_THRESHOLD, key => { foldThreshold = GM_getValue(key, 20); }],
        [STORAGE_PREVIEW_LINES, () => {
            previewLines = GM_getValue(STORAGE_PREVIEW_LINES, 0);
            enablePreviewLines = previewLines > 0;
        }],
        [STORAGE_TABLE_BUTTONS_ENABLED, key => { tableButtonsEnabled = GM_getValue(key, true); }],
        [STORAGE_TABLE_BUTTONS_ALWAYS, key => { tableButtonsAlways = GM_getValue(key, false); }],
        // 保留没有模式键时的旧折叠偏好；兼容 PR 早期使用的 hidden。
        [STORAGE_THINK_DISPLAY, key => {
            const mode = GM_getValue(key, 'legacy');
            thinkDisplayMode = mode === 'hidden' ? 'title'
                : normalizeEnum(key, mode, ['legacy', 'preview', 'title', 'native'], 'legacy');
        }],
        [STORAGE_THINK_PREVIEW_HEIGHT, key => {
            const n = GM_getValue(key, 200);
            thinkPreviewHeight = Number.isFinite(n) ? Math.max(80, Math.min(500, Math.round(n))) : 200;
        }],
        [STORAGE_THINK_PREVIEW_MIN, key => {
            const n = GM_getValue(key, 300);
            thinkPreviewMin = Number.isFinite(n) ? Math.max(0, Math.round(n)) : 300;
        }],
        [STORAGE_TABLE_KEEP_CITATIONS, key => { tableKeepCitations = GM_getValue(key, true) !== false; }],
        [STORAGE_NOTIFY_DONE, key => { notifyOnDone = GM_getValue(key, false) === true; }],
        [STORAGE_AUTO_COLLAPSE_THINKING, key => { autoCollapseThinking = GM_getValue(key, true); }],
        [STORAGE_SIMULATE_CLICK_THINKING, key => { simulateClickThinking = GM_getValue(key, true); }],
        [STORAGE_TABLE_THEME_MODE, key => { tableThemeMode = normalizeEnum(key, GM_getValue(key, 'auto'), ['auto', 'dual'], 'auto'); }],
        [STORAGE_TABLE_HEAD_ALIGN, key => { tableHeadAlign = normalizeEnum(key, GM_getValue(key, 'auto'), ['auto', 'center'], 'auto'); }],
        [STORAGE_TABLE_WIDTH_ALGO, () => {
            tableWidthAlgo = GM_getValue(STORAGE_TABLE_WIDTH_ALGO, null);
            if (tableWidthAlgo !== 'smart' && tableWidthAlgo !== 'equal') {
                tableWidthAlgo = GM_getValue(LEGACY_TABLE_WIDTH_MODE, null) === 'equal' ? 'equal' : 'smart';
                GM_setValue(STORAGE_TABLE_WIDTH_ALGO, tableWidthAlgo);
            }
        }],
        [STORAGE_TABLE_FILL, key => { tableFill = normalizeEnum(key, GM_getValue(key, 'fill'), ['fill', 'compact'], 'fill'); }],
        [STORAGE_TABLE_OVERFLOW, key => { tableOverflow = normalizeEnum(key, GM_getValue(key, 'scroll'), ['scroll', 'squeeze'], 'scroll'); }],
        [STORAGE_WIDE_SCREEN, key => { wideScreen = GM_getValue(key, false); }],
        [STORAGE_WIDE_WIDTH, () => {
            const savedWideWidth = GM_getValue(STORAGE_WIDE_WIDTH, null);
            if (typeof savedWideWidth === 'number' && isFinite(savedWideWidth)) {
                wideScreenWidth = normalizeWideWidth(savedWideWidth);
                if (wideScreenWidth !== savedWideWidth) GM_setValue(STORAGE_WIDE_WIDTH, wideScreenWidth);
            } else {
                wideScreenWidth = normalizeWideWidth(LEGACY_WIDE_LEVEL_PX[GM_getValue(STORAGE_WIDE_LEVEL, '')] || WIDE_WIDTH_DEFAULT);
                GM_setValue(STORAGE_WIDE_WIDTH, wideScreenWidth);
            }
        }],
        [STORAGE_FOLDER_MANAGER, key => { folderManagerEnabled = GM_getValue(key, false); }],
        [STORAGE_CTRL_ENTER, key => { ctrlEnterEnabled = GM_getValue(key, false); }],
        [STORAGE_PIN_COLLAPSIBLE, key => { pinGroupCollapsible = GM_getValue(key, false); }],
        [STORAGE_CODE_BG, key => { codeBgEnhance = GM_getValue(key, true); }],
        [STORAGE_CODE_BG_LEVEL, key => { codeBgLevel = normalizeEnum(key, GM_getValue(key, 'light'), ['light', 'medium', 'strong'], 'light'); }],
        [STORAGE_TABLE_EXPORT_ROUNDED, key => { tableExportRounded = GM_getValue(key, true); }],
        [STORAGE_MD_EXPORT_ENABLED, key => { mdExportEnabled = GM_getValue(key, true); }],
        [STORAGE_MD_EXPORT_APPEND_DATE, key => { mdExportAppendDate = GM_getValue(key, true); }],
        [STORAGE_CODE_EXPORT_ENABLED, key => { codeExportEnabled = GM_getValue(key, true); }],
        [STORAGE_CODE_IMAGE_PREFS, key => { codeImagePrefs = GM_getValue(key, null); }],
    ]);

    function loadSettings(keys = settingReaders.keys()) {
        for (const key of keys) settingReaders.get(key)?.(key);
    }

    loadSettings();
