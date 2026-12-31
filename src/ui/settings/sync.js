    runtime.register({
        id: 'settings',
        onExternalSettingsChange(changed) {
            if (!document.getElementById('ds-control-panel-overlay')) return;
            for (const key of changed) {
                if (key !== STORAGE_CODE_IMAGE_PREFS && settings.has(key)) { openControlPanel(); return; }
            }
        },
    });
