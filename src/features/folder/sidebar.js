    function createFolderSidebar(store, { folderColor, shadeHex, isDark }) {
        const sessionIdOf = (a) => {
            const m = (a.getAttribute('href') || '').match(/\/s\/([^/?#]+)/);
            return m ? m[1] : null;
        };
        const linkSelector = 'a[href^="/a/chat/s/"]';
        const nativeLinks = () => document.querySelectorAll(linkSelector);
        const nativeNodeFor = sid => Array.from(nativeLinks()).find(a => sessionIdOf(a) === sid);
        const currentSid = () => (location.pathname.match(/\/s\/([^/]+)/) || [])[1] || null;

        /* ---------- 面板定位（挂点沿用 v0.8.1/v0.9.x 稳定方案） ---------- */
        function findNewChatBtn() {
            const texts = ['开启新对话', '新对话', '开始新对话'];
            const span = [...document.querySelectorAll('span')].find((x) => texts.includes(x.textContent.trim()));
            if (span) return span.closest('[class*="ds-button"]') || span.parentElement;
            return [...document.querySelectorAll('button,div,a')].find((x) => texts.includes((x.textContent || '').trim())) || null;
        }
        function findScrollContainer() {
            // 优先：从任意会话链接向上找 overflow:auto/scroll 祖先（列表滚动容器）
            const link = document.querySelector(linkSelector);
            if (link) {
                let el = link.parentElement;
                while (el) {
                    const cs = getComputedStyle(el);
                    if (cs.overflowY === 'auto' || cs.overflowY === 'scroll') return el;
                    el = el.parentElement;
                }
            }
            // 兜底：链接尚未渲染（SPA 加载/导航竞态）时，从「新对话」按钮向上找侧栏根，
            // 再于其后代中定位唯一的滚动容器——避免误插到滚动容器外被钉死在顶部。
            const btn = findNewChatBtn();
            let root = btn;
            while (root && root !== document.body) {
                const s = [...root.querySelectorAll('*')].find((d) => {
                    const cs = getComputedStyle(d);
                    return cs.overflowY === 'auto' || cs.overflowY === 'scroll';
                });
                if (s) return s;
                root = root.parentElement;
            }
            return null;
        }
        /* ---- 「置顶」分组容器定位 ----
           原生结构：[置顶 sticky 头 → 置顶会话容器 → 分隔线]，父级即「置顶」分组容器。
           两个用途：① 面板锚点（插在分组容器之后，避免夹在「置顶」标题与其会话之间）；
           ② 归档隐藏时跳过置顶分组内的行（置顶是显式行为，不能因归档进文件夹而从置顶区消失）。 */
        let pinnedGroupEl = null;
        function findPinnedGroup() {
            if (pinnedGroupEl && pinnedGroupEl.isConnected) return pinnedGroupEl;
            const sc = findScrollContainer();
            if (!sc) return null;
            const head = [...sc.querySelectorAll('div')].find((d) => {
                if ((d.textContent || '').trim() !== '置顶') return false;
                const cs = getComputedStyle(d);
                return cs.position === 'sticky' && d.clientHeight > 0 && d.clientHeight < 60
                    && (d.innerText || '').trim() === '置顶';
            });
            pinnedGroupEl = (head && head.parentElement) ? head.parentElement : null;
            return pinnedGroupEl;
        }

        /* ---- 归档可见性：已收进文件夹的会话从原生历史列表隐藏（避免点它时官方滚回原位） ----
           例外：「置顶」分组内的行不隐藏——置顶是用户的显式行为，若因归档进文件夹就整组消失，
           等于置顶功能被脚本静默废掉（实测：脚本开启时置顶会话容器高度归 0）。 */
        function syncArchiveVisibility(all) {
            const validFolders = new Set(store.folders.map(f => f.id));
            const pg = findPinnedGroup();
            all.forEach((a) => {
                const sid = sessionIdOf(a);
                const isPinned = !!(pg && pg.contains(a));
                if (!isPinned && sid && Object.hasOwn(store.links, sid) && validFolders.has(store.links[sid])) {
                    if (a.style.display !== 'none') { a.style.display = 'none'; a.dataset.dsArchived = '1'; }
                } else if (a.dataset.dsArchived === '1') {
                    a.style.display = ''; delete a.dataset.dsArchived;
                }
            });
        }

        /* ---- 原生「选择对话」（多选）模式互斥 ----
           两者选择态互不相通（原生选择圈只给原生行、文件夹树无任何选择控件），
           多选态下继续展示文件夹树没有意义 → 整区隐藏（display:none），退出后自动恢复。 */
        function syncSelectModeLock() {
            const panel = document.getElementById('dsFolderPanel');
            if (!panel) return;
            const listRoot = (pinnedGroupEl && pinnedGroupEl.isConnected && pinnedGroupEl.parentElement)
                ? pinnedGroupEl.parentElement : findScrollContainer();
            const inSelectMode = !!(listRoot && listRoot.querySelector('.ds-checkbox'));
            panel.classList.toggle('dsSelectModeHidden', inSelectMode);
        }

        /* ---------- 标签 / 标题 ---------- */
        function titleOf(a) {
            const label = a.querySelector('div.c08e6e93') || a;
            const text = Array.from(label.childNodes, n => n.matches?.('.dsTag') ? '' : n.textContent).join('');
            return text.trim() || '未命名对话';
        }
        function refreshTags(links) {
            const dark = isDark();
            const names = new Map(store.folders.map(f => [f.id, f.name]));
            links.forEach((a) => {
                const sid = sessionIdOf(a);
                const fid = store.links[sid] || null;
                const titleEl = a.querySelector('div.c08e6e93');
                if (!titleEl) return;
                const existing = titleEl.querySelector('.dsTag');
                if (names.has(fid)) {
                    const name = names.get(fid) || '';
                    if (existing && existing.textContent === name && existing.dataset.fid === fid
                        && existing.dataset.dark === String(dark)) return;
                    const c = folderColor(fid);
                    const tag = existing || document.createElement('span');
                    tag.className = 'dsTag';
                    tag.textContent = name;
                    tag.dataset.fid = fid;
                    tag.dataset.dark = String(dark);
                    tag.style.background = c + '30';
                    tag.style.color = dark ? c : shadeHex(c, -0.48);
                    if (!existing) titleEl.appendChild(tag);
                } else if (existing) { existing.remove(); }
            });
        }

        function destroy() {
            // 复位归档隐藏：把 syncArchiveVisibility 藏起来的官方会话行全部还原（不越权动原生结构）
            document.querySelectorAll('a[data-ds-archived]').forEach(a => { a.style.display = ''; delete a.dataset.dsArchived; });
            pinnedGroupEl = null;
            document.querySelectorAll('.dsTag').forEach((el) => el.remove());
        }

        return {
            sessionIdOf, linkSelector, nativeLinks, nativeNodeFor, currentSid, titleOf,
            findScrollContainer, findPinnedGroup, syncArchiveVisibility, syncSelectModeLock,
            refreshTags, destroy,
        };
    }
