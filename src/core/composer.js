    // 输入区定位与尺寸监听由各功能共享。
    const composer = (() => {
        let frame = 0;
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

        function locate() {
            const input = findComposerInput();
            composerInput = input;
            const host = input && findComposerContainer(input);
            return { input, host };
        }

        function update() {
            const { host } = locate();
            if (typeof ResizeObserver !== 'undefined' && host !== composerResize?.host) {
                composerResize?.disconnect();
                composerResize = new ResizeObserver(schedule);
                composerResize.host = host;
                if (host) composerResize.observe(host);
            }
            runtime.dispatch('onComposerResize', host);
        }

        function schedule() {
            if (frame) return;
            frame = requestAnimationFrame(() => {
                frame = 0;
                update();
            });
        }

        runtime.register({
            id: 'composer',
            init(signal) {
                schedule();
                window.addEventListener('resize', schedule, { signal });
                window.visualViewport?.addEventListener('resize', schedule, { signal });
            },
            onPanelVisibilityChange(open) {
                if (!open) schedule();
            },
            onMutation({ added }) {
                if ((composerInput && !composerInput.isConnected) || added.some(node =>
                    node.matches(COMPOSER_SELECTOR) || (node.childElementCount && node.querySelector(COMPOSER_SELECTOR)))) {
                    composerInput = null;
                    schedule();
                }
            },
            destroy() {
                composerResize?.disconnect();
                composerResize = composerInput = null;
                cancelAnimationFrame(frame);
                frame = 0;
            },
        });
        return { locate };
    })();
