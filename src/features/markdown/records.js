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
