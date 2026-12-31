    // ==================== 扩展环境：跨标签设置同步 ====================
    // gm-shim 监听 chrome.storage.onChanged 并派发该事件；userscript 不会触发，监听无副作用。
    function syncSettings(event) {
        const keys = event.detail?.keys;
        if (!Array.isArray(keys)) return;
        const changed = new Set(keys.filter(key => settingReaders.has(key)
            || key === STORAGE_FOLDER_DATA || key === STORAGE_PIN_COLLAPSED));
        if (!changed.size) return;
        loadSettings(changed);
        runtime.dispatch('onSettingsChange', (...keys) => keys.some(key => changed.has(key)));
    }
