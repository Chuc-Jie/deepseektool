    function createFolderStore() {
        /* ==================== 存储（沿用主脚本独立键 v2；v0.9.2 起数据结构含 expanded 展开态） ==================== */
        // 不能把损坏的存储当作首次使用：后续任意一次保存都可能覆盖原分组。
        const emptyData = () => ({ folders: [], links: {}, expanded: {}, collapsed: false });
        const isRecord = value => value && typeof value === 'object' && !Array.isArray(value);
        let saveFrozen = false, warned = false;
        function loadData() {
            try {
                const raw = GM_getValue(STORAGE_FOLDER_DATA, 'null');
                const d = raw == null || raw === '' || raw === 'null' ? emptyData() : JSON.parse(raw);
                if (!Array.isArray(d?.folders) || !d.folders.every(f => typeof f?.id === 'string' && typeof f.name === 'string')
                    || !isRecord(d.links) || !Object.values(d.links).every(id => typeof id === 'string')) {
                    throw new Error('文件夹数据格式错误');
                }
                if (!isRecord(d.expanded)) d.expanded = {};
                if (typeof d.collapsed !== 'boolean') d.collapsed = false;
                saveFrozen = warned = false;   // 跨标签同步重新读到有效数据时恢复保存
                return d;
            } catch {
                saveFrozen = true;
                console.error('[deepseektool] 文件夹数据读取失败，已暂停保存以防覆盖');
                return emptyData();
            }
        }
        let data = loadData();
        function saveData() {
            if (saveFrozen) {
                if (!warned) {
                    warned = true;
                    showToast('文件夹数据读取失败，已暂停保存。请检查存储后刷新，本次改动不会保留。', 5000);
                }
                return;
            }
            GM_setValue(STORAGE_FOLDER_DATA, JSON.stringify(data));
        }
        const genId = () => 'f_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        const isExpanded = (id) => data.expanded[id] !== false;   // 默认展开

        function create(name, sid) {
            const id = genId();
            data.folders.push({ id, name });
            if (sid) data.links[sid] = id;
            saveData();
        }

        function rename(folder, name) {
            folder.name = name;
            saveData();
        }

        function remove(id) {
            data.folders = data.folders.filter(folder => folder.id !== id);
            for (const sid of Object.keys(data.links)) {
                if (data.links[sid] === id) delete data.links[sid];
            }
            delete data.expanded[id];
            saveData();
        }

        function move(sid, id) {
            if (id === null) delete data.links[sid];
            else data.links[sid] = id;
            saveData();
        }

        function toggleExpanded(id) {
            data.expanded[id] = !isExpanded(id);
            saveData();
        }

        return {
            get folders() { return data.folders; },
            get links() { return data.links; },
            get collapsed() { return data.collapsed; },
            reload() { data = loadData(); },
            toggleCollapsed() { data.collapsed = !data.collapsed; saveData(); },
            expandPanel() { data.collapsed = false; },
            isExpanded, toggleExpanded, create, rename, remove, move,
        };
    }
