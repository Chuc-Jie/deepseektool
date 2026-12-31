    // ==================== 菜单命令 ====================
    GM_registerMenuCommand('设置', openControlPanel);
    GM_registerMenuCommand('导出对话', () => {
        runtime.dispatch('onConversationExport', { restart: false });
    });
