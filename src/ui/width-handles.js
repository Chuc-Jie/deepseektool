    // 句柄挂在消息列表内，滚轮仍由原列表接收。定位以正文盒为准，不依赖官网哈希类名。
    function createWidthHandles() {
        let list, content, observer, drag, frame, composer;
        const grips = [];
        const bounds = new Map();

        function position() {
            if (!content?.isConnected) return;
            const box = list.getBoundingClientRect();
            const text = content.getBoundingClientRect();
            const top = Math.max(0, box.top);
            const inputTop = composer?.isConnected ? composer.getBoundingClientRect().top : Infinity;
            const bottom = Math.min(innerHeight, box.bottom, inputTop > top ? inputTop : Infinity);
            const y = (top + bottom) / 2;
            for (const [i, grip] of grips.entries()) {
                const x = i ? text.right + 16 : text.left - 16;
                grip.hidden = !text.width || box.width <= WIDE_WIDTH_MIN || bottom - top < 120
                    || x < box.left + 8 || x > box.right - 16;
                bounds.set(grip, { x, top, bottom, hidden: grip.hidden, blocked: false });
                grip.style.pointerEvents = '';
                grip.style.left = x + 'px';
                grip.style.top = y + 'px';
                grip.style.height = Math.max(0, bottom - top) + 'px';
            }
        }

        // 官网滚动层横跨整个窗口，不能仅靠 z-index 避让其内部按钮。
        // 仅在热区内检查下层命中，避免滚动层的变换影响导出按钮。
        function yieldToButtons(e) {
            if (drag) return;
            for (const grip of grips) {
                const area = bounds.get(grip);
                if (!area || area.hidden) continue;
                const near = Math.abs(e.clientX - area.x) <= 16 && e.clientY >= area.top && e.clientY <= area.bottom;
                if (!near && !area.blocked) continue;
                const blocked = near && document.elementsFromPoint(e.clientX, e.clientY)
                    .some(el => el.closest('.table-internal-buttons, button, a, [role="button"], input, textarea'));
                if (area.blocked !== blocked) {
                    area.blocked = blocked;
                    grip.style.pointerEvents = blocked ? 'none' : '';
                }
            }
        }

        function preview() {
            frame = 0;
            if (!drag || drag.value === drag.rendered) return;
            drag.rendered = drag.value;
            previewWideWidth(drag.value);
            drag.grip.firstChild.textContent = drag.value + ' px';
            position();
        }

        function finish(save = false) {
            if (!drag) return;
            const { grip, id, value, rendered } = drag;
            drag = null;
            cancelAnimationFrame(frame);
            frame = 0;
            if (grip.hasPointerCapture(id)) grip.releasePointerCapture(id);
            grip.firstChild.textContent = '';
            if (save && (rendered != null || value !== (wideScreen ? wideScreenWidth : WIDE_WIDTH_MIN))) {
                commitWideWidth(value);
            } else if (rendered != null) finishWidePreview();
            position();
        }

        function begin(e, direction) {
            if (drag || e.button !== 0 || !e.isPrimary || e.pointerType === 'touch') return;
            e.preventDefault();
            const grip = e.currentTarget;
            grip.setPointerCapture(e.pointerId);
            const width = wideScreen ? wideScreenWidth : WIDE_WIDTH_MIN;
            // 当已保存值大于当前窗口，从可用上限起拖，避免内拖时出现空行程。
            const start = Math.min(width, list.clientWidth);
            drag = { grip, direction, id: e.pointerId, x: e.clientX, start, value: width };
        }

        function move(e) {
            if (e.pointerId !== drag?.id) return;
            const delta = (e.clientX - drag.x) * drag.direction * 2;
            drag.value = normalizeWideWidth(Math.min(list.clientWidth, drag.start + delta));
            if (!frame && (drag.rendered != null || drag.value !== (wideScreen ? wideScreenWidth : WIDE_WIDTH_MIN))) {
                frame = requestAnimationFrame(preview);
            }
        }

        function detach() {
            finish();
            observer?.disconnect();
            window.removeEventListener('pointermove', yieldToButtons, true);
            bounds.clear();
            for (const grip of grips.splice(0)) grip.remove();
            content = list = null;
        }

        function mount() {
            const next = document.querySelector('.ds-virtual-list--printable .ds-virtual-list-items')
                || document.querySelector('.ds-virtual-list .ds-virtual-list-items:has(.ds-message, .ds-markdown)');
            const body = next?.querySelector('.ds-virtual-list-visible-items') || next?.querySelector('.ds-message, .ds-markdown');
            if (body === content) return;
            detach();
            if (!body) return;
            content = body;
            list = next.closest('.ds-virtual-list');
            for (const direction of [-1, 1]) {
                const grip = document.createElement('div');
                grip.className = 'ds-width-grip';
                grip.title = '拖动调整聊天宽度 · 双击恢复官网宽度';
                grip.appendChild(document.createElement('span'));
                grip.addEventListener('pointerdown', e => begin(e, direction));
                grip.addEventListener('pointermove', move);
                grip.addEventListener('pointerup', e => { if (e.pointerId === drag?.id) finish(true); });
                for (const type of ['pointercancel', 'lostpointercapture']) {
                    grip.addEventListener(type, e => { if (e.pointerId === drag?.id) finish(); });
                }
                grip.addEventListener('dblclick', () => commitWideWidth(WIDE_WIDTH_MIN, false));
                grips.push(grip);
                list.appendChild(grip);
            }
            window.addEventListener('pointermove', yieldToButtons, { capture: true, passive: true });
            observer.observe(list);
            observer.observe(content);
            position();
        }

        return {
            id: 'width-handles',
            init(signal) {
                if (typeof ResizeObserver === 'undefined') return;
                observer = new ResizeObserver(position);
                window.addEventListener('blur', () => finish(), { signal });
                window.addEventListener('keydown', e => {
                    if (drag && e.key === 'Escape') { e.preventDefault(); finish(); }
                }, { signal, capture: true });
                mount();
            },
            onMutation({ added }) {
                if (!observer || content?.isConnected) return;
                const targets = '.ds-virtual-list-visible-items, .ds-message, .ds-markdown';
                if (content || added.some(el => el.matches(targets) || el.querySelector(targets))) mount();
            },
            onComposerResize(host) {
                composer = host;
                position();
            },
            onSettingsChange(has) {
                if (has(STORAGE_WIDE_SCREEN, STORAGE_WIDE_WIDTH)) finish();
            },
            destroy: detach,
        };
    }
    runtime.register(createWidthHandles());
