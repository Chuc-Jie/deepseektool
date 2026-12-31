    // ==================== 表格优化逻辑 ====================
    // ---- 列宽模型：真机实测（chat.deepseek.com，14px，dpr 1.25）----
    // 单元格是 content-box：padding 12px 16px + border 1px 不占 width，每列固定横向开销 34px，
    // 因此「百分比总和 100%」必然超出表宽并被浏览器等比压缩（8 列时 272px、占表宽 32.4%）。
    const TABLE_CELL_FIXED = 34;     // 兜底值：官网实测 padding 12px 16px + border 1px

    // 单元格固定横向开销（padding + border）。官网改版 / 窄屏 / 主题可能改变 padding，
    // 写死 34 会让所有列宽系统性偏差，故优先从首行单元格的计算样式读取。
    function getTableCellFixed(table) {
        const measure = el => {
            if (!el) return 0;
            try {
                const cs = getComputedStyle(el);
                return (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0)
                    + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
            } catch (e) {
                return 0;
            }
        };
        const th = measure(table.querySelector('th'));
        const td = measure(table.querySelector('td'));
        const v = Math.max(th, td);
        return v > 0 ? Math.round(v) : TABLE_CELL_FIXED;
    }
    const TABLE_COL_MIN = 42;        // 任何列的可读下限（≈3 个汉字）
    const TABLE_COL_COMFORT = 96;    // 目标可读宽度（≈6.8 个汉字）
    const TABLE_OVERFLOW_TOLERANCE = 1.08;  // 超出预算 8% 以上才切横向滚动，吸收临界抖动
    const TABLE_COL_MAX = 240;       // 滚动模式下单列上限，避免一列吃掉整行
    const TABLE_SCROLL_MAX_RATIO = 1.35;  // 滚动模式总宽上限（相对容器内容宽），避免宽屏开关把表格从 912 拉到 1510
    const TABLE_EXPORT_MAX_WIDTH = 1200;  // PNG 导出的 CSS 宽度上限（scale 3 → 最宽 3600px 画布）

    let _measureCtx = null;
    function getMeasureCtx() {
        if (!_measureCtx) {
            try { _measureCtx = document.createElement('canvas').getContext('2d'); } catch (_) { _measureCtx = null; }
        }
        return _measureCtx;
    }

    // 逐格实测文本宽度，返回每列「单行自然宽度」（px）。
    // 不能用 textContent.length 当权重：实测中文 14.00px/字、英文 8.23px/字（1.70:1）。
    // 必须按**每个文本节点自身的字体**累加，而不是用单元格字体量整段 textContent：
    //   <code> 是等宽字体且有 padding:2px 4px —— 用正文字体量会低估（实测「单元格内需写成 |」
    //   测出 106.6px，真实需要 118px，超过可用的 114.4px 就折行）。
    // 另需计入 letter-spacing（表头 0.02em）与 1.5px 亚像素余量。
    function measureColumnNaturals(table, cols, body) {
        // 仅智能铺满需要正文均宽；复用本轮测量，不再遍历 DOM。
        const counts = body && new Array(cols).fill(0);
        if (body) for (let i = 0; i < cols; i++) body[i] = 0;
        const ctx = getMeasureCtx();
        const cells = table.querySelectorAll('th,td');
        if (!ctx || !cells.length || !cols) return null;

        // 按「标签 + 类名」缓存计算样式：不同 tag/class 组合通常 < 10 种
        const styleCache = new Map();
        const styleOf = el => {
            const key = el.tagName + '|' + (el.className || '');
            if (styleCache.has(key)) return styleCache.get(key);
            const cs = getComputedStyle(el);
            const v = {
                font: cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily,
                letterSpacing: parseFloat(cs.letterSpacing) || 0,
                padX: (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0),
                borderX: (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0),
                display: cs.display,
            };
            styleCache.set(key, v);
            return v;
        };

        let activeFont = '';
        // 按「行」累加：<br> 与块级子元素结束当前行，最终取最长行。
        // 旧实现把 <br> 直接 continue、其余文本继续累加，等于把多行宽度相加，
        // 含硬换行的单元格会被显著高估（注释写的是「换行取最长行」，实现却相反）。
        const measureNode = node => {
            let maxLine = 0;
            let line = 0;
            const flush = () => {
                if (line > maxLine) maxLine = line;
                line = 0;
            };
            for (const child of node.childNodes) {
                if (child.nodeType === Node.TEXT_NODE) {
                    const st = styleOf(node);
                    if (st.font !== activeFont) { ctx.font = st.font; activeFont = st.font; }
                    const t = child.textContent;
                    if (t) line += ctx.measureText(t).width + st.letterSpacing * Math.max(0, t.length - 1);
                } else if (child.nodeType === Node.ELEMENT_NODE) {
                    if (child.tagName === 'BR') { flush(); continue; }
                    const st = styleOf(child);
                    const tag = String(child.tagName || '').toUpperCase();
                    // 替换元素没有可用文本，必须取自身尺寸；否则图片列会按 0 宽计算，
                    // 被压到 TABLE_COL_MIN 之下。naturalWidth 对 srcset/高密度图已是 CSS px。
                    let replacedW = 0;
                    if (tag === 'IMG') replacedW = child.naturalWidth || child.width || 0;
                    else if (tag === 'VIDEO') replacedW = child.videoWidth || child.offsetWidth || 0;
                    else if (tag === 'CANVAS') replacedW = child.width || child.offsetWidth || 0;
                    else if (tag === 'IFRAME') replacedW = child.offsetWidth || 0;
                    else if (tag === 'SVG') replacedW = child.getBoundingClientRect().width || 0;
                    const childW = replacedW > 0
                        ? replacedW + st.padX + st.borderX
                        : measureNode(child) + st.padX + st.borderX;
                    // 块级元素独占一行；inline / inline-block / inline-flex 继续并排累加。
                    const inline = st.display === 'inline' || st.display === 'inline-block'
                        || st.display === 'inline-flex' || st.display === 'contents';
                    if (inline) {
                        line += childW;
                    } else {
                        flush();
                        if (childW > maxLine) maxLine = childW;
                        flush();
                    }
                }
            }
            flush();
            return maxLine;
        };

        const natural = new Array(cols).fill(0);
        // 不能直接用 cell.cellIndex：它会忽略 colspan，跨列单元格后面的索引会整体前移。
        // 这里按「行内单元格顺序 + colSpan」自行推算列位置；rowspan 暂不处理
        // （Markdown 表格不产生 rowspan，HTML 表格的 rowspan 场景极少）。
        for (const row of table.rows) {
            let col = 0;
            for (const cell of row.cells) {
                const span = Math.max(1, cell.colSpan || 1);
                if (col >= cols) break;
                // 图片 / 视频单元格没有文本，但必须参与测量；只看 textContent 会把整列当空。
                const hasContent = !!cell.textContent
                    || !!cell.querySelector('img,video,canvas,iframe,svg');
                if (hasContent) {
                    const w = measureNode(cell) + 1.5;
                    if (span === 1) {
                        if (w > natural[col]) natural[col] = w;
                        if (body && cell.tagName === 'TD') {
                            body[col] += Math.min(w, TABLE_COL_COMFORT * 2);
                            counts[col]++;
                        }
                    } else {
                        // 跨列单元格的宽度无法归到单列：按实际跨的列数均摊，
                        // 作为每列的最低需求，避免整段宽度被错误记到第一列。
                        const per = w / Math.min(span, cols - col);
                        for (let k = 0; k < span && col + k < cols; k++) {
                            if (per > natural[col + k]) natural[col + k] = per;
                        }
                    }
                }
                col += span;
            }
        }
        if (body) for (let i = 0; i < cols; i++) body[i] /= counts[i] || 1;
        return natural;
    }

    // 列宽分配（单位：内容宽度，不含 TABLE_CELL_FIXED）：
    //   预算够：每列直接拿到「单行放下」所需的 natural 宽度，富余按需求摊掉（铺满模式）。
    //   预算不够：用 **max-min fair（二分水位）** 均衡分配 —— 让「最窄的列尽可能宽」，
    //     而不是「短列吃饱、最长列停在初始值」。
    //     实测：3 列表 nat≈[275, 600, 439]、预算 810 时，旧的「短列优先补满」会给出
    //     [275, 96, 439]，问题列每行折 7 行；改为二分水位后约 [270, 270, 270]，
    //     每列折 1~2 行，整表高度明显下降（行高由最高的单元格决定，饿死一列的代价是整表变高）。
    // 放不下时：scroll 交给横向滚动（保可读），squeeze 等比缩进容器（保持无滚动条）。
    function planColumnWidths(natural, cols, budget, opts) {
        const fill = !!(opts && opts.fill);
        const overflowMode = (opts && opts.overflow) || 'scroll';
        if (!cols) return { widths: [], overflow: false, squeezed: false };

        // 溢出判定基准：受舒适宽约束的需求（单列超过 96 的部分不参与判定，
        // 否则表里只要有一列超长就会误触发滚动）
        const demand = natural.reduce((s, x) => s + Math.min(x, TABLE_COL_COMFORT), 0);

        if (demand > budget) {
            // 溢出容差：只超出一点点时（实测 10 列表 580 vs 572，差 8px）若立刻切成滚动，
            // 观感会从「紧凑 890px」突跳到「1605px + 滚动条」，而正文换行数并不减少。
            // 故超出 8% 以上才认为「压缩会明显不可读」，否则在预算内均衡分配。
            if (overflowMode === 'scroll' && demand > budget * TABLE_OVERFLOW_TOLERANCE) {
                const wide = natural.map(x => Math.min(TABLE_COL_MAX, Math.max(x, TABLE_COL_COMFORT)));
                // 平滑临界突变：滚动模式不把表格放大到自然总宽（实测 8 列 1510px），
                // 而是限制在容器的 1.35 倍内容宽内；仍保留横向滚动，但幅度从 ~600px 降到 ~150px。
                // TABLE_COL_MIN 下界可能让总和略高于 cap，仍远小于自然总宽。
                const total = wide.reduce((a, b) => a + b, 0);
                const cap = budget * TABLE_SCROLL_MAX_RATIO;
                if (total > cap) {
                    const k = cap / total;
                    for (let i = 0; i < cols; i++) {
                        wide[i] = Math.max(TABLE_COL_MIN, wide[i] * k);
                    }
                }
                return { widths: wide, overflow: true, squeezed: false };
            }
            if (overflowMode === 'squeeze') {
                const k = budget / demand;
                return {
                    widths: natural.map(x => Math.max(1, Math.min(x, TABLE_COL_COMFORT) * k)),
                    overflow: false,
                    squeezed: true,
                };
            }
        }

        // max-min fair：二分水位 λ，使 Σ min(natural_i, λ) 逼近 budget。
        // 短列（natural < λ）拿满自己的内容宽度；长列共享 λ —— 各列的「压缩程度」一致，
        // 折行数自然接近，整表高度最小。
        let lo = 0;
        let hi = natural.reduce((a, b) => Math.max(a, b), 1);
        for (let it = 0; it < 40; it++) {
            const mid = (lo + hi) / 2;
            let sum = 0;
            for (let i = 0; i < cols; i++) sum += Math.min(natural[i], mid);
            if (sum < budget) lo = mid; else hi = mid;
        }
        const widths = natural.map(x => Math.max(1, Math.min(x, lo)));
        let rest = budget - widths.reduce((a, b) => a + b, 0);

        if (rest > 0) {
            // 剩余很少（二分残差）或需求本就小于预算：先把过窄的列抬到可读下限，
            // 再按需求权重摊掉（铺满模式）。
            const order = Array.from({ length: cols }, (_, i) => i).sort((a, b) => natural[a] - natural[b]);
            for (const i of order) {
                const gap = TABLE_COL_MIN - widths[i];
                if (gap <= 0) continue;
                const add = Math.min(gap, rest);
                widths[i] += add;
                rest -= add;
                if (rest <= 0) break;
            }
        }

        if (rest > 0 && fill) {
            // 短字段先均分少量留白；正文均宽超过舒适宽时，逐渐把余量转向描述列。
            // 无正文、全短列仍均分。连续过渡避免流式更新跨过阈值时列宽突跳。
            const weights = widths.map((_, i) => Math.max(0, (opts.body?.[i] || 0) - TABLE_COL_COMFORT));
            const total = weights.reduce((a, b) => a + b, 0);
            const flexible = Math.max(0, rest - 16 * cols) * Math.min(1, total / TABLE_COL_MIN);
            const per = (rest - flexible) / cols;
            for (let i = 0; i < cols; i++) widths[i] += per + flexible * weights[i] / (total || 1);
            rest = 0;
        }
        return { widths, overflow: false, squeezed: false, rest };
    }

    // 表格可用宽度：必须取「不会被内容撑开」的容器。
    // 实测（2026-10-17）：.ds-scroll-area 的宽度由内容决定——它的 padding-left 可达 410px、
    // clientWidth 1733，用它算会形成正反馈（表格越宽 → 容器越宽 → 表格更宽），
    // 曾把 4 列表格撑到 1269px 并溢出 912px 的消息体。故以 .ds-markdown 为约束源。
    function getTableAvailableWidth(table) {
        const md = table.closest('.ds-markdown');
        if (md) {
            const w = md.clientWidth;
            if (w > 0) {
                const cs = getComputedStyle(md);
                const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
                if (w - pad > 0) return w - pad;
            }
        }
        const vc = document.querySelector('.ds-virtual-list-visible-items');
        if (vc && vc.clientWidth > 0) return vc.clientWidth;
        const host = table.parentElement;
        if (host && host.clientWidth > 0) {
            const cs = getComputedStyle(host);
            const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
            if (host.clientWidth - pad > 0) return host.clientWidth - pad;
        }
        return Math.max(240, window.innerWidth - 96);
    }

    // 用 <colgroup> 落盘列宽。注意 <col> 的 width 在 table-layout:fixed 下按 border-box 计算
    // （实测含 padding+border），必须补回每列 34px，否则整表会被浏览器按比例放大。
    // targetTotal：期望的列宽总和（px）。逐列 Math.round 会产生 ±n/2 的累积误差，
    // 超出容器 1px 就足以让官网 .ds-scroll-area 的 overflow-x:auto 冒出一条无意义的滚动条
    // （实测 77+683+153=913 vs 容器 912）。这里把误差补到最长的一列，视觉不可见。
    function applyColGroup(table, contentWidths, targetTotal, cellFixed) {
        const fixed = cellFixed > 0 ? cellFixed : TABLE_CELL_FIXED;
        let cg = table.querySelector(':scope > colgroup');
        if (!cg) {
            cg = document.createElement('colgroup');
            table.insertBefore(cg, table.firstChild);
        }
        while (cg.firstChild) cg.removeChild(cg.firstChild);
        // 取整用 ceil（-0.01 防整数被进位）：Math.round 可能少 0.5px，
        // 恰好等于文本宽度的列会因为这点误差折行；ceil 保证不小于分配值。
        const px = contentWidths.map(w => Math.max(1, Math.ceil(w - 0.01)) + fixed);
        if (targetTotal > 0) {
            const diff = Math.round(targetTotal) - px.reduce((a, b) => a + b, 0);
            if (diff !== 0) {
                let idx = 0;
                for (let i = 1; i < px.length; i++) if (px[i] > px[idx]) idx = i;
                px[idx] = Math.max(fixed + 1, px[idx] + diff);
            }
        }
        px.forEach(w => {
            const col = document.createElement('col');
            col.style.width = w + 'px';
            cg.appendChild(col);
        });
    }

    // 横向滚动：官网有两代结构，必须分别处理。
    //   ① 新结构：表格过宽时官网自己套一层 .markdown-table-wrapper（overflow-x:auto，
    //      用**原生**滚动条，实测 sbH=15px）——这里只加类名去美化那条原生条，
    //      宽度约束由官网负责，我们不要改它的 max-width。
    //   ② 老结构：没有 wrapper 时，滚动壳是 .ds-scroll-area（scrollbar-width:none 隐藏原生条 +
    //      自绘 .ds-scroll-area__horizontal-bar，默认全透明）——这里既要加 max-width 约束，
    //      也要给自绘条上色。
    // ⚠ 绝不能把带 ::-webkit-scrollbar 的类名加到 .ds-scroll-area 上：会唤醒它被隐藏的原生条。
    const CLS_SCROLL_WRAPPER = 'ds-table-scroll-wrapper';
    const CLS_SCROLL_HOST = 'ds-table-scroll-host';
    const _scrollHostOf = new WeakMap();   // table → 当前挂了类名的容器
    const _scrollHostUsers = new WeakMap(); // host → Set<table>，共享宿主的引用计数

    function claimScrollHost(table, host) {
        let users = _scrollHostUsers.get(host);
        if (!users) { users = new Set(); _scrollHostUsers.set(host, users); }
        users.add(table);
    }

    // 释放一个表格对宿主的占用；只有最后一个使用者离开时才清除宿主样式。
    // 多个表格可能共享同一个 .ds-scroll-area（多表格消息），旧实现会误清别人的类。
    function releaseScrollHost(table, host) {
        const users = _scrollHostUsers.get(host);
        if (users) {
            users.delete(table);
            if (users.size > 0) return false;
            _scrollHostUsers.delete(host);
        }
        host.classList.remove(CLS_SCROLL_WRAPPER, CLS_SCROLL_HOST);
        if (host.dataset.dsOrigMaxWidth !== undefined) {
            host.style.maxWidth = host.dataset.dsOrigMaxWidth;
            delete host.dataset.dsOrigMaxWidth;
            host.scrollLeft = 0;
        }
        return true;
    }

    function setTableScrollHost(table, needScroll) {
        if (needScroll) {
            const wrapper = table.closest('.markdown-table-wrapper');
            let host = wrapper || table.closest('.ds-scroll-area');
            // 不能无条件回退到 table.parentElement：若父节点是 .ds-markdown，
            // 下面的 .ds-table-scroll-host 规则会把消息体的 padding-left/right 归零。
            // 只接受「本身确实是横向滚动容器」的父节点。
            if (!host) {
                const parent = table.parentElement;
                const md = table.closest('.ds-markdown');
                if (parent && parent !== md) {
                    try {
                        const ox = getComputedStyle(parent).overflowX;
                        if (ox === 'auto' || ox === 'scroll') host = parent;
                    } catch (e) { /* 忽略 */ }
                }
            }
            if (!host) return;
            // 宿主的「代」可能切换（官网随后套上 wrapper）：先把旧宿主上的类名与内联还原，
            // 否则旧容器会永久残留滚动条样式。
            const prev = _scrollHostOf.get(table);
            if (prev && prev !== host) releaseScrollHost(table, prev);
            claimScrollHost(table, host);
            if (wrapper) {
                wrapper.classList.add(CLS_SCROLL_WRAPPER);
                wrapper.classList.remove(CLS_SCROLL_HOST);
            } else {
                if (host.dataset.dsOrigMaxWidth === undefined) {
                    host.dataset.dsOrigMaxWidth = host.style.maxWidth || '';
                }
                host.style.maxWidth = '100%';
                host.classList.add(CLS_SCROLL_HOST);
                host.classList.remove(CLS_SCROLL_WRAPPER);
            }
            _scrollHostOf.set(table, host);
            return;
        }
        const prev = _scrollHostOf.get(table);
        if (!prev) return;
        _scrollHostOf.delete(table);
        releaseScrollHost(table, prev);
    }

    function applyTableStyles(table) {
        if (table.closest('#ds-table-zoom-overlay')) return;
        // 流式构建中可能只出现了 <table> 还没有任何单元格：此时无从对齐列宽，直接跳过。
        // 指纹状态机会在单元格出现后（指纹变化）重新调度，不会永久漏处理。
        if (!table.rows.length) return;

        // 列数按「所有行」的最大列数（含 colspan）计算，而不是只看首行。
        // 有些异常表格的后续行会多出一个单元格；若按首行列数落盘，多出的单元格
        // 在 table-layout:fixed 下会拿到 0 宽，内容被 overflow:hidden 裁掉（实测 35px）。
        // 按最大列数归一化后，多出的列也参与列宽分配，内容不再被无声裁切。
        let cols = 0;
        for (const row of table.rows) {
            let n = 0;
            for (const cell of row.cells) n += (cell.colSpan || 1);
            if (n > cols) cols = n;
        }
        if (!cols) return;

        const avail = getTableAvailableWidth(table);
        if (!avail) return;
        const cellFixed = getTableCellFixed(table);

        // 虚拟列表容器放开裁剪（表格变宽时不被截断）
        const vc = document.querySelector('.ds-virtual-list-visible-items');
        if (vc) {
            vc.style.overflowX = 'visible';
            vc.style.maxWidth = '100%';
        }

        if (tableWidthAlgo === 'equal') {
            // 均分：每列等宽。<col> 的百分比在固定布局下按 border-box 解释，
            // 与原先「给 td 写百分比 + content-box 压缩」的最终视觉一致。
            let cg = table.querySelector(':scope > colgroup');
            if (cg) cg.remove();
            cg = document.createElement('colgroup');
            const per = (100 / cols).toFixed(4) + '%';
            for (let i = 0; i < cols; i++) {
                const col = document.createElement('col');
                col.style.width = per;
                cg.appendChild(col);
            }
            table.insertBefore(cg, table.firstChild);
            // 宽度必须同时尊重「表格宽度」设置：
            // 铺满 = 用满可用宽；紧凑 = 收窄到「每列都等宽、且能单行放下最长内容」的最小宽度。
            if (tableFill === 'compact') {
                const nat = measureColumnNaturals(table, cols);
                const widest = nat ? nat.reduce((a, b) => Math.max(a, b), 0) : 0;
                const need = widest > 0 ? (widest + cellFixed) * cols : avail;
                table.style.width = Math.min(avail, Math.round(need)) + 'px';
            } else {
                table.style.width = avail + 'px';
            }
            table.style.minWidth = '';
            table.style.maxWidth = avail + 'px';
            setTableScrollHost(table, false);
        } else {
            const budget = Math.max(0, avail - cellFixed * cols);
            const body = tableFill === 'fill' ? [] : null;
            const natural = measureColumnNaturals(table, cols, body);
            if (!natural) {
                // 取不到度量环境（极端情况）：退回均分，保证表格可见且不溢出
                const per = Math.max(1, (avail - cellFixed * cols) / cols);
                applyColGroup(table, new Array(cols).fill(per), avail, cellFixed);
                table.style.width = avail + 'px';
                table.style.minWidth = '';
                table.style.maxWidth = avail + 'px';
                setTableScrollHost(table, false);
                table.style.opacity = '1';
                return;
            }
            const plan = planColumnWidths(natural, cols, budget, {
                body,
                fill: tableFill === 'fill',
                overflow: tableOverflow,
            });
            // 列宽落盘时用 ceil，取整后的总和会比浮点总和大 0~n px。若表格宽度仍按浮点总宽给，
            // 浏览器会把列按比例压回去（实测每列少 0.5px，内容重新差一丝折行）。
            // 故表格宽度一律按「取整后的实际总和」pxTotal 来定。
            const pxTotal = plan.widths.reduce((a, w) => a + Math.max(1, Math.ceil(w - 0.01)), 0)
                + cellFixed * cols;
            const targetTotal = plan.overflow
                ? 0
                : (tableFill === 'compact' ? Math.min(avail, pxTotal) : avail);
            applyColGroup(table, plan.widths, targetTotal, cellFixed);
            if (plan.overflow) {
                // 每个列宽不低于可读下限，整表溢出 → 由最近的滚动壳承担横向滚动
                table.style.width = pxTotal + 'px';
                table.style.minWidth = pxTotal + 'px';
                table.style.maxWidth = 'none';
            } else if (tableFill === 'compact') {
                // 内容紧凑：表格随内容收窄，上限仍为容器宽
                table.style.width = Math.min(avail, pxTotal) + 'px';
                table.style.minWidth = '';
                table.style.maxWidth = avail + 'px';
            } else {
                // 铺满整行
                table.style.width = avail + 'px';
                table.style.minWidth = '';
                table.style.maxWidth = avail + 'px';
            }
            setTableScrollHost(table, plan.overflow);
        }

        if (getComputedStyle(table).position !== 'relative') table.style.position = 'relative';

        table.querySelectorAll('th,td').forEach(cell => {
            cell.style.whiteSpace = 'normal';
            cell.style.overflowWrap = 'anywhere';
            cell.style.wordBreak = 'break-word';
        });

        // 所有处理完成，显示表格
        table.style.opacity = '1';
        // 同一消息中后续表格的偏移也可能变化。
        syncTableButtonPositions(table.closest('.ds-markdown') || document);
    }
