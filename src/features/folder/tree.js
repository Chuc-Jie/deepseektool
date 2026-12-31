    function createFolderTree(store, sidebar, { applyTheme }) {
        const { nativeLinks, nativeNodeFor, sessionIdOf, currentSid, titleOf, findScrollContainer,
            findPinnedGroup, syncArchiveVisibility, refreshTags } = sidebar;
        const { isExpanded, toggleExpanded } = store;

        function ensurePanel() {
            applyTheme();
            let panel = document.getElementById('dsFolderPanel');
            if (panel) {
                // 已存在：沿祖先链判断是否已在滚动容器内。面板经「置顶」sticky 行挂入其所在内容包装层
                // （如 _3098d02，overflow:visible），真正的列表 scroller（_6d215eb ds-scroll-area）在其
                // 上方若干层——只查直接父级会误判为"未挂载"，导致每轮 schedule 重挂 + renderFolders 重建
                // .dsList（真实 mutation）→ observer → schedule 的无限刷新循环。
                let inScroller = false;
                let anc = panel.parentElement;
                while (anc && anc !== document.body) {
                    const ov = getComputedStyle(anc).overflowY;
                    if (ov === 'auto' || ov === 'scroll') { inScroller = true; break; }
                    anc = anc.parentElement;
                }
                if (inScroller) {
                    // 位置校验（v4.9.1 修正自愈判据）：仅当面板**挂在正确锚点**时才认作稳态 → 零扫描早退。
                    // 此前判据为「不在「置顶」分组内即稳态」，语义过宽：若面板曾被兜底挂到滚动容器最顶部
                    // （页面早期 sticky「置顶」头尚未渲染时 `findPinnedGroup()` 返回 null 所走的兜底路径），
                    // 该条件恒成立 → 守卫误判稳态、永不复位，导致面板长期卡在错误位置并残留 22px 死空白。
                    // 现改为直接核对锚点：有「置顶」分组时面板须紧跟其后；无分组时须为滚动容器首子节点。
                    const pg = findPinnedGroup();
                    const sc0 = findScrollContainer();
                    const anchored = pg ? (panel.previousElementSibling === pg) : (sc0 && sc0.firstChild === panel);
                    if (anchored) return;   // 位置正确 → 稳态早退（避免每轮 schedule 重挂引发无限刷新循环）
                    // 位置不正确（夹在置顶分组内 / 兜底挂在最顶而分组已出现 / 误插容器外）→ 继续走下方重挂迁移
                }
                // 面板在文档中但不在滚动容器内（误插残留/容器被替换）→ 继续走下方重挂
            }
            const sc = findScrollContainer();
            if (!sc) return;   // 侧栏/滚动容器尚未就绪：暂不挂载，等下次 schedule 重试（避免误插容器外被钉死）
            if (!panel) {
                panel = document.createElement('div');
                panel.id = 'dsFolderPanel';
                panel.innerHTML = `
                <div class="dsfh">
                    <span class="dsHeadTitle" title="${store.collapsed ? '展开全部' : '折叠全部'}" role="button" tabindex="0">
                        <b>文件夹</b><svg class="dsHeadCaret" viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3.5 6 8 10.5 12.5 6"/></svg>
                    </span>
                    <button class="dsNew" title="新建文件夹">＋ 新建</button>
                </div>
                <div class="dsList"></div>`;
                const headTitle = panel.querySelector('.dsHeadTitle');
                const foldAll = () => { store.toggleCollapsed(); setCollapsedUI(); };
                headTitle.addEventListener('click', foldAll);
                headTitle.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); foldAll(); }
                });
                panel.querySelector('.dsNew').addEventListener('click', () => {
                    store.expandPanel();          // 新建时自动展开，方便立即看到新夹
                    setCollapsedUI();                 // 先更新面板，创建成功时一并保存
                    onCreateFolder();
                });
            }
            // 挂入/重挂入滚动容器（若面板此前被误插到别处则自动迁移，修复升级前的残留）
            // 锚点 = 「置顶」分组容器之后：原生是 [置顶 sticky 头 → 置顶会话 → 分隔线]，
            // 若插在 sticky 头之后会夹在「置顶」标题与置顶会话之间，把分组切断。
            const pg = findPinnedGroup();
            if (pg) {
                if (panel.previousElementSibling !== pg) pg.insertAdjacentElement('afterend', panel);
                if (panel.style.paddingTop !== '') panel.style.paddingTop = '';   // 正常位置：对齐原生「分组头→首行」零间距节奏，无需为悬浮按钮预留
            } else {
                if (sc.firstChild !== panel) sc.insertBefore(panel, sc.firstChild);   // 兜底：无置顶分组时插到列表最顶
                if (panel.style.paddingTop !== '22px') panel.style.paddingTop = '22px';         // 顶部让开原生悬浮「多选」按钮带
            }
            setCollapsedUI();   // 挂载后再应用折叠态（原在创建块调用时面板未入 DOM，getElementById 找不到 → no-op，导致刷新后 store.collapsed 不生效）
            return true; // 本轮重新挂载，交给调度器用同一份会话快照渲染
        }

        /* ---- 面板整体折叠态 UI（数据在 store.collapsed；纯 class 由 CSS 控制显示） ---- */
        function setCollapsedUI() {
            const panel = document.getElementById('dsFolderPanel');
            if (!panel) return;
            panel.classList.toggle('collapsed', !!store.collapsed);
            const t = panel.querySelector('.dsHeadTitle');
            if (t) t.title = store.collapsed ? '展开全部' : '折叠全部';
        }

        /* ---------- 树形渲染 ---------- */
        /* 文件夹行图标：折叠 = 空心文件夹；展开 = 打开文件夹（实心） */
        const ICON_FOLDER_CLOSED = "<svg width=\"15\" height=\"15\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linejoin=\"round\"><path d=\"M3.2 6.2A1.7 1.7 0 0 1 4.9 4.5h4.6l2 2.2h7.6a1.7 1.7 0 0 1 1.7 1.7v9.6a1.7 1.7 0 0 1-1.7 1.7H4.9a1.7 1.7 0 0 1-1.7-1.7V6.2Z\"/></svg>";
        const ICON_FOLDER_OPEN = "<svg width=\"15\" height=\"15\" viewBox=\"0 0 48 48\" fill=\"none\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M18.561296999999968 6.675137999999947 C20.10129699999993 6.675137999999947 21.214296999999988 6.655137999999965 22.263296999999966 6.95513799999992 C23.14329699999996 7.195137999999929 23.972296999999912 7.595137999999906 24.708296999999902 8.145137999999974 C25.586296999999945 8.78513799999996 26.2612969999999 9.675137999999947 27.21229699999992 10.885137999999984 L28.316296999999963 12.28513799999996 C28.489296999999965 12.505137999999988 28.578296999999907 12.625137999999993 28.64729699999998 12.695137999999929 C28.653296999999952 12.70513799999992 28.659296999999924 12.71513799999991 28.663296999999943 12.71513799999991 C28.67029699999989 12.71513799999991 28.67829699999993 12.71513799999991 28.68829699999992 12.71513799999991 C28.792296999999962 12.725137999999902 28.93529699999999 12.725137999999902 29.21629699999994 12.725137999999902 H31.78629699999999 C33.304296999999906 12.725137999999902 34.39429699999994 12.71513799999991 35.33429699999999 12.945137999999929 C37.98429699999997 13.605137999999897 40.054296999999906 15.675137999999947 40.71429699999999 18.325137999999924 C40.90429699999993 19.105137999999897 40.9342969999999 19.9751379999999 40.9342969999999 21.105137999999897 C41.88429699999995 22.145137999999974 42.544296999999915 23.44513799999993 42.784296999999924 24.865138 C42.96429699999999 25.885137999999984 42.824297 26.915137999999956 42.574297 28.005137999999874 C42.3142969999999 29.09513800000002 41.89429699999994 30.415137999999956 41.38429699999995 32.055138000000056 C40.604296999999974 34.515137999999865 40.114296999999965 36.155137999999965 39.17429699999991 37.44513799999993 C38.02429699999993 39.03513799999985 36.39429699999994 40.2251379999999 34.534296999999924 40.84513800000002 C33.614296999999965 41.155137999999965 32.62529699999993 41.265137999999865 31.412296999999967 41.305138000000056 C31.322296999999935 41.31513800000005 31.229296999999974 41.32513800000004 31.134296999999947 41.32513800000004 H29.179296999999906 C29.033296999999948 41.32513800000004 28.885296999999923 41.32513800000004 28.73429699999997 41.32513800000004 H19.135296999999923 C18.568296999999916 41.32513800000004 18.03229699999997 41.32513800000004 17.52529699999991 41.32513800000004 C16.134296999999947 41.31513800000005 14.95629699999995 41.29513799999984 13.955296999999973 41.21513799999991 C12.57729699999993 41.10513800000001 11.375296999999932 40.865138 10.266296999999895 40.305138000000056 C8.497297000000003 39.395137999999974 7.060296999999991 37.96513799999991 6.158296999999948 36.19513799999993 C5.593296999999893 35.08513800000003 5.356296999999927 33.88513799999998 5.243296999999984 32.505137999999874 C5.1332969999999705 31.145137999999974 5.134296999999947 29.46513799999991 5.134296999999947 27.365138 V17.675137999999947 C5.134296999999947 16.095137999999906 5.132296999999994 14.805137999999943 5.218296999999893 13.755137999999988 C5.305296999999996 12.685137999999938 5.492296999999894 11.70513799999992 5.9562969999999495 10.795137999999952 C6.680296999999996 9.375137999999993 7.835296999999969 8.225137999999902 9.256296999999904 7.495137999999997 C10.167296999999962 7.035137999999961 11.141296999999895 6.845137999999906 12.211296999999945 6.755137999999988 C13.260296999999923 6.675137999999947 14.554296999999906 6.675137999999947 16.134296999999947 6.675137999999947 H18.561296999999968 z M20.65729699999997 22.325138000000038 C17.73829699999999 22.325138000000038 16.777296999999976 22.35513800000001 16.002297 22.665137999999956 C15.240296999999941 22.96513799999991 14.56729699999994 23.45513799999992 14.04929699999991 24.09513800000002 C13.523296999999957 24.745137999999884 13.204296999999997 25.645137999999974 12.324297000000001 28.435137999999938 C11.695296999999982 30.425137999999947 11.260296999999923 31.805138000000056 11.023296999999957 32.88513799999998 C10.787296999999967 33.95513799999992 10.800297 34.505137999999874 10.89729699999998 34.88513799999998 C11.141296999999895 35.81513800000005 11.73429699999997 36.63513799999998 12.556296999999972 37.145137999999974 C12.884296999999947 37.35513800000001 13.406296999999995 37.525137999999856 14.496296999999913 37.62513799999999 C15.339296999999988 37.70513799999992 16.385296999999923 37.71513799999991 17.76829699999996 37.7251379999999 C18.181296999999972 37.7251379999999 18.622297000000003 37.7251379999999 19.094296999999983 37.7251379999999 H28.96029699999997 C31.627297 37.7251379999999 32.59429699999998 37.69513799999993 33.39429699999994 37.42513799999995 C34.544296999999915 37.04513799999984 35.544296999999915 36.31513800000005 36.26429699999994 35.33513800000003 C36.77429699999993 34.62513799999999 37.09429699999998 33.68513799999994 37.94429699999989 30.9751379999999 C38.48429699999997 29.275137999999856 38.854296999999974 28.10513800000001 39.0642969999999 27.185137999999938 C39.284296999999924 26.275137999999856 39.294296999999915 25.795137999999838 39.23429699999997 25.4751379999999 C39.08429699999999 24.615138 38.64429699999994 23.83513800000003 37.99429699999996 23.265137999999865 C37.98429699999997 23.255137999999874 37.97429699999998 23.245137999999884 37.954297 23.235137999999893 C37.74429699999996 23.045137999999838 37.49429699999996 22.885137999999984 37.23429699999997 22.745137999999884 C36.954297 22.60513800000001 36.49429699999996 22.46513799999991 35.554296999999906 22.395137999999974 C34.614296999999965 22.325138000000038 33.38429699999995 22.325138000000038 31.610296999999946 22.325138000000038 H20.65729699999997 z M16.134296999999947 10.27513799999997 C14.49429699999996 10.27513799999997 13.37329699999998 10.27513799999997 12.504296999999951 10.345137999999906 C11.657296999999971 10.415137999999956 11.210296999999969 10.545137999999952 10.891296999999895 10.70513799999992 C10.148296999999957 11.085137999999915 9.543296999999939 11.685137999999938 9.16429699999992 12.435137999999938 C9.002296999999999 12.755137999999988 8.875296999999932 13.195137999999929 8.806296999999972 14.045137999999952 C8.735296999999946 14.915137999999956 8.73429699999997 16.03513799999996 8.73429699999997 17.675137999999947 V27.84513800000002 C8.7852969999999 27.685137999999938 8.838296999999898 27.515137999999865 8.892296999999985 27.34513800000002 C9.67829699999993 24.865138 10.191296999999963 23.135137999999984 11.257296999999994 21.825138000000038 C12.16429699999992 20.70513799999992 13.340296999999964 19.845137999999906 14.675297 19.315137999999934 C16.24429699999996 18.69513799999993 18.048296999999934 18.7251379999999 20.65729699999997 18.7251379999999 H31.610296999999946 C33.33429699999999 18.7251379999999 34.72429699999998 18.7251379999999 35.83429699999999 18.805137999999943 C36.284296999999924 18.845137999999906 36.73429699999997 18.895137999999974 37.15429699999993 18.9751379999999 C36.75429699999995 17.7251379999999 35.74429699999996 16.76513799999998 34.454297 16.435137999999938 C34.054296999999906 16.335137999999915 33.52429699999993 16.325137999999924 31.78629699999999 16.325137999999924 H28.875296999999932 C28.51529699999992 16.325137999999924 28.103296999999998 16.305137999999943 27.70229699999993 16.19513799999993 C27.278296999999952 16.075137999999924 26.87929699999995 15.875137999999993 26.524296999999933 15.615138000000002 C26.07729699999993 15.295137999999952 25.746296999999913 14.845137999999906 25.485296999999946 14.515137999999979 L24.381296999999904 13.105137999999897 C23.305296999999996 11.735137999999893 22.965296999999964 11.325137999999924 22.576296999999954 11.045137999999952 C22.191296999999963 10.755137999999988 21.757296999999994 10.545137999999952 21.297296999999958 10.415137999999956 C20.833296999999902 10.295137999999952 20.30329699999993 10.27513799999997 18.561296999999968 10.27513799999997 H16.134296999999947 z\" fill=\"currentColor\"/></svg>";

        function renderFolders(links = nativeLinks()) {
            const list = document.querySelector('#dsFolderPanel .dsList');
            if (!list) return;
            syncArchiveVisibility(links);
            const bySession = new Map();
            for (const link of links) bySession.set(sessionIdOf(link), link);
            const byFolder = new Map();
            for (const [sid, fid] of Object.entries(store.links)) {
                if (!byFolder.has(fid)) byFolder.set(fid, []);
                byFolder.get(fid).push(sid);
            }
            list.innerHTML = '';

            const activeSid = currentSid();

            store.folders.forEach((f) => {
                const sids = byFolder.get(f.id) || [];

                // 文件夹树行
                const row = document.createElement('div');
                row.className = 'dsItem';
                row.innerHTML = `
                    <button class="dsCaret" title="${isExpanded(f.id) ? '收起' : '展开'}">${isExpanded(f.id) ? ICON_FOLDER_OPEN : ICON_FOLDER_CLOSED}</button>
                    <span class="dsName"></span>
                    <span class="dsCount">${sids.length}</span>
                    <span class="dsOps">
                        <button data-act="rename">改名</button>
                        <button data-act="del">删除</button>
                    </span>`;
                row.querySelector('.dsName').textContent = f.name;
                row.querySelector('.dsCaret').addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    toggleExpanded(f.id); renderFolders();
                });
                // 点文件夹行（排除箭头与操作钮）：切换展开/折叠
                row.addEventListener('click', (ev) => {
                    if (ev.target.dataset.act) return;
                    if (ev.target.classList.contains('dsCaret')) return;
                    toggleExpanded(f.id); renderFolders();
                });
                row.querySelector('[data-act="rename"]').addEventListener('click', (ev) => { ev.stopPropagation(); onRenameFolder(f); });
                row.querySelector('[data-act="del"]').addEventListener('click', (ev) => { ev.stopPropagation(); onDeleteFolder(f); });
                list.appendChild(row);

                // 展开时：内嵌该文件夹内会话行
                if (sids.length && isExpanded(f.id)) {
                    const wrap = document.createElement('div');
                    wrap.className = 'dsFoldBody';
                    wrap.dataset.folder = f.id;
                    for (const sid of sids) {
                        const native = bySession.get(sid);
                        if (!native) continue;
                        const on = activeSid === sid;
                        const cr = document.createElement('div');
                        cr.className = 'dsConvRow' + (on ? ' on' : '');
                        const bar = document.createElement('span');
                        bar.className = 'dsConvBar';
                        const cvT = document.createElement('span');
                        cvT.className = 'dsConvTitle';
                        cr.appendChild(bar);
                        cr.appendChild(cvT);
                        cvT.textContent = titleOf(native);
                        bindTitleTip(cvT, cvT.textContent);
                        cr.addEventListener('click', () => {
                            // 路由变化与树重绘之间有延迟，不能用渲染时的高亮状态决定是否跳转。
                            if (currentSid() === sid) return;
                            nativeNodeFor(sid)?.click();
                        });
                        const out = document.createElement('button');
                        out.className = 'dsOut';
                        out.textContent = '移出';
                        out.addEventListener('click', (ev) => {
                            ev.stopPropagation();
                            store.move(sid, null); resyncFolders();
                        });
                        cr.appendChild(out);
                        wrap.appendChild(cr);
                    }
                    list.appendChild(wrap);
                }
            });

            if (store.folders.length === 0) {
                const e = document.createElement('div');
                e.className = 'dsEmpty';
                e.textContent = '还没有文件夹，点「+ 新建」';
                list.appendChild(e);
            }
        }

        /* ---------- 自绘标题 tooltip（对齐官网 .ds-tooltip：bg #2c2c2e / #fff / 12px / 4px 8px / radius 10px；仅标题溢出时触发） ---------- */
        let _dsConvTip = null;
        function ensureConvTip() {
            if (_dsConvTip && _dsConvTip.isConnected) return _dsConvTip;
            _dsConvTip = document.createElement('div');
            _dsConvTip.className = 'dsFolderTip';
            document.body.appendChild(_dsConvTip);
            return _dsConvTip;
        }
        function hideConvTip() { if (_dsConvTip) _dsConvTip.style.display = 'none'; }
        function positionConvTip(anchor) {
            const t = ensureConvTip();
            const a = anchor.getBoundingClientRect();
            t.style.display = 'block';
            t.style.left = '0px'; t.style.top = '0px';
            const tw = t.offsetWidth, th = t.offsetHeight;
            let left = a.left + 8;
            if (left + tw > window.innerWidth - 8) left = Math.max(8, window.innerWidth - tw - 12);
            let top = a.bottom + 6;
            if (top + th > window.innerHeight - 8) top = a.top - th - 6;
            t.style.left = left + 'px';
            t.style.top = top + 'px';
        }
        function bindTitleTip(el, fullText) {
            el.addEventListener('mouseenter', () => {
                if (el.scrollWidth > el.clientWidth) {
                    ensureConvTip().textContent = fullText;
                    positionConvTip(el);
                }
            });
            el.addEventListener('mouseleave', hideConvTip);
        }

        /* ---- 树形与标签同步（共用）：数据改动后的重建入口 ---- */
        function resyncFolders() {
            const links = nativeLinks();
            refreshTags(links);
            renderFolders(links);
        }

        /* ---------- 文件夹操作 ---------- */
        function onCreateFolder() {
            const name = prompt('新建文件夹名称：', '新建文件夹');
            if (name === null) return;
            const t = name.trim(); if (!t) return;
            store.create(t); renderFolders();
        }
        function onRenameFolder(f) {
            const name = prompt('重命名文件夹：', f.name);
            if (name === null) return;
            const t = name.trim(); if (!t) return;
            store.rename(f, t); resyncFolders();
        }
        function onDeleteFolder(f) {
            if (!confirm(`删除文件夹「${f.name}」？其中的对话会回到「全部对话」。`)) return;
            store.remove(f.id);
            resyncFolders();
        }

        function destroy() {
            if (_dsConvTip) { _dsConvTip.remove(); _dsConvTip = null; }   // 清掉自绘 tooltip 残留节点
            const panel = document.getElementById('dsFolderPanel'); if (panel) panel.remove();
        }

        return { ensurePanel, renderFolders, resyncFolders, setCollapsedUI, hideConvTip, destroy };
    }
