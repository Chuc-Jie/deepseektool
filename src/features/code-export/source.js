    function createCodeImageSource() {
        // ---------- 语言提取（来自 banner 文案，排除操作按钮文字） ----------
        const OP_LABEL = /^(复制|下载|展开|收起|编辑|运行|预览|导出|copy|download|expand|collapse|edit|run)$/i;
        function extractLang(block) {
            const banner = block.querySelector('.md-code-block-banner-wrap');
            if (!banner) return '';
            for (const sp of banner.querySelectorAll('span')) {
                const s = String(sp.textContent || '').trim();
                if (!s || s.length > 40 || OP_LABEL.test(s)) continue;
                return s.split(/\s+/)[0].toLowerCase();
            }
            return '';
        }

        // ---------- 克隆清洗（绝不改原 DOM） ----------
        function cloneCodeBlockPre(block) {
            if (!block) return null;
            const clone = block.cloneNode(true);
            const stripSvg = (root) => {
                [...root.children].forEach(c => { if (c.tagName && c.tagName.toLowerCase() === 'svg') c.remove(); });
            };
            // 整条 banner（语言标签 + 官网按钮 + 折叠/导出按钮）与装饰 svg 一并剔除
            clone.querySelectorAll('.md-code-block-banner-wrap').forEach(el => el.remove());
            clone.querySelectorAll('.ds-fold-btn, .ds-code-export-btn, .table-internal-buttons').forEach(el => el.remove());
            clone.removeAttribute('data-fold-processed');
            stripSvg(clone);
            const pre = clone.querySelector('pre');
            if (!pre) return null;
            // 清折叠态（仅在克隆体上操作）
            pre.style.maxHeight = '';
            pre.style.overflow = '';
            pre.style.display = '';
            pre.classList.remove('ds-fold-preview', 'ds-fold-hidden');
            pre.style.removeProperty('--ds-fold-limit');
            delete pre.dataset.origMaxHeight;
            delete pre.dataset.origOverflow;
            delete pre.dataset.origDisplay;
            stripSvg(pre);
            return pre;
        }

        return { extractLang, cloneCodeBlockPre };
    }
