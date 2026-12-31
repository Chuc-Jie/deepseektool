    let tablePngBusy = false;
    async function exportTableAsPNG(table) {
        if (tablePngBusy) { showToast('正在生成表格图片，请稍后重试'); return; }
        if (!window.html2canvas) { alert('html2canvas 未加载'); return; }
        tablePngBusy = true;
        let iframe = null;
        try {
            // 导出宽度：与页面所见 1:1（页面列宽来自脚本的 <colgroup>）；
            // 超过上限时等比缩小，避免超宽表生成过大的画布。
            const srcW = Math.max(1, Math.round(table.getBoundingClientRect().width));
            const targetW = Math.min(srcW, TABLE_EXPORT_MAX_WIDTH);

            // 深拷贝表格：保留 colgroup，使导出图的列宽分配与页面一致
            const clone = getCleanTableClone(table, { keepColGroup: true });
            cleanTableDecorations(clone, true);
            scaleCloneColumns(clone, srcW, targetW);

            // 收集页面上表格相关样式（全局注入 + DeepSeek 变量）；传入源表格以便抄其单元格文字色
            const styles = collectTableStyles(table);

            // 构建隔离 iframe：宽度按导出目标宽度给足（含 body 左右 margin 16×2）
            iframe = document.createElement('iframe');
            iframe.style.cssText =
                'position:fixed;top:-9999px;left:-9999px;width:' + (targetW + 32) + 'px;height:600px;';
            iframe.srcdoc = `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><style>${styles}</style></head>
<body style="margin:16px;">${clone.outerHTML}</body></html>`;

            await new Promise((resolve, reject) => {
                const timer = setTimeout(() => reject(new Error('表格渲染环境加载超时')), 3000);
                iframe.onload = () => { clearTimeout(timer); resolve(); };
                iframe.onerror = () => { clearTimeout(timer); reject(new Error('表格加载失败')); };
                document.body.appendChild(iframe);
            });

            const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
            const iframeTable = iframeDoc.querySelector('table');
            if (!iframeTable) throw new Error('iframe 中未找到表格元素');

            // 截图前读取四角圆角半径与元素 CSS 宽度（iframe 尚在文档中，样式可读）
            const tcs = (iframeDoc.defaultView || window).getComputedStyle(iframeTable);
            const radiiCss = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius']
                .map(p => parseFloat(tcs[p]) || 0);
            const elemWidthCss = iframeTable.getBoundingClientRect().width;

            const canvas = await html2canvas(iframeTable, {
                scale: exportScale(iframeTable, 3),
                backgroundColor: getExportCanvasBg(),   // 纸底跟随页面深浅（深色页面不再压在纯白底上）
                logging: false,
            });

            // 按「导出图片圆角」开关决定是否把四角裁成透明圆角（白底保留在圆角内；须在 toBlob 之前完成）
            if (tableExportRounded) applyRoundedCorners(canvas, radiiCss, elemWidthCss);

            const blob = await canvasToBlob(canvas, true);
            downloadBlob(blob, `table_${Date.now()}.png`);
        } catch (e) {
            console.error('PNG导出异常:', e);
            alert('导出PNG失败：' + (e.message || '未知错误'));
        } finally {
            tablePngBusy = false;
            iframe?.remove();
        }
    }

    // 收集页面上表格所需的样式，注入 iframe
    function collectTableStyles(sourceTable) {
        let css = '';

        const isDark = document.body.classList.contains('dark');
        const mode = tableThemeMode;

        // 单元格文字色 / 链接 / 行内代码：导出的 iframe 是一个没有 .ds-markdown 祖先、也不继承页面
        // color 的空白文档 —— 页面上那些 `.ds-markdown ...` 前缀的规则在其中根本不匹配。若不显式取值，
        // 深色纸底会落回浏览器默认：黑字、#0000EE 蓝链接（带下划线）、灰底 code，与页面观感明显不符。
        // 直接抄页面上该表格对应元素的实际计算样式最保真（取不到再按主题兜底）。
        let thColor = '', tdColor = '', aColor = '', aDeco = '', codeColor = '', codeBg = '';
        try {
            const probeTh = sourceTable && sourceTable.querySelector('th');
            const probeTd = sourceTable && sourceTable.querySelector('td');
            const probeA = sourceTable && sourceTable.querySelector('a');
            const probeCode = sourceTable && sourceTable.querySelector('code');
            if (probeTh) thColor = getComputedStyle(probeTh).color;
            if (probeTd) tdColor = getComputedStyle(probeTd).color;
            if (probeA) {
                const sa = getComputedStyle(probeA);
                aColor = sa.color;
                aDeco = sa.textDecorationLine;
            }
            if (probeCode) {
                const sc = getComputedStyle(probeCode);
                codeColor = sc.color;
                codeBg = sc.backgroundColor;
            }
        } catch (_) { /* 取不到就退回主题兜底色 */ }
        const fallbackColor = isDark ? '#e4e4e8' : '#1f2937';
        // code 背景：页面上取到的不透明底色优先，否则退回半透明灰（浅底上是浅灰、深底上是微亮块）
        const codeBgCss = (!codeBg || codeBg === 'transparent' || codeBg === 'rgba(0, 0, 0, 0)')
            ? 'rgba(128,128,128,0.1)' : codeBg;

        // 从页面提取表格相关样式（.ds-markdown 表格部分，含脚本注入的规则）
        for (const sheet of document.styleSheets) {
            try {
                for (const rule of sheet.cssRules || []) {
                    const txt = rule.cssText;
                    if (txt.includes('table') || txt.includes('th') || txt.includes('td') ||
                        txt.includes('.ds-markdown') || txt.includes('.md-code-block')) {
                        // 跳过脚本自己注入的 fixed 布局和导出按钮样式
                        if (txt.includes('table-layout: fixed') || txt.includes('table-internal-buttons')) continue;
                        css += txt + '\n';
                    }
                }
            } catch (_) {
                // 跨域样式表无法读取，忽略
            }
        }

        // 基础表格样式（兜底，根据当前主题模式选择配色）
        const bodyBg = getComputedStyle(document.body).backgroundColor || '#ffffff';
        css += /*css*/`
            body { background: ${bodyBg}; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
            table {
                width: 100%; border-collapse: separate; border-spacing: 0;
                margin: 1em 0; border-radius: 12px; overflow: hidden;
                box-shadow: 0 1px 3px rgba(0,0,0,0.05);
            }
            th, td {
                padding: 12px 16px; vertical-align: top;
                font-size: 14px; line-height: 1.5;
                white-space: normal; word-wrap: break-word;
                color: ${tdColor || fallbackColor};
            }
            th { font-weight: 600; color: ${thColor || tdColor || fallbackColor}; }
            ${tableHeadAlign === 'center' ? 'th { text-align: center; }' : ''}
            /* 链接：抄页面的实际色与下划线（iframe 内 .ds-markdown a 规则不匹配，否则落到默认 #0000EE + 下划线） */
            a { color: ${aColor || 'inherit'};${aDeco ? ` text-decoration: ${aDeco};` : ''} }
            /* 单元格内联代码的兜底样式（PNG iframe 导出图里的 code） */
            table code {
                background: ${codeBgCss}; padding: 2px 4px;
                border-radius: 4px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.9em;
                ${codeColor ? `color: ${codeColor};` : ''}
            }
            ${mode === 'auto' ? /* 自动透明叠加 */`
                th, td { border: 1px solid rgba(128,128,128,0.2); }
                th { background: rgba(128,128,128,0.08); border-bottom: 1px solid rgba(128,128,128,0.2); }
                tbody tr:nth-child(even) { background-color: rgba(128,128,128,0.04); }
            ` : isDark ? /* 双模式 — 深色 */`
                th, td { border: 1px solid #2d2d3d; }
                th { background: #1e1e2d; border-bottom: 1px solid #2d2d3d; color: #e4e4e8; }
                tbody tr:nth-child(even) { background-color: rgba(255,255,255,0.03); }
            ` : /* 双模式 — 浅色 */`
                th, td { border: 1px solid #e5e7eb; }
                th { background: #f3f4f6; border-bottom: 1px solid #e5e7eb; color: #1f2937; }
                tbody tr:nth-child(even) { background-color: #fafafa; }
            `}
        `;

        return css;
    }

    // rows/cells 按表格语义覆盖多 tbody、混合 th/td、tfoot，不把内嵌表行当作外层行。
    function tableTextRows(table, readCell) {
        const clone = getCleanTableClone(table);
        cleanTableDecorations(clone, false);
        return Array.from(clone.rows, row => Array.from(row.cells, readCell)).filter(row => row.length);
    }

    function exportTableAsCSV(table) {
        const rows = tableTextRows(table, getCellText);
        if (!rows.length) { alert('无数据'); return; }
        const csv = rows.map(r => r.map(c => {
            if (c.includes(',') || c.includes('"') || c.includes('\n')) c = '"' + c.replace(/"/g,'""') + '"';
            return c;
        }).join(',')).join('\n');
        const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
        downloadBlob(blob, `table_${Date.now()}.csv`);
    }

    function exportTableAsMD(table) {
        const rows = tableTextRows(table, getCellTextForMarkdown);
        if (!rows.length) { alert('无数据'); return; }
        rows.splice(1, 0, rows[0].map(() => '---'));
        const md = rows.map(r => '| ' + r.join(' | ') + ' |').join('\n');
        return copyTextWithFallback(md, '表格已复制为 Markdown');
    }

    async function copyTextWithFallback(text, successMsg) {
        try {
            await navigator.clipboard.writeText(text);
        } catch (_) {
            const ta = document.createElement('textarea');
            const active = document.activeElement;
            let ok = false;
            try {
                ta.value = text;
                ta.readOnly = true;
                ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
                document.body.appendChild(ta);
                ta.focus({ preventScroll: true });
                ta.select();
                ta.setSelectionRange(0, ta.value.length);
                ok = document.execCommand('copy');
            } catch (e) {
                console.error('[deepseektool] 剪贴板兜底写入异常:', e);
            } finally {
                ta.remove();
                active?.focus?.({ preventScroll: true });
            }
            if (!ok) { alert('复制失败，请手动复制'); return; }
        }
        showToast(successMsg);
    }

    // 先清外链图标，再处理引用，以免删除角标后丢失相邻图标的识别依据。
    function cleanTableDecorations(clone, png) {
        clone.querySelectorAll('span, sup, i, em, a').forEach(el => {
            let prev = el.previousSibling;
            while (prev?.nodeType === Node.TEXT_NODE && !prev.textContent.trim()) prev = prev.previousSibling;
            if (/^[-–—]+$/.test(el.textContent.trim()) && prev?.matches?.('a[href]')) el.remove();
        });
        clone.querySelectorAll('a[href]').forEach(a => {
            const cite = /^[-–—]\s*(\d{1,3})$/.exec(a.textContent.trim());
            if (!cite || !a.getAttribute('href')) return;
            if (png || !tableKeepCitations) a.remove();
            else a.textContent = cite[1];
        });
    }

    // 在单元格最外层统一处理换行和管道，避免嵌套元素重复转义。
    function tableCellContent(cell, md) {
        let text = '';
        for (const n of cell.childNodes) {
            if (n.nodeType === Node.TEXT_NODE) text += n.textContent;
            else if (n.nodeName === 'BR') text += '\n';
            else if (n.nodeType === Node.ELEMENT_NODE) {
                if (n.tagName === 'A') {
                    const href = n.getAttribute('href'), label = n.textContent.trim();
                    if (!href || href === label) text += label;
                    else text += md ? `[${label}](${href})` : `${label} (${href})`;
                } else if (md && n.tagName === 'CODE') text += '`' + n.textContent + '`';
                else {
                    const mark = !md ? '' : ({ STRONG: '**', B: '**', EM: '*', I: '*' }[n.tagName] || '');
                    text += mark + tableCellContent(n, md) + mark;
                }
            }
        }
        return text;
    }

    function getCellTextForMarkdown(cell) {
        return tableCellContent(cell, true).replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|');
    }

    function getCellText(cell) {
        return tableCellContent(cell, false).replace(/[^\S\n]+/g, ' ').replace(/ *\n */g, '\n').trim();
    }
