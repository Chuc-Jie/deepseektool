    // ==================== 代码块折叠逻辑 ====================
    const processedAttr = 'data-fold-processed';

    function getLineCount(preEl) {
        const text = preEl.innerText || preEl.textContent || '';
        let lines = text.split('\n');
        if (lines.length && lines[lines.length-1] === '') lines.pop();
        return lines.length;
    }

    function getLineHeight(preEl) {
        const style = window.getComputedStyle(preEl);
        let lh = style.lineHeight;
        if (lh === 'normal') lh = parseFloat(style.fontSize) * 1.2 + 'px';
        return parseFloat(lh);
    }

    function shouldUsePreviewMode(preEl) {
        if (!enablePreviewLines) return false;
        return getLineCount(preEl) > previewLines;
    }

    // 只操作本模块的类和变量，不把预览限高当作官网的原始高度保存。
    function clearCodeFold(pre) {
        pre.classList.remove('ds-fold-preview', 'ds-fold-hidden');
        pre.style.removeProperty('--ds-fold-limit');
        // 兼容旧实例留下的快照：原始值与当前预览值相同且禁止滚动时，快照已被污染。
        const { origDisplay, origMaxHeight, origOverflow } = pre.dataset;
        if (origMaxHeight !== undefined) {
            const stale = origOverflow === 'hidden' && pre.style.overflow === 'hidden'
                && origMaxHeight === pre.style.maxHeight && /^\d+(?:\.\d+)?px$/.test(origMaxHeight);
            pre.style.maxHeight = stale ? '' : origMaxHeight;
            pre.style.overflow = stale ? '' : origOverflow || '';
            delete pre.dataset.origMaxHeight;
            delete pre.dataset.origOverflow;
        }
        if (origDisplay !== undefined) {
            pre.style.display = origDisplay === 'none' ? '' : origDisplay;
            delete pre.dataset.origDisplay;
        }
    }

    function collapseBlock(preEl, btn) {
        if (shouldUsePreviewMode(preEl)) {
            preEl.style.setProperty('--ds-fold-limit', getLineHeight(preEl) * previewLines + 'px');
            preEl.classList.add('ds-fold-preview');
        } else {
            preEl.classList.add('ds-fold-hidden');
        }
        const iconDiv = btn.querySelector('.fold-icon');
        if (iconDiv) iconDiv.innerHTML = ICON_CHEVRON_DOWN;
        btn.querySelector('span').textContent = btnTextUnfold;
        btn.setAttribute('aria-label', '展开代码块');
    }

    function expandBlock(preEl, btn) {
        clearCodeFold(preEl);
        const iconDiv = btn.querySelector('.fold-icon');
        if (iconDiv) iconDiv.innerHTML = ICON_CHEVRON_UP;
        btn.querySelector('span').textContent = btnTextFold;
        btn.setAttribute('aria-label', '折叠代码块');
    }

    const foldWrappers = new WeakMap();
    function findButtonContainer(preEl) {
        const codeBlock = preEl.closest('.md-code-block');
        if (!codeBlock) return null;
        // 优先通过 .code-info-button-text（"复制"/"下载"文字）定位按钮容器
        const textSpan = codeBlock.querySelector('.code-info-button-text');
        if (textSpan) {
            const btn = textSpan.closest('[role="button"], .ds-button');
            if (btn && btn.parentElement) return btn.parentElement;
        }
        // 兼容旧版 .ds-text-button
        const oldBtn = codeBlock.querySelector('.ds-text-button');
        if (oldBtn) return oldBtn.parentElement;
        // 最后尝试已知的哈希容器名
        const hashContainer = codeBlock.querySelector('.efa13877');
        if (hashContainer) return hashContainer;
        return null;
    }

    // 只跟踪尚未跨过阈值的块。自动收起或手动操作后不再干涉该块。
    const streamButtons = new WeakMap();
    const growingBlocks = new Set();
    let growthFrame = 0;
    function trackGrowth(records) {
        if (!(foldThreshold > 0)) return;
        for (const record of records) {
            const node = record.target.nodeType === 1 ? record.target : record.target.parentElement;
            const pre = node?.closest('pre');
            if (pre && streamButtons.has(pre)) growingBlocks.add(pre);
        }
        if (growthFrame || !growingBlocks.size) return;
        growthFrame = requestAnimationFrame(() => {
            growthFrame = 0;
            for (const pre of growingBlocks) {
                const button = streamButtons.get(pre);
                if (!pre.isConnected || !button?.isConnected || !(foldThreshold > 0)) continue;
                if (getLineCount(pre) <= foldThreshold) continue;
                streamButtons.delete(pre);
                changeCodeFold(pre, button, true);
            }
            growingBlocks.clear();
        });
    }

    // 手动切换和流式越过阈值都以已挂载按钮为锚；不拦截页面自己的滚动方法。
    function changeCodeFold(pre, button, collapse) {
        const top = button.getBoundingClientRect().top;
        const list = pre.closest('.ds-virtual-list');
        const scroller = list && list.scrollHeight > list.clientHeight ? list : document.scrollingElement;
        if (collapse) collapseBlock(pre, button);
        else expandBlock(pre, button);
        const dy = button.getBoundingClientRect().top - top;
        if (scroller && Math.abs(dy) > 1) scroller.scrollTop += dy;
    }

    function createFoldButton(preEl) {
        clearCodeFold(preEl);
        streamButtons.delete(preEl);
        const btn = document.createElement('button');
        btn.className = 'ds-fold-btn';
        btn.type = 'button';
        const iconDiv = document.createElement('div');
        iconDiv.className = 'fold-icon';
        btn.appendChild(iconDiv);
        btn.appendChild(document.createElement('span'));
        if (foldThreshold > 0 && getLineCount(preEl) > foldThreshold) {
            collapseBlock(preEl, btn);
        } else {
            expandBlock(preEl, btn);
            if (foldThreshold > 0) streamButtons.set(preEl, btn);
        }
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            streamButtons.delete(preEl);
            changeCodeFold(preEl, btn, !preEl.matches('.ds-fold-preview, .ds-fold-hidden'));
        });
        return btn;
    }

    // 创建「导出为图片」按钮（与折叠按钮同容器并列；点击打开样式弹窗）
    function createCodeExportButton(preEl) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ds-code-export-btn';
        btn.setAttribute('aria-label', '导出代码为图片');
        btn.title = '导出为图片';
        const iconDiv = document.createElement('div');
        iconDiv.className = 'export-icon';
        iconDiv.innerHTML = ICON_EXPORT_IMAGE;
        const textSpan = document.createElement('span');
        textSpan.textContent = '导出';
        btn.appendChild(iconDiv);
        btn.appendChild(textSpan);
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!codeExportEnabled) return;
            runtime.dispatch('onCodeImageExport', preEl);
        });
        return btn;
    }

    // 开关切换时即时增删全部代码块的导出按钮（只动导出按钮，不影响折叠按钮）
    function applyCodeExportButtons(enabled) {
        document.querySelectorAll('pre').forEach(pre => {
            const container = foldWrappers.get(pre) || findButtonContainer(pre);
            if (!container) return;
            const existing = container.querySelector('.ds-code-export-btn');
            if (enabled) {
                if (existing) return;
                container.appendChild(createCodeExportButton(pre));
                ensureButtonOrder(container);
            } else if (existing) {
                existing.remove();
            }
        });
    }

    // 按钮先后顺序约定：导出在前、折叠在后（导出是主动作）。
    // 本函数幂等——顺序已正确时不产生任何 DOM 变更，因而可反复调用，
    // 用来兜住「脚本热更新后，页面上仍是旧顺序的已处理节点」。
    function ensureButtonOrder(container) {
        const exp = container.querySelector('.ds-code-export-btn');
        const fold = container.querySelector('.ds-fold-btn');
        if (!exp || !fold) return;
        // exp 排在 fold 之后 → 把它移到 fold 之前
        if (fold.compareDocumentPosition(exp) & Node.DOCUMENT_POSITION_FOLLOWING) {
            container.insertBefore(exp, fold);
        }
    }

    function addFoldButtonToCodeBlock(preEl) {
        if (preEl.hasAttribute(processedAttr)) return;
        const targetContainer = findButtonContainer(preEl);
        if (targetContainer) {
            // 先建导出、后建折叠，使 DOM 次序为「导出 → 折叠」。
            // 两类按钮各自判重，互不牵连（历史实现只判折叠按钮即 return，会漏掉导出按钮）。
            if (codeExportEnabled && !targetContainer.querySelector('.ds-code-export-btn')) {
                targetContainer.appendChild(createCodeExportButton(preEl));
            }
            if (!targetContainer.querySelector('.ds-fold-btn')) targetContainer.appendChild(createFoldButton(preEl));
            ensureButtonOrder(targetContainer);
        } else {
            const wrapper = document.createElement('div');
            wrapper.className = 'ds-fold-btn-wrapper';
            wrapper.style.textAlign = 'right';
            wrapper.style.marginBottom = '6px';
            if (codeExportEnabled) wrapper.appendChild(createCodeExportButton(preEl));
            wrapper.appendChild(createFoldButton(preEl));
            foldWrappers.set(preEl, wrapper);
            preEl.parentNode.insertBefore(wrapper, preEl);
        }
        preEl.setAttribute(processedAttr, 'true');
    }

    function processAllExistingCodeBlocks() {
        document.querySelectorAll('pre').forEach(block => {
            if (!block.hasAttribute(processedAttr)) {
                addFoldButtonToCodeBlock(block);
            } else {
                // 已处理过：只做顺序归一（幂等），兜住热更新后残留的旧顺序
                const c = findButtonContainer(block);
                if (c) ensureButtonOrder(c);
            }
        });
    }

    function cleanupLegacyWrappers() {
        document.querySelectorAll('.ds-fold-btn-wrapper').forEach(w => w.remove());
    }

    function deduplicateButtons() {
        // 通过按钮文字或类名找到按钮容器，去重其中的折叠按钮与导出按钮
        const seen = new Set();
        const dedupeIn = (container) => {
            ['.ds-fold-btn', '.ds-code-export-btn'].forEach(sel => {
                const btns = container.querySelectorAll(sel);
                for (let i = 1; i < btns.length; i++) btns[i].remove();
            });
        };
        // 新版按钮：.code-info-button-text
        document.querySelectorAll('.code-info-button-text').forEach(span => {
            const btn = span.closest('[role="button"], .ds-button');
            if (!btn) return;
            const container = btn.parentElement;
            if (!container || seen.has(container)) return;
            seen.add(container);
            dedupeIn(container);
        });
        // 旧版按钮：.ds-text-button
        document.querySelectorAll('.ds-text-button').forEach(btn => {
            const container = btn.parentElement;
            if (!container || seen.has(container)) return;
            seen.add(container);
            dedupeIn(container);
        });
    }

    runtime.register({
        id: 'code-fold',
        init() {
            applyCodeBlockBg(codeBgEnhance, codeBgLevel);
            cleanupLegacyWrappers();
            deduplicateButtons();
            processAllExistingCodeBlocks();
        },
        onSettingsChange(has) {
            if (has(STORAGE_FOLD_THRESHOLD, STORAGE_PREVIEW_LINES)) {
                reapplyFoldToAllCodeBlocks();  // 同时按当前开关重建导出按钮
            } else if (has(STORAGE_CODE_EXPORT_ENABLED)) {
                applyCodeExportButtons(codeExportEnabled);
            }
            if (has(STORAGE_CODE_BG, STORAGE_CODE_BG_LEVEL)) applyCodeBlockBg(codeBgEnhance, codeBgLevel);
        },
        destroy() {
            cancelAnimationFrame(growthFrame);
            growthFrame = 0;
            growingBlocks.clear();
        },
        onMutation({ added, records }) {
            trackGrowth(records);
            const blocks = new Set();
            for (const node of added) {
                if (node.matches('pre')) blocks.add(node);
                if (node.childElementCount) node.querySelectorAll('pre').forEach(pre => blocks.add(pre));
            }
            for (const pre of blocks) addFoldButtonToCodeBlock(pre);
        },
    });
