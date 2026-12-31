    // ==================== 发送快捷键：Ctrl+Enter 发送 / Enter 换行（可开关，默认关） ====================
    // 来自社区 PR（wha4up）并在 v4.7.0 复核。DeepSeek 原生为“Enter 发送、Shift+Enter 换行”；
    // 开启后：纯 Enter → stopPropagation 让官方改用“仅换行”；Ctrl/Cmd+Enter → 以不带修饰的 Enter 事件
    // 再次触发，让官方按 Enter(发送/换行)处理，从而在打字区按【Ctrl+Enter】等效发送。
    function createShortcut(target) {
        let enabled = false;
        function setEnabled(next) {
            if (enabled === next) return;
            enabled = next;
            if (enabled) target.addEventListener('keydown', onKey, true);
            else target.removeEventListener('keydown', onKey, true);
        }
        let forwarded = null;
        function onKey(e) {
            if (e === forwarded || e.target?.tagName !== 'TEXTAREA' || e.key !== 'Enter') return;
            if (e.isComposing || e.keyCode === 229) return;
            if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                e.stopPropagation();
                forwarded = new KeyboardEvent('keydown', {
                    key: 'Enter', code: 'Enter', keyCode: 13, which: 13,
                    bubbles: true, cancelable: true, composed: true,
                    ctrlKey: false, metaKey: false, shiftKey: false,
                });
                try { e.target.dispatchEvent(forwarded); } finally { forwarded = null; }
            } else if (!e.shiftKey) e.stopPropagation();
        }
        return { setEnabled };
    }
    const shortcut = createShortcut(document);
    runtime.register({
        id: 'shortcut',
        init(signal) {
            shortcut.setEnabled(ctrlEnterEnabled);
            document.addEventListener('ds-shortcut-change', () => shortcut.setEnabled(ctrlEnterEnabled), { signal });
        },
        onSettingsChange(has) { if (has(STORAGE_CTRL_ENTER)) shortcut.setEnabled(ctrlEnterEnabled); },
        destroy() { shortcut.setEnabled(false); },
    });
