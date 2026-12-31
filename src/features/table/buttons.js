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
