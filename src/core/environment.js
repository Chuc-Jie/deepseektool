    // 来源由构建闭包提供，页面标记只用于检测另一个实例。
    const IS_EXTENSION_INSTANCE = typeof DS_EXTENSION_BUILD !== 'undefined' && DS_EXTENSION_BUILD === true;
    const runtimeFlags = document.documentElement.dataset;
    const RUNTIME_CONFLICT = IS_EXTENSION_INSTANCE
        ? runtimeFlags.dsRuntime === 'userscript'
        : runtimeFlags.dsExtension === '1';
    if (IS_EXTENSION_INSTANCE) runtimeFlags.dsExtension = '1';
    else runtimeFlags.dsRuntime = 'userscript';
