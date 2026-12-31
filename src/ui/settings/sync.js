    runtime.register({
        id: 'settings',
        onSettingsChange(has) {
            if (!document.getElementById('ds-control-panel-overlay')) return;
            for (const key of settingReaders.keys()) {
                if (key !== STORAGE_CODE_IMAGE_PREFS && has(key)) { openControlPanel(); return; }
            }
        },
    });
