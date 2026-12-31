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
