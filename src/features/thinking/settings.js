    function reapplyThinkingSections() {
        if (thinkDisplayMode !== 'legacy') {
            stopLegacyThinking();
            removeThinkCssStyle();
            cleanupThinkState();
            thinkPreview.apply();
            return;
        }
        thinkPreview.stop();
        if (autoCollapseThinking) {
            bindThinkClickWatcher();
            // 两种模式互斥：模拟点击模式不需要 CSS 隐藏样式，切换时顺手清掉。
            if (simulateClickThinking) removeThinkCssStyle();
            else ensureThinkCssStyle();
            processAllThinkingSections();
        } else {
            // 关闭时移除 CSS 模式样式，并恢复被旧版本 inline display:none 隐藏的正文，
            // 保证「关闭即恢复」；已经由原生点击折叠的区域仍需用户手动展开（DeepSeek 自己管理状态）。
            stopThinking();
        }
    }
