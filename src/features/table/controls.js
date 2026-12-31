    function restoreButtonHostPosition(host) {
        if (!host || host.dataset.dsOrigPosition === undefined) return;
        if (host.querySelector('.table-internal-buttons')) return;   // 还有别的表格按钮在用
        host.style.position = host.dataset.dsOrigPosition;
        delete host.dataset.dsOrigPosition;
    }

    function disposeTableButtons(bc) {
        const host = bc.parentElement;
        const table = _tableOfBtns.get(bc);
        bc.disposeHover?.();
        bc.remove();
        _tableOfBtns.delete(bc);
        if (table && _btnsOfTable.get(table) === bc) {
            _btnsOfTable.delete(table);
            table.removeAttribute('data-internal-buttons-added');
        }
        restoreButtonHostPosition(host);
    }

    function removeTableButtons(table) {
        const bc = _btnsOfTable.get(table);
        if (bc) disposeTableButtons(bc);
        table.removeAttribute('data-internal-buttons-added');
    }

    // 相同数量不代表一一对应。热更新、克隆节点留下的无主组必须解除监听后重建。
    function dedupeTableButtons(root = document) {
        root.querySelectorAll('.table-internal-buttons').forEach(bc => {
            const table = _tableOfBtns.get(bc);
            if (!table?.isConnected || _btnsOfTable.get(table) !== bc
                || table.closest('.ds-markdown') !== bc.parentElement) disposeTableButtons(bc);
        });
    }

    function toggleTableButtons(enabled) {
        dedupeTableButtons();
        document.querySelectorAll('.ds-markdown table').forEach(enabled ? addButtonsToTable : removeTableButtons);
    }
