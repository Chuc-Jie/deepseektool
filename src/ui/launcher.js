    // ==================== 页面内设置入口（右下角悬浮按钮） ====================
    // 位置与常见悬浮设置按钮一致：right 48 / bottom 25、38×38。
    // 宽屏时按钮落在输入区右侧留白内；窄屏（输入区接近全宽）与输入区相交时自动移到其上方，
    // 避免盖住发送按钮。入口与油猴菜单、扩展弹窗并列，互为补充。
    const SETTINGS_FAB_SIZE = 38;
    const SETTINGS_FAB_RIGHT = 48;
    const SETTINGS_FAB_BOTTOM = 25;
    let _settingsFabRaf = 0;
    let _settingsFabSig = '';

    // 取最靠底部、面积最大的可见输入框作为定锚点（排除面板 / 弹窗内的输入控件）
    const COMPOSER_SELECTOR = 'textarea, [contenteditable="true"], [role="textbox"]';
    let composerInput = null;
    let composerResize = null;
    function findComposerInput() {
        if (composerInput?.isConnected && composerInput.getClientRects().length) return composerInput;
        const nodes = document.querySelectorAll(COMPOSER_SELECTOR);
        let best = null;
        let bestScore = -Infinity;
        for (let i = 0; i < nodes.length; i++) {
            const node = nodes[i];
            if (node.closest('#ds-control-panel-overlay, #ds-settings-fab, .ds-md-modal')) continue;
            const rect = node.getBoundingClientRect();
            if (rect.width < 80 || rect.height < 20) continue;
            if (rect.bottom <= 0 || rect.top >= window.innerHeight) continue;
            const style = window.getComputedStyle(node);
            if (!style || style.display === 'none' || style.visibility === 'hidden') continue;
            const score = (rect.bottom > window.innerHeight * 0.6 ? 10000 : 0)
                + rect.bottom + Math.min(rect.width * rect.height, 100000) / 1000;
            if (score > bestScore) { bestScore = score; best = node; }
        }
        return best;
    }

    // 从输入框向上找到含操作按钮的输入区外壳（发送 / 深度思考等按钮所在容器）
    function findComposerContainer(input) {
        const inputRect = input.getBoundingClientRect();
        let el = input.parentElement;
        for (let depth = 0; el && el !== document.body && depth < 12; depth++, el = el.parentElement) {
            const rect = el.getBoundingClientRect();
            if (rect.height > window.innerHeight * 0.75) break;
            if (rect.width + 1 < inputRect.width) continue;
            if (el.querySelector('button, [role="button"]')) return el;
        }
        return input;
    }

    function positionSettingsFab() {
        const input = findComposerInput();
        composerInput = input;
        const host = input && findComposerContainer(input);
        if (typeof ResizeObserver !== 'undefined' && host !== composerResize?.host) {
            composerResize?.disconnect();
            composerResize = new ResizeObserver(scheduleSettingsFabPosition);
            composerResize.host = host;
            if (host) composerResize.observe(host);
        }
        runtime.dispatch('onComposerResize', host);
        const fab = document.getElementById('ds-settings-fab');
        if (!fab || fab.hidden) return;
        const rect = host?.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const sig = rect
            ? [vw, vh, Math.round(rect.left), Math.round(rect.top), Math.round(rect.right), Math.round(rect.bottom)].join(':')
            : [vw, vh, 'none'].join(':');
        if (sig === _settingsFabSig) return;   // 位置未变：避免流式渲染期间反复写内联样式
        _settingsFabSig = sig;
        if (!rect) {
            fab.style.removeProperty('right');
            fab.style.removeProperty('bottom');
            return;
        }
        const fabLeft = vw - SETTINGS_FAB_RIGHT - SETTINGS_FAB_SIZE;
        const fabTop = vh - SETTINGS_FAB_BOTTOM - SETTINGS_FAB_SIZE;
        const gap = 8;
        const overlaps = fabLeft < rect.right + gap && fabLeft + SETTINGS_FAB_SIZE > rect.left - gap
            && fabTop < rect.bottom + gap && fabTop + SETTINGS_FAB_SIZE > rect.top - gap;
        if (!overlaps) {
            // 默认位置（CSS 里的默认同位坐标）
            fab.style.removeProperty('right');
            fab.style.removeProperty('bottom');
            return;
        }
        // 与输入区相交：贴到输入区上方，右缘对齐输入区
        fab.style.right = Math.max(12, Math.round(vw - rect.right)) + 'px';
        fab.style.bottom = Math.max(12, Math.round(vh - rect.top + 12)) + 'px';
    }

    function scheduleSettingsFabPosition() {
        if (_settingsFabRaf) return;
        _settingsFabRaf = requestAnimationFrame(() => {
            _settingsFabRaf = 0;
            positionSettingsFab();
        });
    }

    function ensureSettingsFab() {
        if (!document.body) return;
        if (document.getElementById('ds-settings-fab')) return;
        const fab = document.createElement('button');
        fab.id = 'ds-settings-fab';
        fab.className = 'ds-settings-fab';
        fab.type = 'button';
        fab.dataset.tooltip = '设置';
        fab.setAttribute('aria-label', '设置');
        fab.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">'
            + '<path d="M19.14,12.94c0.04-0.3,0.06-0.61,0.06-0.94c0-0.32-0.02-0.64-0.07-0.94l2.03-1.58c0.18-0.14,0.23-0.41,0.12-0.61'
            + ' l-1.92-3.32c-0.12-0.22-0.37-0.29-0.59-0.22l-2.39,0.96c-0.5-0.38-1.03-0.7-1.62-0.94L14.4,2.81c-0.04-0.24-0.24-0.41-0.48-0.41'
            + ' h-3.84c-0.24,0-0.44,0.17-0.48,0.41L9.18,5.18C8.59,5.42,8.06,5.74,7.56,6.12L5.17,5.16C4.95,5.08,4.7,5.15,4.59,5.36L2.67,8.68'
            + ' c-0.11,0.2-0.06,0.47,0.12,0.61l2.03,1.58C4.78,11.36,4.76,11.68,4.76,12s0.02,0.64,0.07,0.94l-2.03,1.58'
            + ' c-0.18,0.14-0.23,0.41-0.12,0.61l1.92,3.32c0.12,0.22,0.37,0.29,0.59,0.22l2.39-0.96c0.5,0.38,1.03,0.7,1.62,0.94l0.43,2.37'
            + ' c0.04,0.24,0.24,0.41,0.48,0.41h3.84c0.24,0,0.44-0.17,0.48-0.41l0.43-2.37c0.59-0.24,1.12-0.56,1.62-0.94l2.39,0.96'
            + ' c0.22,0.08,0.47,0.01,0.59-0.22l1.92-3.32C21.41,13.76,21.36,13.49,21.18,13.35L19.14,12.94z M12,15.6c-1.98,0-3.6-1.62-3.6-3.6'
            + ' s1.62-3.6,3.6-3.6s3.6,1.62,3.6,3.6S13.98,15.6,12,15.6z"></path></svg>';
        fab.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            openControlPanel();
        });
        document.body.appendChild(fab);
        scheduleSettingsFabPosition();
    }

    runtime.register({
        id: 'launcher',
        init(signal) {
            ensureSettingsFab();
            window.addEventListener('resize', scheduleSettingsFabPosition, { signal });
            window.visualViewport?.addEventListener('resize', scheduleSettingsFabPosition, { signal });
        },
        onMutation({ added }) {
            if ((composerInput && !composerInput.isConnected) || added.some(node =>
                node.matches(COMPOSER_SELECTOR) || (node.childElementCount && node.querySelector(COMPOSER_SELECTOR)))) {
                composerInput = null;
                scheduleSettingsFabPosition();
            }
        },
        destroy() {
            composerResize?.disconnect();
            composerResize = composerInput = null;
            cancelAnimationFrame(_settingsFabRaf);
            _settingsFabRaf = 0;
        },
    });
