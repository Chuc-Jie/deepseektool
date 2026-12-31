    // 代码块背景加深：总开关 + 强度档位（仅接管浅色主题；深色主题保持官网原样）
    // 官网浅色下代码块为 #F9FAFB，几乎与白底无对比；这里加深并让顶部工具栏条同色、补 1px 底分隔线
    const CODE_BG_LEVEL_CLASS = { light: 'ds-code-bg-1', medium: 'ds-code-bg-2', strong: 'ds-code-bg-3' };
    function applyCodeBlockBg(on, level) {
        const html = document.documentElement;
        html.classList.toggle('ds-code-bg', !!on);
        Object.keys(CODE_BG_LEVEL_CLASS).forEach(k => html.classList.remove(CODE_BG_LEVEL_CLASS[k]));
        if (on) html.classList.add(CODE_BG_LEVEL_CLASS[level] || CODE_BG_LEVEL_CLASS.light);
    }
