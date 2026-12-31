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
