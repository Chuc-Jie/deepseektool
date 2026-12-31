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
