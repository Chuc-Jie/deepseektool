    function createCodeImageRenderer({ cloneCodeBlockPre }, { resolveTheme, harvestTokenColors, buildShotCss, bgCssOf }) {
        // ---------- 组装合成 DOM（背景 / 卡片 / 窗口 chrome / 代码体） ----------
        function buildShotDom(pre, opts, theme) {
            const root = document.createElement('div');
            root.className = 'ds-shot-root';
            root.style.cssText = `display:inline-block;padding:${opts.padding}px;background:${bgCssOf(opts.bg)};`;

            const card = document.createElement('div');
            card.className = 'ds-shot-card';
            // position:relative 是必需的，不是装饰：
            // html2canvas@1.4.1 在分层渲染时，会把「未定位的 inline-block」元素的背景归到
            // 靠后的绘制分组，导致卡片底色排到子元素背景之后 —— 卡片底色会把 macOS 三点
            // 整块反盖掉（实测红点像素 424 → 0），且与代码长短无关。
            // 让卡片成为定位元素即可把它归入 positioned 分组，保证「先卡片底色、后子元素」，
            // 同时不改变任何布局与尺寸（实测节点盒与画布尺寸与修复前逐像素一致）。
            card.style.cssText = 'display:inline-block;min-width:300px;border-radius:12px;overflow:hidden;position:relative;'
                + `background:${theme.bg};`
                + (opts.shadow ? 'box-shadow:0 14px 36px rgba(0,0,0,.30),0 3px 10px rgba(0,0,0,.18);' : '');

            if (opts.window === 'macos') {
                const bar = document.createElement('div');
                bar.className = 'ds-shot-bar';
                bar.style.cssText = 'display:flex;align-items:center;gap:8px;padding:12px 16px;';
                ['#ff5f57', '#febc2e', '#28c840'].forEach(c => {
                    const dot = document.createElement('span');
                    dot.style.cssText = `width:12px;height:12px;border-radius:50%;display:block;background:${c};`;
                    bar.appendChild(dot);
                });
                card.appendChild(bar);
            }

            const body = document.createElement('div');
            body.className = 'ds-shot-body';
            body.appendChild(pre);
            card.appendChild(body);
            root.appendChild(card);
            return root;
        }

        // 预览和 PNG 使用同一份构造逻辑。先从页面读取高亮颜色，再操作副本。
        function buildShot(preEl, opts) {
            const block = preEl.closest('.md-code-block') || preEl;
            // 采色必须发生在**原 DOM** 上：克隆体已脱离文档，getComputedStyle 取不到值
            const liveColors = harvestTokenColors(block);
            const cleanPre = cloneCodeBlockPre(block);
            if (!cleanPre) throw new Error('未找到代码内容');
            const theme = resolveTheme(opts);
            const css = buildShotCss(opts, theme, liveColors);
            const dom = buildShotDom(cleanPre, opts, theme);
            return { css, dom };
        }

        // ---------- 渲染为 canvas（离屏 iframe 隔离，复用既有表格导出手法） ----------
        async function renderToCanvas(preEl, opts) {
            if (!window.html2canvas) throw new Error('html2canvas 未加载');
            const { css, dom } = buildShot(preEl, opts);
            const iframe = document.createElement('iframe');
            iframe.style.cssText = 'position:fixed;left:-99999px;top:0;width:1400px;height:900px;border:0;';
            iframe.srcdoc = '<!DOCTYPE html><html><head></head><body></body></html>';
            try {
                await new Promise((resolve, reject) => {
                    const timer = setTimeout(() => reject(new Error('渲染环境加载超时')), 2000);
                    iframe.onload = () => { clearTimeout(timer); resolve(); };
                    document.body.appendChild(iframe);
                });
                // 直接转移已净化的克隆树，不再将长代码序列化后重新解析。
                const doc = iframe.contentDocument;
                const style = doc.createElement('style');
                style.textContent = css;
                doc.head.appendChild(style);
                const node = doc.body.appendChild(dom);
                return await window.html2canvas(node, { scale: exportScale(node, opts.scale), backgroundColor: null, logging: false });
            } finally {
                iframe.remove();
            }
        }

        return { buildShot, renderToCanvas };
    }
