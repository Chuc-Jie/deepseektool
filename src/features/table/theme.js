    function applyTableThemeClass(mode) {
        const html = document.documentElement;
        html.classList.remove('ds-table-auto', 'ds-table-dual');
        html.classList.add(mode === 'auto' ? 'ds-table-auto' : 'ds-table-dual');
    }

    // 表头对齐：默认 auto 不动任何 text-align，保留 Markdown 的 `:--:` / `--:` 语义；
    // 只有用户显式选「水平居中」时才用类名接管，避免破坏「右对齐数字列」这类表格。
    function applyTableHeadAlign(mode) {
        document.documentElement.classList.toggle('ds-table-head-center', mode === 'center');
    }
