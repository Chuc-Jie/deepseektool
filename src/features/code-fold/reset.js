    // 设置变动后的刷新函数
    function reapplyFoldToAllCodeBlocks() {
        document.querySelectorAll('pre').forEach(pre => {
            pre.removeAttribute('data-fold-processed');

            const wrapper = foldWrappers.get(pre);
            wrapper?.remove();
            foldWrappers.delete(pre);
            findButtonContainer(pre)?.querySelectorAll('.ds-fold-btn, .ds-code-export-btn')
                .forEach(b => b.remove());
            addFoldButtonToCodeBlock(pre);
        });
    }
