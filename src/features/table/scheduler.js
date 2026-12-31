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
