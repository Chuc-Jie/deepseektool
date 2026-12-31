    // ==================== 代码块导出为图片 ====================
    // 把单个代码块渲染成「窗口卡片」样式的图片：背景 + 窗口 chrome + 代码体（可选行号）。
    //
    // 关键设计（依据真实页面实测，见 .workbuddy/research/code-export-image-trace.md）：
    //   1. 官网高亮是 Prism token class（无内联色）→「浅色底 / 深色底」通过注入 CSS 覆盖实现；
    //   2. 官网 .token / .md-code-block 规则读不到 cssRules → 必须自建完整样式与 token 色板；
    //   3. 折叠态只是 max-height/overflow 的视觉裁剪，内容完整留在 DOM → 克隆后清样式即可拿全文，
    //      **绝不在原 DOM 上改动**（与表格导出同一条「克隆 + 隔离」原则）；
    //   4. 官网 pre 计算样式为 white-space:pre-wrap，但实测最宽行 829px < 内容宽 858px、未触发折行；
    //      导出统一强制 white-space:pre（不折行，卡片按最长行自适应宽），逻辑行 = 视觉行，行号 counter 1:1；
    //   5. 复用既有 html2canvas（@require）与「离屏 iframe 隔离」渲染手法，零新增依赖 / 零新增权限。
    const codeImageUnit = (() => {
        const source = createCodeImageSource();
        const theme = createCodeImageTheme();
        const preferences = createCodeImagePreferences(theme);
        const renderer = createCodeImageRenderer(source, theme);
        const output = createCodeImageOutput(renderer);
        return createCodeImageDialog(source, theme, preferences, renderer, output);
    })();

    runtime.register({
        id: 'code-image',
        onCodeImageExport: codeImageUnit.open,
    });
