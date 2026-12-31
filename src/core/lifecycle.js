    // 功能只声明自身需要的钩子。先注册，待所有模块就绪后再按顺序启动。
    function createRuntime() {
        const features = new Map();
        let active = null;
        function register(feature) {
            if (active || !feature.id || features.has(feature.id)) {
                throw new Error(`无效或重复注册：${feature.id}`);
            }
            features.set(feature.id, feature);
        }
        function call(feature, hook, arg) {
            try {
                const result = feature[hook]?.(arg);
                result?.catch?.(error => console.error(`[DS Toolbox] ${feature.id}.${hook}`, error));
            }
            catch (error) { console.error(`[DS Toolbox] ${feature.id}.${hook}`, error); }
        }
        function dispatch(hook, arg) {
            if (!active) return;
            for (const feature of features.values()) call(feature, hook, arg);
        }
        function start() {
            if (active) return;
            active = new AbortController();
            dispatch('init', active.signal);
        }
        function stop() {
            if (!active) return;
            active.abort();
            active = null;
            for (const feature of [...features.values()].reverse()) call(feature, 'destroy');
        }
        return { register, start, stop, dispatch };
    }
    const runtime = createRuntime();
