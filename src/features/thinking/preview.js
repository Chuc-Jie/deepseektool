    // 预览只改变可见性，不模拟点击、不搬动原生节点；观察器仅排队受影响的消息。
    const thinkPreview = (() => {
        const CONTENT = '.ds-think-content';
        const EXCLUDE = 'pre, .md-code-block, .ds-assistant-message-main-content';
        const TITLE = /^(?:正在思考|已思考|思考中|Thinking\b|Thought\b)/i;
        const active = new Map();
        const managed = new Set();
        let managedNodes = new WeakMap();
        const pending = new Set();
        let timer = null;
        let running = false;

        function signature(msg) {
            const key = msg.closest('[data-virtual-list-item-key]')?.dataset.virtualListItemKey || msg.dataset.messageId;
            if (key) return `${location.pathname}:key:${key}`;
            // 虚拟列表没有稳定键时不能用可视序号，否则滚动时会误伤另一条消息。
            if (msg.closest('.ds-virtual-list')) return null;
            return `${location.pathname}:index:${Array.prototype.indexOf.call(document.querySelectorAll('.ds-message'), msg)}`;
        }

        function header(root) {
            const hashed = root.querySelector(THINK_TITLE_SELECTOR);
            if (hashed && !hashed.closest(CONTENT + ", " + EXCLUDE) && isThinkTitleBar(hashed)) return hashed;
            for (const el of root.querySelectorAll('div, span, button')) {
                if (el.childElementCount || el.closest(CONTENT + ", " + EXCLUDE)) continue;
                const text = el.textContent.trim();
                if (text.length <= 48 && TITLE.test(text)) return el;
            }
            return null;
        }

        function directChild(root, node) {
            while (node.parentElement !== root) node = node.parentElement;
            return node;
        }

        // 同一标题下的思考段和中间的工具调用只能有一个滚动窗口。不能把回答一起裁掉。
        function unitFor(segment, msg) {
            let root = segment.parentElement;
            while (root) {
                const bar = root.closest(CONTENT) ? null : header(root);
                if (bar) {
                    const row = directChild(root, bar);
                    const pieces = [...root.querySelectorAll(CONTENT)].filter(el => !el.closest(EXCLUDE));
                    const first = directChild(root, pieces[0]);
                    const last = directChild(root, pieces[pieces.length - 1]);
                    const children = [...root.children];
                    if (children.indexOf(row) >= children.indexOf(first)) return null;
                    const bodies = children.slice(children.indexOf(first), children.indexOf(last) + 1);
                    if (bodies.some(el => el.matches('.ds-assistant-message-main-content') || el.querySelector('.ds-assistant-message-main-content'))) return null;
                    const box = first === last ? first : root;
                    if (box === root && children.length !== bodies.length + 1 && thinkDisplayMode === 'preview') return null;
                    return { msg, bar, row, box, bodies, pieces };
                }
                if (root === msg) break;
                root = root.parentElement;
            }
            return null;
        }

        function hidden({ pieces, msg }) {
            return pieces.every(piece => {
                for (let el = piece; el; el = el.parentElement) {
                    const style = getComputedStyle(el);
                    if (style.opacity === '0' || style.visibility === 'hidden' ||
                        (style.display === 'none' && !el.classList.contains('ds-think-title-only'))) return true;
                    if (el === msg) break;
                }
                return false;
            });
        }

        function host(msg) {
            const list = msg.closest('.ds-virtual-list');
            return list && list.scrollHeight > list.clientHeight ? list : document.scrollingElement;
        }

        function anchored(el, fn) {
            const before = el?.getBoundingClientRect().top;
            fn();
            if (!el?.isConnected) return;
            const dy = el.getBoundingClientRect().top - before;
            const scroll = host(el);
            if (scroll && Math.abs(dy) > 1) scroll.scrollTop += dy;
        }

        function release(state) {
            const { box, row, bodies } = state;
            box.classList.remove('ds-think-preview');
            row.classList.remove('ds-think-preview-head');
            bodies.forEach(el => el.classList.remove('ds-think-title-only'));
            active.delete(box);
        }

        // 只按滚动方向判断接管；流式追新写入的 scroll 事件到达时内容可能又增长了。
        function onScroll(event) {
            const el = event.target === document ? document.scrollingElement : event.target;
            for (const state of active.values()) {
                if (!el || state.scroll !== el) continue;
                if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) state.follow = true;
                else if (el.scrollTop < state.last - 1) state.follow = false;
                state.last = el.scrollTop;
            }
        }

        function follow(state) {
            const { scroll, box, pieces, user } = state;
            if (!scroll || !state.follow) return;
            if (user) {
                const bottom = scroll === document.scrollingElement ? window.innerHeight : scroll.getBoundingClientRect().bottom;
                const gap = pieces[pieces.length - 1].getBoundingClientRect().bottom - bottom;
                if (gap > 0) scroll.scrollTop += gap;
            } else {
                box.scrollTop = Math.max(0, box.scrollHeight - box.clientHeight);
            }
            state.last = scroll.scrollTop;
        }

        function refresh(msg, streaming) {
            try { refreshMessage(msg, streaming); }
            catch (error) { console.error('[DS Toolbox] 思考预览刷新失败', error); }
        }

        function refreshMessage(msg, streaming) {
            const stale = new Set();
            for (const state of active.values()) if (state.msg === msg) stale.add(state);
            const user = managedNodes.get(msg) === location.pathname || (managed.size > 0 && managed.has(signature(msg)));
            const title = !user && thinkDisplayMode === 'title';
            const seen = new Set();
            const units = [];
            for (const segment of msg.querySelectorAll(CONTENT)) {
                if (seen.has(segment) || segment.closest(EXCLUDE)) continue;
                const unit = unitFor(segment, msg);
                if (!unit) continue;
                const { box, row, pieces, bodies } = unit;
                units.push(unit);
                pieces.forEach(piece => seen.add(piece));
                const old = active.get(box);
                if (old && old.row === row && old.title === title && old.user === user &&
                    old.bodies.length === bodies.length && bodies.every((el, i) => old.bodies[i] === el)) {
                    stale.delete(old);
                }
            }
            // 新增工具调用时可能从单正文切换成平铺多段；先撤旧样式，避免覆盖新的标题模式。
            stale.forEach(release);
            for (const unit of units) {
                const { box, row, pieces, bodies, bar } = unit;
                if (hidden(unit) || (user && !/正在思考|思考中|Thinking/i.test(bar.textContent)) ||
                    (!user && !title && thinkPreviewMin > 0 && box.scrollHeight <= thinkPreviewMin)) {
                    if (active.has(box)) release(active.get(box));
                    continue;
                }
                const scroll = user ? host(msg) : title ? null : box;
                const state = active.get(box) || {};
                if (state.scroll !== scroll) {
                    state.last = scroll?.scrollTop;
                    state.follow = true;
                }
                Object.assign(state, unit, { user, title, scroll });
                active.set(box, state);
                if (title) {
                    bodies.forEach(el => el.classList.add('ds-think-title-only'));
                } else if (!user) {
                    box.classList.add('ds-think-preview');
                    if (box.contains(row)) row.classList.add('ds-think-preview-head');
                }
                if (streaming) follow(state);
            }
        }

        function click(event) {
            const target = event.target;
            const msg = target.closest?.('.ds-message');
            if (!msg || target.closest(CONTENT + ", " + EXCLUDE)) return;
            const states = [...active.values()].filter(item => item.msg === msg);
            const hit = states.find(item => item.row.contains(target));
            if (!hit) {
                const bar = header(msg);
                if (!bar || !(bar.contains(target) || (bar.parentElement !== msg && bar.parentElement.contains(target) && !bar.parentElement.querySelector(CONTENT)))) return;
            }
            // 仅在脚本真的截断了正文时，第一击改为完整展开；下次点击原样交给官网。
            const take = hit && !hit.user && !hidden(hit) &&
                (hit.title || hit.box.scrollHeight > hit.box.clientHeight + 1);
            if (take) {
                event.preventDefault();
                event.stopPropagation();
            }
            anchored(take ? hit.row : null, () => states.forEach(release));
            const key = signature(msg);
            if (key) managed.add(key);
            else managedNodes.set(msg, location.pathname);
            if (take) refresh(msg, false);
        }

        function onMutation(records, added) {
            if (!running) return;
            let prune = false;
            for (const record of records) {
                const el = record.type === 'characterData' ? record.target.parentElement : record.target;
                const msg = el?.closest?.('.ds-message');
                if (msg && !el.closest(EXCLUDE)) pending.add(msg);
                if (record.removedNodes?.length) prune = true;
            }
            for (const node of added) {
                if (node.matches('.ds-message')) pending.add(node);
                else if (node.childElementCount && !node.closest('.ds-message')) {
                    node.querySelectorAll('.ds-message').forEach(msg => pending.add(msg));
                }
            }
            if ((!prune && !pending.size) || timer !== null) return;
            timer = setTimeout(() => {
                timer = null;
                const batch = [...pending];
                pending.clear();
                for (const state of active.values()) if (!state.box.isConnected) release(state);
                for (const msg of batch) if (msg.isConnected) refresh(msg, true);
            }, 150);
        }

        function stop() {
            if (!running) return;
            running = false;
            clearTimeout(timer);
            timer = null;
            pending.clear();
            active.forEach(release);
            managed.clear();
            managedNodes = new WeakMap();
            document.removeEventListener('click', click, true);
            document.removeEventListener('scroll', onScroll, true);
            document.documentElement.style.removeProperty('--ds-think-preview-height');
        }

        function apply() {
            const anchor = [...active.values()].find(({ row }) => {
                const rect = row.getBoundingClientRect();
                return rect.bottom > 0 && rect.top < window.innerHeight;
            })?.row || document.elementFromPoint?.(window.innerWidth / 2, window.innerHeight / 2);
            anchored(anchor, () => {
                if (thinkDisplayMode === 'native') return stop();
                if (!running) {
                    running = true;
                    document.addEventListener('click', click, true);
                    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
                }
                document.documentElement.style.setProperty('--ds-think-preview-height', `${thinkPreviewHeight}px`);
                active.forEach(release);
                document.querySelectorAll('.ds-message').forEach(msg => refresh(msg, false));
            });
        }
        return { apply, onMutation, stop };
    })();
