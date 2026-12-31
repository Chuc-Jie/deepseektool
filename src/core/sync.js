    function dispatchSettings(changed) {
        runtime.dispatch('onSettingsChange', (...keys) => keys.some(key => changed.has(key)));
    }

    // 先更新整批设置，再通知功能，避免在半更新状态下重排页面。
    function saveSettings(entries) {
        const changed = new Set();
        for (const [key, value] of entries) {
            const def = settings.get(key);
            const normalized = normalizeSetting(def, value);
            try {
                GM_setValue(key, normalized);
            } catch {
                // 用户脚本管理器可能同步抛错。已保存的项仍需生效，面板按实际状态重建。
                if (changed.size) dispatchSettings(changed);
                runtime.dispatch('onExternalSettingsChange', new Set([...changed, key]));
                document.dispatchEvent(new CustomEvent('ds-storage-error'));
                return false;
            }
            def.assign(normalized);
            changed.add(key);
        }
        if (changed.size) dispatchSettings(changed);
        return true;
    }

    function saveSetting(key, value) {
        return saveSettings([[key, value]]);
    }

    function resetSettings() {
        if (!saveSettings(Array.from(settings, ([key, def]) => [key, def.fallback]))) return false;
        runtime.dispatch('onSettingsReset');
        return true;
    }

    // ==================== 扩展环境：跨标签设置同步 ====================
    // gm-shim 监听 chrome.storage.onChanged 并派发该事件；userscript 不会触发，监听无副作用。
    function syncSettings(event) {
        const keys = event.detail?.keys;
        if (!Array.isArray(keys)) return;
        const changed = new Set(keys.filter(key => settings.has(key)
            || key === STORAGE_FOLDER_DATA || key === STORAGE_PIN_COLLAPSED));
        if (!changed.size) return;
        loadSettings(changed);
        dispatchSettings(changed);
        runtime.dispatch('onExternalSettingsChange', changed);
    }
