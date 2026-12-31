    // 最后接入观察器，避免初始化本身触发增量任务。
    runtime.register({
        id: 'observer',
        init(signal) {
            observeDOM(signal);
            document.addEventListener('ds-storage-error', () => {
                queueMicrotask(() => showToast('设置未保存，请刷新后重试', 5000));
            }, { signal });
            document.addEventListener('ds-storage-changed', syncSettings, { signal });
        },
    });

    function init() {
        runtime.start();
        if (RUNTIME_CONFLICT) {
            setTimeout(() => showToast('检测到扩展版和油猴脚本版同时运行，请只保留一个，避免按钮重复。', 8000), 1200);
        }
        window.addEventListener('pagehide', event => {
            // bfcache 的页面会原样恢复，保留对应的运行状态。
            if (!event.persisted) runtime.stop();
        });
    }
