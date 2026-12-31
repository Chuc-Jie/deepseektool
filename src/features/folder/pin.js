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
