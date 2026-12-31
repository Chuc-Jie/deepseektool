    // ==================== 对话导出（Markdown / JSON） ====================
    // 对话 → Markdown / JSON 的完整导出链路。
    //
    // 链路：提取（页面 DOM → 语义 DOM）→ 规范化（公式/代码/列表/表格/噪音）
    //       → 模板装饰 → 规则驱动转换（13 条规则，深度优先）→ 收尾归一 → Blob 下载
    // JSON 走同一条提取与转换管线，只是把结果装进「一条消息一条记录」的结构，不再套模板。
    //
    // 若干刻意的设计取舍：
    //   1. 自有属性统一带 data-ds-md-* 前缀，不与页面既有属性冲突；
    //   2. 只依赖页面自身的 DOM 结构，不依赖任何注入式的运行时状态；
    //   3. 转换引擎为自研规则表，不引入任何第三方 Markdown 库。
    const mdExportUnit = (() => {
        const common = createMdCommon();
        const content = createMdContent(common);
        const converter = createMdConverter(common);
        const templates = createMdTemplates(common);
        const preview = createMdPreview(common, content);
        const records = createMdRecords(common, content);
        const formats = createMdFormats(records, converter, content, templates);
        const dialog = createMdDialog(common, records, templates, preview);
        const selection = createMdSelection(common, content, records, dialog, formats);

        return {
            ...selection,
            clearPrefs: dialog.clearPrefs,
            buildMarkdown: formats.buildMarkdown,
            buildJson: formats.buildJson,
            SEL: common.SEL, ATTR: common.ATTR,
        };
    })();

    runtime.register({
        id: 'markdown',
        onConversationExport({ restart }) {
            if (restart) mdExportUnit.stopSelection();
            mdExportUnit.beginExportFlow();
        },
        onClearConversationExportPrefs() {
            mdExportUnit.clearPrefs();
            showToast('已清除记住的导出偏好');
        },
        onSettingsReset() {
            mdExportUnit.clearPrefs();
            mdExportUnit.stopSelection();
        },
        onSettingsChange(has) {
            if (has(STORAGE_MD_EXPORT_ENABLED) && !mdExportEnabled) mdExportUnit.stopSelection();
        },
        destroy() { if (mdExportUnit.isSelecting()) mdExportUnit.stopSelection(); },
    });
