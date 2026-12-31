    // ==================== 表格放大层（只读） ====================
    const TABLE_ZOOM_ID = 'ds-table-zoom-overlay';
    const TABLE_ZOOM_BOX_ID = 'ds-table-zoom-box';
    const TABLE_ZOOM_COL_MIN = 80;   // 列宽下限：连它都分不到就不压了，改横向滚动（与「均分 + 最小宽度保护」同口径）
    const TABLE_ZOOM_PAD = 32;       // 内容盒左右 padding 合计（#ds-table-zoom-box 为 16px × 2）

    function closeTableZoom() {
        const ov = document.getElementById(TABLE_ZOOM_ID);
        if (ov) ov.remove();
        document.removeEventListener('keydown', onZoomEsc, true);
        window.removeEventListener('resize', onZoomResize);
        clearTimeout(_tableZoomResizeTimer);
    }

    function onZoomEsc(e) {
        if (e.key !== 'Escape') return;
        // 模态层：Esc 只用来关它，别让页面或其它模块同时响应
        e.preventDefault(); e.stopPropagation();
        closeTableZoom();
    }

    let _tableZoomResizeTimer = null;
    function onZoomResize() {
        clearTimeout(_tableZoomResizeTimer);
        _tableZoomResizeTimer = setTimeout(() => {
            const box = document.getElementById(TABLE_ZOOM_BOX_ID);
            if (box) layoutZoomTable(box);   // 可用宽度变了 → 按新宽度重算列宽
        }, 150);
    }

    // 列宽分配：装得下就原样返回（自然宽度，不拉伸）；
    // 装不下时阈值 A = target/n —— 自然宽 ≤ A 的列保持自然宽（短列不跟随压窄，仍一行放得下），> A 的列
    // 均分剩余；均分后不足 80px 就返回 null，交给横向滚动。小列恒 ≤ A ≤ 大列，不会出现小列比大列宽。
    function distributeCols(natural, target) {
        const n = natural.length;
        if (!n || !(target > 0)) return null;
        const total = natural.reduce((a, b) => a + b, 0);
        if (total <= target + 0.5) return natural;           // 装得下 → 自然宽度原样（调用方只读）
        const avg = target / n;
        const smallTotal = natural.reduce((s, w) => s + (w <= avg ? w : 0), 0);
        const bigCount = natural.filter(w => w > avg).length;
        if (!bigCount) return null;
        const bigW = (target - smallTotal) / bigCount;       // 均分后的长列宽度
        if (bigW < TABLE_ZOOM_COL_MIN) return null;          // 压不动 → 不压，交给横向滚动
        return natural.map(w => (w <= avg ? w : bigW));
    }

    // 测量期临时展平硬换行（<br> → 空格、块级子元素 → 行内并在其前补空格）：硬换行会把 max-content 卡在
    // 「最长一行」上，量到的自然宽度偏小（实测同一段文字：纯长句 602px、含 <br> 只有 280px）。
    // 只服务测量，返回的还原函数必须在读完宽度后立刻调用。
    function flattenCellBreaks(cells) {
        const restore = [];
        cells.forEach(cell => {
            cell.querySelectorAll('br').forEach(br => {
                const sp = document.createTextNode(' ');
                br.parentNode.replaceChild(sp, br);
                restore.push(() => { if (sp.parentNode) sp.parentNode.replaceChild(br, sp); });
            });
            cell.querySelectorAll('p, div, li').forEach(el => {
                const display = el.style.display, priority = el.style.getPropertyPriority('display');
                el.style.setProperty('display', 'inline', 'important');
                restore.push(() => el.style.setProperty('display', display, priority));
                // 块级之间原本靠换行分隔，展平后要补一个空格，否则两段文字会粘在一起（测量偏窄）
                const gap = document.createTextNode(' ');
                el.parentNode.insertBefore(gap, el);
                restore.push(() => { if (gap.parentNode) gap.parentNode.removeChild(gap); });
            });
        });
        return () => restore.forEach(fn => fn());
    }

    function layoutZoomTable(box) {
        const table = box.querySelector('table');
        const headRow = table && (table.querySelector('thead tr') || table.querySelector('tr'));
        if (!table || !headRow || !headRow.cells.length) return;
        const cells = table.querySelectorAll('th, td');
        // 覆盖页面的默认列宽规则。
        const set = (el, prop, val) => el.style.setProperty(prop, val, 'important');

        // 页面会在单元格上留 min/max-width 约束（来自类规则而非内联，克隆清洗碰不到），
        // fixed 布局下它把写死的列宽整个扭曲（写 218px 渲染成 369.5px）→ 压成 0 / none。
        cells.forEach(c => { set(c, 'min-width', '0'); set(c, 'max-width', 'none'); });

        // <col> 的宽度在 fixed 布局下**优先于首行单元格**，同样会盖掉写死的列宽 → 清成 auto。
        // 选择器必须用 'col'：页面把 <col> 直接挂在 <table> 下，'colgroup col' 会漏掉。
        table.querySelectorAll('col').forEach(c => set(c, 'width', 'auto'));

        // 阶段一：nowrap 铺开 + 展平硬换行，量每列的真实自然宽度（浏览器按整列 max-content 算，不用采样估算）
        set(table, 'table-layout', 'auto');
        set(table, 'width', 'max-content');
        set(table, 'max-width', 'none');
        // 上一次布局写入的列宽不能参与 resize 后的新测量。
        cells.forEach(c => { set(c, 'width', 'auto'); set(c, 'white-space', 'nowrap'); });
        const restoreBreaks = flattenCellBreaks(cells);
        let natural;
        try { natural = Array.from(headRow.cells, c => c.getBoundingClientRect().width); }
        finally { restoreBreaks(); }

        // 阶段二：定宽 —— 宽度定了，装不下的文本才开始换行（阶段一不能换行，否则量不到真实宽度）
        cells.forEach(c => set(c, 'white-space', 'normal'));
        table.querySelectorAll('pre').forEach(p => set(p, 'white-space', 'pre-wrap'));   // 代码块默认不换行，会溢出到邻列

        // 可用宽度**按 75vw 算，不能读 box.clientWidth**：盒子是 shrink-to-fit，表格窄时盒子跟着缩，
        // 读到的可用宽会被表格当前宽度绑架（实测展平量到 604，却因 W 读成 373 又压回 373）。
        const W = Math.round(window.innerWidth * 0.75) - TABLE_ZOOM_PAD + 1;
        // 每列需求向上取整 +1：max-content 常是小数（实测某列 159.41），写回的宽度只能是整 px，
        // `Math.round` 少掉的那零点几 px 恰好让「刚好占满一行」的单元格多折一个字。
        const need = natural.map(v => Math.ceil(v) + 1);
        const naturalTotal = need.reduce((a, b) => a + b, 0);
        // 目标总宽 = 各列自然宽之和，只有超过可用宽才压缩（窄表该多宽就多宽，不做下限、不铺满）。
        const widths = distributeCols(need, Math.min(naturalTotal, W));
        // 写死宽度（fixed + 每列 px）：不能退回 max-content 表达「自然宽度」——
        // max-content 会再次被硬换行卡在「最长一行」上（实测展平量到 614、退回后渲染又变回 373）。
        const total = widths && naturalTotal > W + 0.5 ? W : naturalTotal;
        set(table, 'table-layout', 'fixed');
        set(table, 'width', Math.round(total) + 'px');
        for (let i = 0; i < headRow.cells.length; i++) {
            set(headRow.cells[i], 'width', Math.round((widths || need)[i]) + 'px');
        }
    }

    function openTableZoom(table) {
        if (!table || !table.isConnected) return;
        closeTableZoom();   // 单实例（与控制面板同款写法）

        const overlay = document.createElement('div');
        overlay.id = TABLE_ZOOM_ID;
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', '放大查看表格');
        const box = document.createElement('div');
        box.id = TABLE_ZOOM_BOX_ID;

        // 克隆 + 包一层 .ds-markdown：页面与脚本的表格视觉全靠这个祖先选择器命中（不包就只剩网页默认样式）
        const md = document.createElement('div');
        md.className = 'ds-markdown';
        const clone = getCleanTableClone(table);
        // 副本挂到页面后，避免被增量观察器再次折叠。
        clone.querySelectorAll('pre').forEach(pre => pre.setAttribute('data-fold-processed', 'true'));
        clone.removeAttribute('id');
        clone.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
        md.appendChild(clone);
        box.appendChild(md);

        const close = document.createElement('button');
        close.id = 'ds-table-zoom-close';
        close.type = 'button';
        close.textContent = '×';
        close.setAttribute('aria-label', '关闭');
        close.addEventListener('click', closeTableZoom);

        overlay.appendChild(box);
        overlay.appendChild(close);
        overlay.addEventListener('click', e => { if (e.target === overlay) closeTableZoom(); });
        document.body.appendChild(overlay);

        close.focus({ preventScroll: true });
        layoutZoomTable(box);   // 必须已入文档：要读布局
        document.addEventListener('keydown', onZoomEsc, true);
        window.addEventListener('resize', onZoomResize);
    }

    runtime.register({ id: 'table-zoom', destroy: closeTableZoom });
