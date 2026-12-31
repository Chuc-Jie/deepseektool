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
