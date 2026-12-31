    // PR #2：发送图标自校准。空闲时不轮询；仅生成中或有页面更新时采样。
    const replyReminder = (() => {
        let timer, route, idleIcon, running, idleTicks, lastGrowth, burstStart, tail, length;
        function reset() {
            clearTimeout(timer);
            timer = null;
            route = location.pathname;
            idleIcon = '';
            running = false;
            idleTicks = lastGrowth = burstStart = 0;
            tail = null;
            length = 0;
        }
        function schedule() {
            if (!notifyOnDone || timer != null) return;
            timer = setTimeout(() => {
                timer = null;
                try { sample(); }
                catch (error) { reset(); console.error('[DS Toolbox] 回复状态检测失败', error); }
            }, 250);
        }
        function finish() {
            running = false;
            idleTicks = lastGrowth = burstStart = 0;
            if (!document.hidden) return;
            // 不传输消息内容、会话地址或标题。扩展的可选权限由弹窗申请。
            if (IS_EXTENSION_INSTANCE) {
                chrome.runtime.sendMessage({ type: 'ds-reply-done' }).catch(error => console.warn('[DS Toolbox] 通知未发送', error));
            } else if (typeof GM_notification === 'function') {
                GM_notification({ title: 'DeepSeek', text: '回复已完成', timeout: 6000 });
            }
        }
        function sample() {
            if (route !== location.pathname) reset();
            const input = findComposerInput();
            const send = input && findComposerContainer(input)?.querySelector('[role=button].ds-button--primary');
            const now = Date.now();
            if (send) {
                const icon = send.querySelector('svg path')?.getAttribute('d');
                const disabled = send.classList.contains('ds-button--disabled') || send.getAttribute('aria-disabled') === 'true';
                const empty = !String(input.value ?? input.textContent).trim();
                if (!idleIcon && icon && (disabled || (!empty && !running))) idleIcon = icon;
                const busy = !disabled && (idleIcon && icon ? icon !== idleIcon : empty);
                if (busy) {
                    running = true;
                    idleTicks = 0;
                    lastGrowth = now;
                } else if (running && ++idleTicks >= 2) finish();
            } else {
                // 没有发送按钮时，只采信同一消息持续增长，避免虚拟列表换页误报。
                idleTicks = 0;
                const messages = document.querySelectorAll('.ds-message');
                const node = messages[messages.length - 1];
                const size = node?.textContent.length || 0;
                if (node && node === tail && size > length) {
                    if (!burstStart || now - lastGrowth > 1200) burstStart = now;
                    lastGrowth = now;
                    if (now - burstStart >= 5000) running = true;
                } else if (node !== tail) burstStart = 0;
                tail = node;
                length = size;
                if (running && now - lastGrowth >= 8000) finish();
            }
            if (running) schedule();
        }
        return { reset, schedule };
    })();
    runtime.register({
        id: 'reply-reminder',
        init() { replyReminder.reset(); replyReminder.schedule(); },
        onSettingsChange(has) {
            if (has(STORAGE_NOTIFY_DONE)) { replyReminder.reset(); replyReminder.schedule(); }
        },
        onMutation: replyReminder.schedule,
        destroy: replyReminder.reset,
    });
