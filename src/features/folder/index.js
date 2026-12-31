    // 文件夹管理复用核心观察器。仅在启用期间挂载页面元素和监听器。
    const folderUnit = (() => {
        const store = createFolderStore();
        const theme = createFolderTheme();
        const sidebar = createFolderSidebar(store, theme);
        const pin = createFolderPin(sidebar);
        const tree = createFolderTree(store, sidebar, theme);
        const menu = createFolderMenu(store, sidebar, theme, tree);
        const scheduler = createFolderScheduler(sidebar, tree, menu, pin);
        let active = false;

        function on() {
            if (active) return;
            active = true;
            menu.bind();
            window.addEventListener('popstate', scheduler.schedule);
            theme.injectCss();
            theme.applyTheme();
            if (pinGroupCollapsible) pin.bindPinClick();
            scheduler.schedule();
        }

        function off() {
            if (!active) return;
            active = false;
            window.removeEventListener('popstate', scheduler.schedule);
            scheduler.cancelSchedule();
            pin.resetPinCollapseUi();
            menu.destroy();
            tree.destroy();
            sidebar.destroy();
            theme.destroy();
        }

        function refreshData() {
            store.reload();
            pin.reload();
            if (!active) return;
            menu.closeFolderPopup();
            tree.hideConvTip();
            tree.setCollapsedUI();
            scheduler.invalidate();
        }

        return {
            on, off, refreshData, isDark: theme.isDark,
            schedule: scheduler.schedule, needsRefresh: scheduler.needsRefresh,
            setPinCollapsible: pin.setPinCollapsible,
        };
    })();

    runtime.register({
        id: 'folder',
        init() { if (folderManagerEnabled) folderUnit.on(); },
        onMutation({ records }) {
            if (!folderManagerEnabled) return;
            // needsRefresh 同时记录树的脏标记，不能在菜单变化处短路。
            let refresh = false;
            for (const record of records) if (folderUnit.needsRefresh(record)) refresh = true;
            if (refresh) folderUnit.schedule();
        },
        onSettingsChange(has) {
            if (has(STORAGE_FOLDER_MANAGER)) {
                if (folderManagerEnabled) folderUnit.on();
                else folderUnit.off();
            }
            if (has(STORAGE_PIN_COLLAPSIBLE)) folderUnit.setPinCollapsible(pinGroupCollapsible);
            if (has(STORAGE_FOLDER_DATA, STORAGE_PIN_COLLAPSED)) folderUnit.refreshData();
        },
        destroy() { folderUnit.off(); },
    });
