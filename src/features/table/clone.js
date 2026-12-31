    // 深拷贝表格并清洗脚本注入的内联样式/辅助节点，供各导出格式（PNG/CSV/MD）复用；
    // 使导出内容回归“auto”布局、不污染页面 DOM，也避免各导出路径各自复制一份清洗逻辑。
    // opts.keepColGroup = true 时保留 <colgroup>（PNG 需要，用于复现页面的列宽分配），
    // 此时调用方负责把列宽换算到目标宽度并显式设置 table 宽度。
    function getCleanTableClone(table, opts) {
        const keepColGroup = !!(opts && opts.keepColGroup);
        const clone = table.cloneNode(true);
        resetTableHead(clone.tHead);
        clone.querySelectorAll('.ds-fold-btn-wrapper, .ds-fold-btn, .ds-code-export-btn').forEach(el => el.remove());
        clone.querySelectorAll('pre').forEach(pre => {
            pre.classList.remove('ds-fold-preview', 'ds-fold-hidden');
            pre.style.removeProperty('--ds-fold-limit');
        });
        // 恢复默认可见性，并移除导出按钮容器与脚本注入标记
        clone.style.opacity = '1';
        const btns = clone.querySelector('.table-internal-buttons');
        if (btns) btns.remove();
        clone.removeAttribute('data-internal-buttons-added');
        // 默认移除列宽落盘（<colgroup> 是脚本注入的，CSV/MD 只需要文本）；
        // PNG 走 keepColGroup，保留页面上的列宽比例。
        if (!keepColGroup) {
            const cg = clone.querySelector('colgroup');
            if (cg) cg.remove();
        }
        // 清洗 applyTableStyles 注入的内联样式（含 fixed 布局相关），让导出内容用到干净样式
        clone.style.tableLayout = '';
        clone.style.width = '';
        clone.style.maxWidth = '';
        clone.style.minWidth = '';
        clone.style.position = '';
        clone.querySelectorAll('th,td').forEach(cell => {
            cell.style.width = '';
            cell.style.minWidth = '';
            cell.style.whiteSpace = '';
            cell.style.overflowWrap = '';
            cell.style.wordBreak = '';
        });
        return clone;
    }

    // 圆角矩形路径（手写 arcTo，避免依赖较新的 ctx.roundRect；半径传 [左上, 右上, 右下, 左下]）
    function roundRectPath(ctx, x, y, w, h, r) {
        const [tl, tr, br, bl] = r;
        ctx.moveTo(x + tl, y);
        ctx.lineTo(x + w - tr, y);      ctx.arcTo(x + w, y, x + w, y + tr, tr);
        ctx.lineTo(x + w, y + h - br);  ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
        ctx.lineTo(x + bl, y + h);      ctx.arcTo(x, y + h, x, y + h - bl, bl);
        ctx.lineTo(x, y + tl);          ctx.arcTo(x, y, x + tl, y, tl);
        ctx.closePath();
    }

    // PNG 导出后处理：把 canvas 四角裁成透明圆角。
    // 背景：html2canvas 会把 table 的 border-radius + overflow:hidden 裁成圆角，但被裁处露出的是画布底色
    // （backgroundColor:'#ffffff'）→ 导出图在深色纸张/文档上是「白色直角」，看着像没有圆角。
    // 这里保留白底（auto 主题的半透明叠加色需要纸底衬托），只把圆角之外裁成透明。
    // 关键：html2canvas 会在返回的 canvas 上残留变换矩阵（实测 scale=3 → matrix(3,0,0,3,-48,-48)，
    // 其中 -48 = 导出 iframe 的 body margin 16px × 3）；不先重置为单位矩阵，蒙版会被放大+平移，裁剪完全失效。
    function applyRoundedCorners(canvas, radiiCss, elemWidthCss) {
        if (!canvas || !elemWidthCss) return;
        const ctx = canvas.getContext('2d');
        const w = canvas.width, h = canvas.height;
        if (!w || !h) return;
        const k = w / elemWidthCss;   // canvas 像素 / CSS 像素（不写死 scale，兼容日后调整）
        const lim = Math.min(w, h) / 2;
        const [tl, tr, br, bl] = radiiCss.map(r => Math.max(0, Math.min((r || 0) * k, lim)));
        if (!tl && !tr && !br && !bl) return;   // 表格无圆角 → 保持原样
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);     // 清掉 html2canvas 残留变换（漏掉这步裁剪会失效）
        ctx.globalCompositeOperation = 'destination-in';
        ctx.beginPath();
        roundRectPath(ctx, 0, 0, w, h, [tl, tr, br, bl]);
        ctx.fillStyle = '#000';
        ctx.fill();
        ctx.restore();
    }

    // 导出图片的「纸底」色：跟随页面当前深浅，避免深色主题下深色表头压在纯白底上。
    // auto 模式的表头/条纹是半透明叠加色（rgba(...,0.08) 之类），必须有一层不透明纸底衬托，
    // 所以这里只接受不透明背景色：从 body 沿祖先链（含 html）取第一个不透明背景；
    // 都取不到时按主题兜底（深 #1a1a22 / 浅 #ffffff）。
    function getExportCanvasBg() {
        const isOpaque = (c) => {
            if (!c || c === 'transparent') return false;
            const m = /^rgba?\(([^)]+)\)$/.exec(c);
            if (!m) return true;                                   // 关键字色（如 white）视为不透明
            const p = m[1].split(',').map(s => parseFloat(s));
            return p.length < 4 || p[3] === 1;                     // 半透明底色不采纳（会重演整图半透明）
        };
        let el = document.body;
        while (el) {
            const bg = getComputedStyle(el).backgroundColor;
            if (isOpaque(bg)) return bg;
            el = el.parentElement;
        }
        return document.body.classList.contains('dark') ? '#1a1a22' : '#ffffff';
    }

    // 把克隆表格的列宽从「页面宽度」等比换算到「导出宽度」。
    // 两种列宽单位都要处理：
    //   · px（智能模式）：按 targetW / srcW 等比缩放；
    //   · %（均分模式）：按百分比直接换算成 targetW 的占比。
    //     ⚠ parseFloat('33.3333%') 会得到 33.3333，若当 px 处理会把三列压成 [33,33,846]。
    // 逐列取整后把误差补到最后一列，保证 Σcol 精确等于目标宽度（否则导出图会出现 1px 溢出）。
    function scaleCloneColumns(clone, srcW, targetW) {
        const colEls = [...clone.querySelectorAll('col')];
        if (!colEls.length) return [];
        targetW = Math.max(1, Math.round(targetW));
        const k = targetW / Math.max(1, srcW);
        // 逐列判断单位：均分模式写的是 %，智能模式写的是 px；不能只看第一列。
        const wants = colEls.map(col => {
            const raw = (col.style.width || '').trim();
            const num = parseFloat(raw);
            if (!isFinite(num) || num <= 0) return 0;
            return /%$/.test(raw) ? (targetW * num / 100) : (num * k);
        });
        if (!wants.some(w => w > 0)) return [];

        const scaled = wants.map(w => w > 0 ? Math.max(1, Math.round(w)) : 1);
        let last = -1;
        for (let i = scaled.length - 1; i >= 0; i--) {
            if (wants[i] > 0) { last = i; break; }
        }
        let total = scaled.reduce((a, b) => a + b, 0);
        // 取整误差补到最后一个有效列；若该列已被压到 1 仍超出，从最大列继续扣。
        if (last >= 0) {
            scaled[last] = Math.max(1, scaled[last] + (targetW - total));
            total = scaled.reduce((a, b) => a + b, 0);
        }
        let guard = 0;
        while (total > targetW && guard++ < scaled.length * 4) {
            let idx = 0;
            for (let i = 1; i < scaled.length; i++) if (scaled[i] > scaled[idx]) idx = i;
            if (scaled[idx] <= 1) break;
            const dec = Math.min(scaled[idx] - 1, total - targetW);
            scaled[idx] -= dec;
            total -= dec;
        }
        // 目标宽大于当前总和（例如所有列都被压到 1）：把剩余空间给最后一个有效列。
        if (total < targetW && last >= 0) {
            scaled[last] += targetW - total;
        }
        colEls.forEach((col, i) => { col.style.width = scaled[i] + 'px'; });
        clone.style.width = targetW + 'px';
        clone.style.tableLayout = 'fixed';
        return scaled;
    }
