    // ==================== 统一控制面板 ====================
    function openControlPanel() {
        let renderWideWidth;
        function notifyShortcutChange() {
            const { CustomEvent } = document.defaultView;
            document.dispatchEvent(new CustomEvent('ds-shortcut-change', { detail: ctrlEnterEnabled }));
        }
        // 手动重开时取消上次重置安排的重建，避免替换正在操作的新面板。
        clearTimeout(openControlPanel._reopenTimer);
        const isExtensionRuntime = typeof IS_EXTENSION_INSTANCE !== 'undefined' && IS_EXTENSION_INSTANCE;
        const existingOverlay = document.getElementById('ds-control-panel-overlay');
        if (existingOverlay) existingOverlay.remove();
        _panelDepWatchers.length = 0;

        const overlay = document.createElement('div');
        overlay.id = 'ds-control-panel-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-label', 'DeepSeekTool 设置');

        const panel = document.createElement('div');
        panel.className = 'ds-panel';

        // 统一关闭：移除遮罩并恢复右下角设置入口（测试 harness 不含 FAB 函数，用 typeof 守卫）
        const closeOverlay = () => {
            if (document.getElementById(overlay.id) !== overlay) return;
            overlay.remove();
            _panelDepWatchers.length = 0;
            const fab = document.getElementById('ds-settings-fab');
            if (fab) fab.hidden = false;
            if (typeof scheduleSettingsFabPosition === 'function') scheduleSettingsFabPosition();
        };

        /* ===== 左侧导航 ===== */
        const sidebar = document.createElement('aside');
        sidebar.className = 'ds-p-sidebar';

        // 分区标题、图标及控件由下方 sections 统一注册。

        // 面板图标：内联 MDI path（Apache-2.0，见 THIRD_PARTY_NOTICES.md），
        // 生成本地矢量遮罩，颜色直接继承当前主题。
        const MDI_ICON_BODIES = {
            "brain": "<path fill=\"currentColor\" d=\"M21.33 12.91c.09 1.55-.62 3.04-1.89 3.95l.77 1.49c.23.45.26.98.06 1.45c-.19.47-.58.84-1.06 1l-.79.25a1.69 1.69 0 0 1-1.86-.55L14.44 18c-.89-.15-1.73-.53-2.44-1.1c-.5.15-1 .23-1.5.23c-.88 0-1.76-.27-2.5-.79c-.53.16-1.07.23-1.62.22c-.79.01-1.57-.15-2.3-.45a4.1 4.1 0 0 1-2.43-3.61c-.08-.72.04-1.45.35-2.11c-.29-.75-.32-1.57-.07-2.33C2.3 7.11 3 6.32 3.87 5.82c.58-1.69 2.21-2.82 4-2.7c1.6-1.5 4.05-1.66 5.83-.37c.42-.11.86-.17 1.3-.17c1.36-.03 2.65.57 3.5 1.64c2.04.53 3.5 2.35 3.58 4.47c.05 1.11-.25 2.2-.86 3.13c.07.36.11.72.11 1.09m-5-1.41c.57.07 1.02.5 1.02 1.07a1 1 0 0 1-1 1h-.63c-.32.9-.88 1.69-1.62 2.29c.25.09.51.14.77.21c5.13-.07 4.53-3.2 4.53-3.25a2.59 2.59 0 0 0-2.69-2.49a1 1 0 0 1-1-1a1 1 0 0 1 1-1c1.23.03 2.41.49 3.33 1.3c.05-.29.08-.59.08-.89c-.06-1.24-.62-2.32-2.87-2.53c-1.25-2.96-4.4-1.32-4.4-.4c-.03.23.21.72.25.75a1 1 0 0 1 1 1c0 .55-.45 1-1 1c-.53-.02-1.03-.22-1.43-.56c-.48.31-1.03.5-1.6.56c-.57.05-1.04-.35-1.07-.9a.97.97 0 0 1 .88-1.1c.16-.02.94-.14.94-.77c0-.66.25-1.29.68-1.79c-.92-.25-1.91.08-2.91 1.29C6.75 5 6 5.25 5.45 7.2C4.5 7.67 4 8 3.78 9c1.08-.22 2.19-.13 3.22.25c.5.19.78.75.59 1.29c-.19.52-.77.78-1.29.59c-.73-.32-1.55-.34-2.3-.06c-.32.27-.32.83-.32 1.27c0 .74.37 1.43 1 1.83c.53.27 1.12.41 1.71.4q-.225-.39-.39-.81a1.038 1.038 0 0 1 1.96-.68c.4 1.14 1.42 1.92 2.62 2.05c1.37-.07 2.59-.88 3.19-2.13c.23-1.38 1.34-1.5 2.56-1.5m2 7.47l-.62-1.3l-.71.16l1 1.25zm-4.65-8.61a1 1 0 0 0-.91-1.03c-.71-.04-1.4.2-1.93.67c-.57.58-.87 1.38-.84 2.19a1 1 0 0 0 1 1c.57 0 1-.45 1-1c0-.27.07-.54.23-.76c.12-.1.27-.15.43-.15c.55.03 1.02-.38 1.02-.92\"/>",
            "code-tags": "<path fill=\"currentColor\" d=\"m14.6 16.6l4.6-4.6l-4.6-4.6L16 6l6 6l-6 6zm-5.2 0L4.8 12l4.6-4.6L8 6l-6 6l6 6z\"/>",
            "folder-outline": "<path fill=\"currentColor\" d=\"M20 18H4V8h16m0-2h-8l-2-2H4c-1.11 0-2 .89-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2\"/>",
            "format-color-fill": "<path fill=\"currentColor\" d=\"M19 11.5s-2 2.17-2 3.5a2 2 0 0 0 2 2a2 2 0 0 0 2-2c0-1.33-2-3.5-2-3.5M5.21 10L10 5.21L14.79 10m1.77-1.06L7.62 0L6.21 1.41l2.38 2.38l-5.15 5.15c-.59.56-.59 1.53 0 2.12l5.5 5.5c.29.29.68.44 1.06.44s.77-.15 1.06-.44l5.5-5.5c.59-.59.59-1.56 0-2.12\"/>",
            "help-circle-outline": "<path fill=\"currentColor\" d=\"M11 18h2v-2h-2zm1-16A10 10 0 0 0 2 12a10 10 0 0 0 10 10a10 10 0 0 0 10-10A10 10 0 0 0 12 2m0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8s8 3.59 8 8s-3.59 8-8 8m0-14a4 4 0 0 0-4 4h2a2 2 0 0 1 2-2a2 2 0 0 1 2 2c0 2-3 1.75-3 5h2c0-2.25 3-2.5 3-5a4 4 0 0 0-4-4\"/>",
            "image-multiple-outline": "<path fill=\"currentColor\" d=\"M21 17H7V3h14m0-2H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V3a2 2 0 0 0-2-2M3 5H1v16a2 2 0 0 0 2 2h16v-2H3m12.96-10.71l-2.75 3.54l-1.96-2.36L8.5 15h11z\"/>",
            "information-outline": "<path fill=\"currentColor\" d=\"M11 9h2V7h-2m1 13c-4.41 0-8-3.59-8-8s3.59-8 8-8s8 3.59 8 8s-3.59 8-8 8m0-18A10 10 0 0 0 2 12a10 10 0 0 0 10 10a10 10 0 0 0 10-10A10 10 0 0 0 12 2m-1 15h2v-6h-2z\"/>",
            "language-markdown": "<path fill=\"currentColor\" d=\"M20.56 18H3.44C2.65 18 2 17.37 2 16.59V7.41C2 6.63 2.65 6 3.44 6h17.12c.79 0 1.44.63 1.44 1.41v9.18c0 .78-.65 1.41-1.44 1.41M6.81 15.19v-3.66l1.92 2.35l1.92-2.35v3.66h1.93V8.81h-1.93l-1.92 2.35l-1.92-2.35H4.89v6.38zM19.69 12h-1.92V8.81h-1.92V12h-1.93l2.89 3.28z\"/>",
            "monitor": "<path fill=\"currentColor\" d=\"M21 16H3V4h18m0-2H3c-1.11 0-2 .89-2 2v12a2 2 0 0 0 2 2h7v2H8v2h8v-2h-2v-2h7a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2\"/>",
            "send": "<path fill=\"currentColor\" d=\"m2 21l21-9L2 3v7l15 2l-15 2z\"/>",
            "table-large": "<path fill=\"currentColor\" d=\"M4 3h16a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2m0 4v3h4V7zm6 0v3h4V7zm10 3V7h-4v3zM4 12v3h4v-3zm0 8h4v-3H4zm6-8v3h4v-3zm0 8h4v-3h-4zm10 0v-3h-4v3zm0-8h-4v3h4z\"/>",
            "cog": "<path fill=\"currentColor\" d=\"M12 15.5A3.5 3.5 0 0 1 8.5 12A3.5 3.5 0 0 1 12 8.5a3.5 3.5 0 0 1 3.5 3.5a3.5 3.5 0 0 1-3.5 3.5m7.43-2.53c.04-.32.07-.64.07-.97s-.03-.66-.07-1l2.11-1.63c.19-.15.24-.42.12-.64l-2-3.46c-.12-.22-.39-.31-.61-.22l-2.49 1c-.52-.39-1.06-.73-1.69-.98l-.37-2.65A.506.506 0 0 0 14 2h-4c-.25 0-.46.18-.5.42l-.37 2.65c-.63.25-1.17.59-1.69.98l-2.49-1c-.22-.09-.49 0-.61.22l-2 3.46c-.13.22-.07.49.12.64L4.57 11c-.04.34-.07.67-.07 1s.03.65.07.97l-2.11 1.66c-.19.15-.25.42-.12.64l2 3.46c.12.22.39.3.61.22l2.49-1.01c.52.4 1.06.74 1.69.99l.37 2.65c.04.24.25.42.5.42h4c.25 0 .46-.18.5-.42l.37-2.65c.63-.26 1.17-.59 1.69-.99l2.49 1.01c.22.08.49 0 .61-.22l2-3.46c.12-.22.07-.49-.12-.64z\"/>",
            "github": "<path fill=\"currentColor\" d=\"M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5c.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34c-.46-1.16-1.11-1.47-1.11-1.47c-.91-.62.07-.6.07-.6c1 .07 1.53 1.03 1.53 1.03c.87 1.52 2.34 1.07 2.91.83c.09-.65.35-1.09.63-1.34c-2.22-.25-4.55-1.11-4.55-4.92c0-1.11.38-2 1.03-2.71c-.1-.25-.45-1.29.1-2.64c0 0 .84-.27 2.75 1.02c.79-.22 1.65-.33 2.5-.33s1.71.11 2.5.33c1.91-1.29 2.75-1.02 2.75-1.02c.55 1.35.2 2.39.1 2.64c.65.71 1.03 1.6 1.03 2.71c0 3.82-2.34 4.66-4.57 4.91c.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2\"/>",
            "web": "<path fill=\"currentColor\" d=\"M16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2m-5.15 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8.03 8.03 0 0 1-4.33 3.56M14.34 14H9.66c-.1-.66-.16-1.32-.16-2s.06-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2M12 19.96c-.83-1.2-1.5-2.53-1.91-3.96h3.82c-.41 1.43-1.08 2.76-1.91 3.96M8 8H5.08A7.92 7.92 0 0 1 9.4 4.44C8.8 5.55 8.35 6.75 8 8m-2.92 8H8c.35 1.25.8 2.45 1.4 3.56A8 8 0 0 1 5.08 16m-.82-2C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2M12 4.03c.83 1.2 1.5 2.54 1.91 3.97h-3.82c.41-1.43 1.08-2.77 1.91-3.97M18.92 8h-2.95a15.7 15.7 0 0 0-1.38-3.56c1.84.63 3.37 1.9 4.33 3.56M12 2C6.47 2 2 6.5 2 12a10 10 0 0 0 10 10a10 10 0 0 0 10-10A10 10 0 0 0 12 2\"/>",
            "shield-check-outline": "<path fill=\"currentColor\" d=\"M21 11c0 5.55-3.84 10.74-9 12c-5.16-1.26-9-6.45-9-12V5l9-4l9 4zm-9 10c3.75-1 7-5.46 7-9.78V6.3l-7-3.12L5 6.3v4.92C5 15.54 8.25 20 12 21m-2-4l-4-4l1.41-1.41L10 14.17l6.59-6.59L18 9\"/>",
        };
        function mdiIconDataUrl(name, color) {
            const body = MDI_ICON_BODIES[name];
            if (!body) return '';
            const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" color="'
                + color + '" fill="' + color + '">' + body + '</svg>';
            return 'data:image/svg+xml,' + encodeURIComponent(svg);
        }
        function makeIconImg(name, cls) {
            const icon = document.createElement('span');
            icon.className = cls;
            icon.setAttribute('aria-hidden', 'true');
            icon.style.backgroundColor = 'currentColor';
            const mask = `url("${mdiIconDataUrl(name, 'black')}") center / contain no-repeat`;
            icon.style.webkitMask = mask;
            icon.style.mask = mask;
            return icon;
        }

        // 外链卡片（帮助/关于页）：整卡可点跳外链，target=_blank
        function createLinkCard(title, desc, href, iconName) {
            const a = document.createElement('a');
            a.className = 'ds-link-card';
            a.href = href;
            a.target = '_blank';
            a.rel = 'noopener';
            a.appendChild(makeIconImg(iconName, 'ds-link-card-ic'));
            const tx = document.createElement('span');
            tx.className = 'ds-link-card-tx';
            const t = document.createElement('span');
            t.className = 'ds-link-card-title';
            t.textContent = title;
            tx.appendChild(t);
            if (desc) {
                const d = document.createElement('span');
                d.className = 'ds-link-card-desc';
                d.textContent = desc;
                tx.appendChild(d);
            }
            a.appendChild(tx);
            return a;
        }
        function createLinkCardGrid(cards) {
            const g = document.createElement('div');
            g.className = 'ds-link-grid';
            cards.forEach(c => g.appendChild(c));
            return g;
        }

        const logo = document.createElement('div');
        logo.className = 'ds-p-logo';
        const logoIc = document.createElement('span');
        logoIc.className = 'ds-p-logo-ic';
        // 品牌标记：齿轮作为后景，官方鲸鱼完整保留为前景主体。
        // 鲸鱼 path 未做任何修改，仅缩放/平移；与扩展图标 / popup 头图同源。
        const BRAND_ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
            + '<defs><clipPath id="whaleClip"><rect x="0" y="0" width="35" height="26"/></clipPath></defs>'
            + '<g transform="rotate(-18 256 256)">'
            + '<path d="M60 256 A196 62 0 0 1 452 256" fill="none" stroke="#aebfff" stroke-width="12"/>'
            + '<rect x="243" y="168" width="26" height="32" rx="8" fill="#aebfff"/>'
            + '<rect x="46" y="243" width="32" height="26" rx="8" fill="#aebfff"/>'
            + '<rect x="105" y="197" width="24" height="30" rx="8" fill="#aebfff" transform="rotate(-45 117 212)"/>'
            + '<rect x="383" y="197" width="24" height="30" rx="8" fill="#aebfff" transform="rotate(45 395 212)"/>'
            + '</g>'
            + '<g transform="translate(112 149) scale(8.2)">'
            + '<g clip-path="url(#whaleClip)">'
            + '<path fill="#ffffff" d="M33.615 2.598c-.36-.176-.515.16-.726.33-.072.055-.132.127-.193.193-.526.562-1.14.93-1.943.887-1.174-.067-2.176.302-3.062 1.2-.188-1.107-.814-1.767-1.766-2.191-.498-.22-1.002-.441-1.35-.92-.244-.341-.31-.721-.433-1.096-.077-.226-.154-.457-.415-.496-.282-.044-.393.193-.504.391-.443.81-.614 1.702-.598 2.605.04 2.033.898 3.652 2.603 4.803.193.132.243.264.182.457-.116.397-.254.782-.376 1.179-.078.253-.194.308-.465.198-.936-.391-1.744-.97-2.458-1.669-1.213-1.173-2.31-2.467-3.676-3.48a16.254 16.254 0 0 0-.975-.668c-1.395-1.354.183-2.467.548-2.599.382-.138.133-.612-1.102-.606-1.234.005-2.364.42-3.803.97a4.34 4.34 0 0 1-.66.193 13.577 13.577 0 0 0-4.08-.143c-2.667.297-4.799 1.558-6.365 3.712C.116 8.436-.327 11.378.215 14.444c.57 3.233 2.22 5.91 4.755 8.002 2.63 2.17 5.658 3.233 9.113 3.03 2.098-.122 4.434-.403 7.07-2.633.664.33 1.362.463 2.518.562.892.083 1.75-.044 2.414-.182 1.04-.22.97-1.184.593-1.36-3.05-1.421-2.38-.843-2.99-1.311 1.55-1.834 3.918-5.093 4.648-9.531.072-.49.164-1.18.153-1.577-.006-.242.05-.336.326-.364a5.903 5.903 0 0 0 2.187-.672c1.977-1.08 2.774-2.853 2.962-4.978.028-.325-.006-.661-.35-.832ZM16.39 21.73c-2.956-2.324-4.39-3.089-4.982-3.056-.554.033-.454.667-.332 1.08.127.407.293.688.526 1.046.16.237.271.59-.161.854-.952.589-2.607-.198-2.685-.237-1.927-1.134-3.537-2.632-4.673-4.68-1.096-1.972-1.733-4.087-1.838-6.345-.028-.545.133-.738.676-.837A6.643 6.643 0 0 1 5.086 9.5c3.017.441 5.586 1.79 7.74 3.927 1.229 1.217 2.159 2.671 3.116 4.092 1.02 1.509 2.115 2.946 3.51 4.125.494.413.887.727 1.263.958-1.135.127-3.028.154-4.324-.87v-.002Zm1.417-9.114a.434.434 0 0 1 .587-.408c.06.022.117.055.16.105a.426.426 0 0 1 .122.303.434.434 0 0 1-.437.435.43.43 0 0 1-.432-.435Zm4.402 2.257c-.283.116-.565.215-.836.226-.421.022-.88-.149-1.13-.358-.387-.325-.664-.506-.78-1.073-.05-.242-.022-.617.022-.832.1-.463-.011-.76-.338-1.03-.265-.22-.603-.28-.974-.28a.8.8 0 0 1-.36-.11c-.155-.078-.283-.27-.161-.508.039-.077.227-.264.271-.297.504-.286 1.085-.193 1.623.022.498.204.875.578 1.417 1.107.553.639.653.815.968 1.295.25.374.476.76.632 1.2.094.275-.028.5-.354.638Z"/>'
            + '</g>'
            + '</g>'
            + '<g transform="rotate(-18 256 256)">'
            + '<path d="M60 256 A196 62 0 0 0 452 256" fill="none" stroke="#ffffff" stroke-width="14"/>'
            + '<rect x="243" y="312" width="26" height="32" rx="8" fill="#ffffff"/>'
            + '<rect x="434" y="243" width="32" height="26" rx="8" fill="#ffffff"/>'
            + '<rect x="105" y="285" width="24" height="30" rx="8" fill="#ffffff" transform="rotate(45 117 300)"/>'
            + '<rect x="383" y="285" width="24" height="30" rx="8" fill="#ffffff" transform="rotate(-45 395 300)"/>'
            + '</g>'
            + '</svg>';
        const brandImg = document.createElement('img');
        brandImg.className = 'ds-p-logo-ic-img';
        brandImg.alt = '';
        brandImg.draggable = false;
        brandImg.src = 'data:image/svg+xml,' + encodeURIComponent(BRAND_ICON_SVG);
        logoIc.appendChild(brandImg);
        const logoTx = document.createElement('div');
        logoTx.className = 'ds-p-logo-tx';
        logoTx.innerHTML = '<div class="ds-p-logo-t">设置</div><div class="ds-p-logo-s">DeepSeek 功能增强工具箱</div>';
        logo.appendChild(logoIc);
        logo.appendChild(logoTx);
        sidebar.appendChild(logo);

        function createNavButton(item) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'ds-p-nav';
            btn.dataset.target = item.key;

            const bd = document.createElement('span');
            bd.className = 'ds-p-nav-bd';
            bd.appendChild(makeIconImg(item.icon, 'ds-p-nav-ic'));
            const lab = document.createElement('span');
            lab.className = 'ds-p-nav-label';
            lab.textContent = item.label;
            bd.appendChild(lab);

            btn.appendChild(bd);
            btn.addEventListener('click', () => showPage(item.key));
            return btn;
        }
        panel.appendChild(sidebar);

        /* ===== 右侧主区 ===== */
        const main = document.createElement('div');
        main.className = 'ds-p-main';

        const topbar = document.createElement('div');
        topbar.className = 'ds-p-topbar';
        const closeX = document.createElement('button');
        closeX.type = 'button';
        closeX.className = 'ds-p-close';
        closeX.textContent = '✕';
        closeX.setAttribute('aria-label', '关闭设置');
        closeX.addEventListener('click', closeOverlay);
        topbar.appendChild(closeX);
        const scroll = document.createElement('div');
        scroll.className = 'ds-p-scroll';
        scroll.appendChild(topbar);

        /* ===== 分区定义（控件工厂返回完整行式 .ds-setting-item） ===== */
        // 关于页版本：扩展发行线独立（manifest.version），userscript 仍显示脚本版本。
        // 不硬编码扩展版本，避免每次发版漏改；userscript 环境读不到 chrome.runtime 时回退 5.10.0。
        const aboutVersion = (() => {
            if (isExtensionRuntime) {
                try {
                    const v = typeof chrome !== 'undefined' && chrome.runtime
                        && typeof chrome.runtime.getManifest === 'function'
                        ? chrome.runtime.getManifest().version
                        : '';
                    if (v) return v;
                } catch (e) { /* 忽略：回退到脚本版本 */ }
            }
            return '5.10.0';
        })();

        function createExportAction(label, description, action, onClick) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'ds-md-export-run';
            button.textContent = action;
            button.addEventListener('click', onClick);
            return createSettingRow(label, description, button);
        }

        // 数组顺序就是导航顺序；divider 在该分区前插入分隔线。
        const sections = [
            { key: 'fold', icon: 'code-tags', label: '代码块', sub: '折叠 · 外观 · 导出', build: () => [
                createNumberSetting('超过多少行自动折叠', '代码超过这个行数就自动收起；填 0 表示不自动折叠', '行', foldThreshold, value => {
                    foldThreshold = value;
                    GM_setValue(STORAGE_FOLD_THRESHOLD, value);
                    reapplyFoldToAllCodeBlocks();
                    showToast(value === 0 ? '已关闭自动折叠' : `超过 ${value} 行会自动折叠`);
                }),
                createNumberSetting('折叠后显示几行', '折叠后保留几行内容；填 0 表示完全隐藏', '行', previewLines, value => {
                    previewLines = value;
                    enablePreviewLines = value > 0;
                    GM_setValue(STORAGE_PREVIEW_LINES, value);
                    reapplyFoldToAllCodeBlocks();
                    showToast(value === 0 ? '折叠内容已完全隐藏' : `折叠后保留 ${value} 行`);
                }),
                createToggleSetting('加深代码块背景', '浅色主题下把代码块底色加深一点，和页面区分更明显（深色主题不受影响）', codeBgEnhance, checked => {
                    codeBgEnhance = checked;
                    GM_setValue(STORAGE_CODE_BG, checked);
                    applyCodeBlockBg(checked, codeBgLevel);
                    showToast(`代码块背景加深已${checked ? '开启' : '关闭'}`);
                }),
                createSelectSetting('加深强度', '选择底色加深的程度（只影响浅色主题）', [
                    { value: 'light', label: '轻微（#F3F4F6）' },
                    { value: 'medium', label: '中等（#EEF1F5）' },
                    { value: 'strong', label: '明显（#E9EDF2）' },
                ], codeBgLevel, value => {
                    codeBgLevel = value;
                    GM_setValue(STORAGE_CODE_BG_LEVEL, value);
                    applyCodeBlockBg(codeBgEnhance, value);
                    showToast('代码块背景强度已更新');
                }, () => !codeBgEnhance),
                createToggleSetting('代码块导出为图片按钮', '在代码块右上角显示「导出」按钮，可以把代码另存为图片，或直接复制图片', codeExportEnabled, checked => {
                    codeExportEnabled = checked;
                    GM_setValue(STORAGE_CODE_EXPORT_ENABLED, checked);
                    applyCodeExportButtons(checked);
                    showToast(`代码块导出按钮已${checked ? '开启' : '关闭'}`);
                }),
            ] },
            { key: 'table', icon: 'table-large', label: '表格优化导出', sub: '宽度修复 · 主题配色 · PNG / CSV / Markdown 导出', build: () => [
                createToggleSetting('表格导出按钮', '鼠标移到表格上时，显示导出按钮', tableButtonsEnabled, checked => {
                    tableButtonsEnabled = checked;
                    GM_setValue(STORAGE_TABLE_BUTTONS_ENABLED, checked);
                    toggleTableButtons(checked);
                    showToast(`表格导出按钮已${checked ? '开启' : '关闭'}`);
                }),
                createToggleSetting('持续显示导出按钮', '不移动鼠标也一直显示按钮（需要先开启上一项）', tableButtonsAlways, checked => {
                    tableButtonsAlways = checked;
                    GM_setValue(STORAGE_TABLE_BUTTONS_ALWAYS, checked);
                    setTableButtonsAlways(checked);
                    showToast(`导出按钮已改为${checked ? '常显' : '悬停显示'}`);
                }, () => !tableButtonsEnabled),
                createSelectSetting('表格主题适配', '自动：浅色和深色主题都能用 · 双模式：分别针对浅色/深色优化', [
                    { value: 'auto', label: '自动适应' },
                    { value: 'dual', label: '双模式（浅色 / 深色）' },
                ], tableThemeMode, value => {
                    tableThemeMode = value;
                    GM_setValue(STORAGE_TABLE_THEME_MODE, value);
                    applyTableThemeClass(value);
                    showToast(`表格主题已切换为${value === 'auto' ? '自动适应' : '双模式'}`);
                }),
                createSelectSetting('表头对齐', '跟随内容：保留表格原来的对齐方式 · 水平居中：所有表头文字居中', [
                    { value: 'auto', label: '跟随内容对齐' },
                    { value: 'center', label: '水平居中' },
                ], tableHeadAlign, value => {
                    tableHeadAlign = value;
                    GM_setValue(STORAGE_TABLE_HEAD_ALIGN, value);
                    applyTableHeadAlign(value);
                    showToast(value === 'center' ? '表头已居中' : '表头跟随内容对齐');
                }),
                createSelectSetting('列宽方式', '智能：按内容多少分配宽度 · 均分：每列一样宽，看起来更整齐', [
                    { value: 'smart', label: '智能（推荐）' },
                    { value: 'equal', label: '均分列宽' },
                ], tableWidthAlgo, value => {
                    tableWidthAlgo = value;
                    GM_setValue(STORAGE_TABLE_WIDTH_ALGO, value);
                    document.querySelectorAll('.ds-markdown table').forEach(t => applyTableStyles(t));
                    showToast(value === 'smart'
                        ? '列宽已改为智能分配（「表格宽度 / 列过多时」重新生效）'
                        : '列宽已改为均分（「表格宽度 / 列过多时」暂不生效）');
                }),
                createSelectSetting('表格宽度', '铺满：占满整行 · 紧凑：内容少时表格自动收窄', [
                    { value: 'fill', label: '铺满整行' },
                    { value: 'compact', label: '内容紧凑' },
                ], tableFill, value => {
                    tableFill = value;
                    GM_setValue(STORAGE_TABLE_FILL, value);
                    document.querySelectorAll('.ds-markdown table').forEach(t => applyTableStyles(t));
                    showToast(value === 'compact' ? '表格将随内容收窄' : '表格将铺满整行');
                }, () => tableWidthAlgo !== 'smart'),
                createSelectSetting('列过多时', '滚动：列太多时左右滑动查看 · 压缩：把列继续压窄，不出现滚动条', [
                    { value: 'scroll', label: '横向滚动' },
                    { value: 'squeeze', label: '压缩进容器' },
                ], tableOverflow, value => {
                    tableOverflow = value;
                    GM_setValue(STORAGE_TABLE_OVERFLOW, value);
                    document.querySelectorAll('.ds-markdown table').forEach(t => applyTableStyles(t));
                    showToast(value === 'scroll' ? '列过多时将横向滚动' : '列过多时将压缩进容器');
                }, () => tableWidthAlgo !== 'smart'),
                createToggleSetting('导出保留引用角标', 'Markdown 和 CSV 保留角标与链接；PNG 始终隐藏角标', tableKeepCitations, checked => {
                    tableKeepCitations = checked;
                    GM_setValue(STORAGE_TABLE_KEEP_CITATIONS, checked);
                }),
                createToggleSetting('导出图片圆角', '导出的图片四角是圆角；关闭后为直角（只影响 PNG 图片）', tableExportRounded, checked => {
                    tableExportRounded = checked;
                    GM_setValue(STORAGE_TABLE_EXPORT_ROUNDED, checked);
                    showToast(`导出图片圆角已${checked ? '开启' : '关闭'}`);
                }),
            ] },
            { key: 'mdexport', icon: 'language-markdown', label: '对话导出', sub: '勾选内容 → 选格式（Markdown / JSON）→ 导出 .md / .json', build: () => [
                createToggleSetting('启用对话导出', '开启后可以勾选消息导出；关闭后相关入口都会隐藏', mdExportEnabled, checked => {
                    mdExportEnabled = checked;
                    GM_setValue(STORAGE_MD_EXPORT_ENABLED, checked);
                    if (!checked) mdExportUnit.stopSelection();
                    showToast(`对话导出已${checked ? '开启' : '关闭'}`);
                }),
                createToggleSetting('文件名附加日期', '在文件名后加上导出时间，避免多次导出重名', mdExportAppendDate, checked => {
                    mdExportAppendDate = checked;
                    GM_setValue(STORAGE_MD_EXPORT_APPEND_DATE, checked);
                    showToast(checked ? '文件名将附加日期' : '文件名不带日期');
                }, () => !mdExportEnabled),
                createExportAction('选择内容并导出', '进入勾选模式：手动勾选想导出的消息，点「导出选中 (n)」后在弹窗里选择导出格式（Markdown / JSON），Markdown 再选内容模板', '开始选择', () => {
                    if (!mdExportEnabled) { showToast('请先开启「启用对话导出」'); return; }
                    if (mdExportUnit.isSelecting()) mdExportUnit.stopSelection();
                    closeOverlay();          // 关掉设置面板，让位给勾选态
                    mdExportUnit.beginExportFlow();
                }),
                createExportAction('已记住的导出偏好', '上次勾选「记住我的选择」后保存的内容选项与模板；清除后弹窗将回到默认值', '清除记忆', () => {
                    mdExportUnit.clearPrefs();
                    showToast('已清除记住的导出偏好');
                }),
            ] },
            { key: 'thinking', icon: 'brain', label: 'AI 思考显示', sub: '预览、标题或原生显示', build: () => [
                createSelectSetting('思考过程', '预览跟随新内容，向上滚动可暂停跟随。兼容模式沿用原有折叠设置。', [
                    { value: 'preview', label: '定高预览' },
                    { value: 'title', label: '只显示标题' },
                    { value: 'native', label: '跟随官网' },
                    { value: 'legacy', label: '兼容模式' },
                ], thinkDisplayMode, value => {
                    thinkDisplayMode = value;
                    GM_setValue(STORAGE_THINK_DISPLAY, value);
                    reapplyThinkingSections();
                }),
                createNumberSetting('预览最小高度', '不超过此高度不限制正文，填 0 表示始终使用预览', 'px', thinkPreviewMin, value => {
                    thinkPreviewMin = value;
                    GM_setValue(STORAGE_THINK_PREVIEW_MIN, value);
                    reapplyThinkingSections();
                }, { disabled: () => thinkDisplayMode !== 'preview' }),
                createNumberSetting('预览窗口最高高度', '可设置为 80–500 px', 'px', thinkPreviewHeight, value => {
                    thinkPreviewHeight = value;
                    GM_setValue(STORAGE_THINK_PREVIEW_HEIGHT, value);
                    reapplyThinkingSections();
                }, { min: 80, max: 500, disabled: () => thinkDisplayMode !== 'preview' }),
                createToggleSetting('自动折叠思考区域', 'AI 思考时自动收起「思考过程」；点标题可以展开，展开后本次不会自动收起', autoCollapseThinking, checked => {
                    autoCollapseThinking = checked;
                    GM_setValue(STORAGE_AUTO_COLLAPSE_THINKING, checked);
                    reapplyThinkingSections();
                    showToast(`自动折叠思考区域已${checked ? '开启' : '关闭'}${checked ? '' : '；已折叠的区域需手动展开'}`);
                }, () => thinkDisplayMode !== 'legacy'),
                createSettingNote('向上滚动时内容可能轻微跳动：这是 DeepSeek 页面加载更早消息时的正常现象，和本功能无关，目前无法消除。'),
                createToggleSetting('点击标题折叠', '开启后模拟点击标题来折叠，和官网交互一致；关闭后直接隐藏正文，点标题仍然可以展开', simulateClickThinking, checked => {
                    simulateClickThinking = checked;
                    GM_setValue(STORAGE_SIMULATE_CLICK_THINKING, checked);
                    // 切换折叠方式时清掉上一种方式留下的痕迹（CSS data / 用户豁免），再按新模式重新接管，
                    // 否则 CSS 模式隐藏的正文会卡在「有 data 标记 → 不处理 → 也不显示」的状态。
                    cleanupThinkState();
                    reapplyThinkingSections();
                    showToast(`模拟点击折叠已${checked ? '开启' : '关闭'}`);
                }, () => thinkDisplayMode !== 'legacy' || !autoCollapseThinking),
            ] },
            { key: 'wide', icon: 'monitor', label: '宽屏模式', sub: '消息区加宽，宽度可调', build: () => [
                createToggleSetting('启用宽屏布局', '消息区扩展至全宽，减少左右留白', wideScreen, checked => {
                    if (checked && wideScreenWidth === WIDE_WIDTH_MIN) {
                        commitWideWidth(WIDE_WIDTH_DEFAULT);
                        renderWideWidth(wideScreenWidth);
                        return;
                    }
                    wideScreen = checked;
                    GM_setValue(STORAGE_WIDE_SCREEN, checked);
                    applyWideScreen(checked);
                    showToast(`宽屏模式已${checked ? '开启' : '关闭'}`);
                }),
                createRangeSetting('宽屏宽度', '也可拖动聊天区两侧的短线；调至 840px 仍保持宽屏，双击短线关闭宽屏。实际宽度受窗口限制', {
                    min: WIDE_WIDTH_MIN, max: WIDE_WIDTH_MAX, step: WIDE_WIDTH_STEP, unit: 'px',
                    bindValue: render => { renderWideWidth = render; },
                }, wideScreenWidth, value => {
                    previewWideWidth(value, false);
                }, value => {
                    commitWideWidth(value);
                    overlay.querySelector('[data-page="wide"] input[type="checkbox"]').checked = wideScreen;
                    showToast(`宽屏宽度：${value}px`);
                }, () => !wideScreen),
            ] },
            { key: 'chat', icon: 'send', label: '聊天发送', sub: '回车发送与快捷键', build: () => [
                ...(isExtensionRuntime ? [createSettingNote('回复完成提醒可在浏览器工具栏的扩展菜单中开启，需允许系统通知。')] : [
                    createToggleSetting('回复完成提醒', '仅在后台标签页提醒，不显示会话标题或内容。需脚本管理器支持系统通知。', notifyOnDone, checked => {
                        notifyOnDone = checked;
                        GM_setValue(STORAGE_NOTIFY_DONE, checked);
                        replyReminder.reset();
                        replyReminder.schedule();
                    }, () => typeof GM_notification !== 'function'),
                ]),
                createToggleSetting('Ctrl+Enter 发送', '开启后 Ctrl+Enter 发送、Enter 换行；关闭后恢复官网默认（Enter 发送）', ctrlEnterEnabled, checked => {
                    ctrlEnterEnabled = checked;
                    notifyShortcutChange();
                    GM_setValue(STORAGE_CTRL_ENTER, checked);
                    if (!checked) showToast('已恢复 Enter 发送，Shift+Enter 换行');
                    else showToast('已开启 Ctrl+Enter 发送，Enter 换行');
                }),
            ] },
            { key: 'folder', icon: 'folder-outline', label: '对话文件夹', sub: '左侧历史栏分组管理（可选模块）', build: () => [
                createToggleSetting('启用文件夹分组', '在左侧对话历史里增加文件夹分组，可以通过会话旁的 ⋯ 菜单移动；关闭后会隐藏分组和标签，重新开启时恢复', folderManagerEnabled, checked => {
                    folderManagerEnabled = checked;
                    GM_setValue(STORAGE_FOLDER_MANAGER, checked);
                    folderEnabledChanged(checked);
                }),
                createToggleSetting('置顶分组可折叠', '点击「置顶」分组标题可以收起或展开该组（需要先开启文件夹分组）', pinGroupCollapsible, checked => {
                    pinGroupCollapsible = checked;
                    GM_setValue(STORAGE_PIN_COLLAPSIBLE, checked);
                    folderUnit.setPinCollapsible(checked);
                    showToast(checked ? '置顶分组折叠已开启' : '置顶分组折叠已关闭');
                }, () => !folderManagerEnabled),
            ] },
            {
                key: 'help', icon: 'help-circle-outline', label: '帮助中心', divider: true,
                sub: isExtensionRuntime ? '扩展 · 使用小贴士' : '前置条件 · 使用小贴士',
                build: () => (isExtensionRuntime ? [
                    createInfoIntro('运行方式', '本面板由「DeepSeek 功能增强工具箱」浏览器扩展提供，仅在 chat.deepseek.com 对话页生效。'),
                    createInfoIntro('打开方法', '点击浏览器工具栏的扩展图标，在弹出的窗口里选择「打开设置」。'),
                    createInfoIntro('立即生效 · 自动保存', '改动设置即时生效、无需刷新；配置保存在扩展本地，下次打开页面保持。'),
                    createInfoIntro('多标签同步', '同一浏览器内多个 DeepSeek 标签页会同步设置；在其他标签页修改后，本页会自动应用。'),
                    createInfoIntro('功能失效排查', 'DeepSeek 大版本迭代可能导致个别功能失效；如遇异常欢迎反馈适配。'),
                ] : [
                    createInfoIntro('前置安装条件', '请先安装以下任一用户脚本管理器，再在 DeepSeek 对话页打开本面板：'),
                    createLinkCardGrid([
                        createLinkCard('Tampermonkey（油猴）', '全球最流行的用户脚本管理器', 'https://www.tampermonkey.net/', 'shield-check-outline'),
                        createLinkCard('ScriptCat（脚本猫）', '国产脚本管理器 · 中文界面友好 · 推荐', 'https://scriptcat.org/zh-CN', 'web'),
                    ]),
                    createInfoIntro('打开方法', '点击浏览器工具栏 Tampermonkey / ScriptCat 图标 → 本脚本 →「设置」'),
                    createInfoIntro('立即生效 · 自动保存', '改动设置即时生效、无需刷新；配置自动保存，下次打开页面保持。'),
                    createInfoIntro('功能失效排查', 'DeepSeek 大版本迭代可能导致个别功能失效；如遇异常欢迎反馈适配。'),
                ]),
            },
            {
                key: 'about', icon: 'information-outline', label: '关于', sub: '版本 · 许可 · 相关链接 · 致谢',
                build: () => [
                    createInfoIntro('版本', `DeepSeek 功能增强工具箱 v${aboutVersion}`),
                    createInfoIntro('许可', 'MIT 开源许可 · 可自由使用和修改'),
                    createLinkCardGrid([
                        createLinkCard('GitHub 项目主页', '源码 · 更新日志 · 问题反馈', 'https://github.com/Chuc-Jie/deepseektool', 'github'),
                        createLinkCard('ScriptCat 主页', '安装页 · 评论区', 'https://scriptcat.org/zh-CN/script-show-page/5676', 'web'),
                    ]),
                    createInfoIntro('致谢', '感谢每一位反馈与建议的用户。'),
                ],
            },
        ];
        const pages = [];
        function createPage(sec) {
            const page = document.createElement('section');
            page.className = 'ds-p-page';
            page.dataset.page = sec.key;
            const head = document.createElement('div');
            const titleEl = document.createElement('h2');
            titleEl.appendChild(makeIconImg(sec.icon, 'ds-p-hic'));
            const titleSpan = document.createElement('span');
            titleSpan.className = 'ds-p-title-text';
            titleSpan.textContent = sec.label;
            titleEl.appendChild(titleSpan);
            const subEl = document.createElement('div');
            subEl.className = 'ds-p-sub';
            subEl.textContent = sec.sub;
            head.appendChild(titleEl);
            head.appendChild(subEl);
            page.appendChild(head);
            // 分区内容统一包进主题卡片，设置行/说明块的横向内边距由卡片统一承接
            const card = document.createElement('div');
            card.className = 'ds-p-card';
            sec.build().forEach(item => card.appendChild(item));
            page.appendChild(card);
            return page;
        }

        for (const section of sections) {
            if (section.divider) {
                const divider = document.createElement('div');
                divider.className = 'ds-p-nav-divider';
                sidebar.appendChild(divider);
            }
            const button = createNavButton(section);
            const page = createPage(section);
            sidebar.appendChild(button);
            scroll.appendChild(page);
            pages.push({ key: section.key, button, page });
        }
        main.appendChild(scroll);

        // 底部操作条
        const footer = document.createElement('div');
        footer.className = 'ds-p-footer';
        footer.innerHTML = `
            <button type="button" class="ds-p-reset" id="ds-panel-reset">恢复默认设置</button>
            <button type="button" class="ds-p-btn" id="ds-panel-close-btn">关闭面板</button>
        `;
        main.appendChild(footer);
        panel.appendChild(main);

        /* ===== 分区切换 ===== */
        function showPage(key) {
            const current = pages.find(entry => entry.key === key) || pages[0];
            openControlPanel._lastPage = current.key;
            for (const entry of pages) {
                const active = entry === current;
                entry.page.classList.toggle('active', active);
                entry.button.classList.toggle('active', active);
                entry.button.setAttribute('aria-current', active ? 'page' : 'false');
            }
            scroll.scrollTop = 0;
            if (sidebar.scrollWidth > sidebar.clientWidth) {
                const rect = current.button.getBoundingClientRect();
                sidebar.scrollLeft += rect.left - sidebar.getBoundingClientRect().left - (sidebar.clientWidth - rect.width) / 2;
            }
        }


        footer.querySelector('#ds-panel-close-btn').addEventListener('click', closeOverlay);
        footer.querySelector('#ds-panel-reset').addEventListener('click', function resetSettings() {
            if (confirm('确定恢复所有设置为默认值？\n\n文件夹分组数据会保留；对话导出的记忆和代码块导出图片的样式会清除。')) {
                foldThreshold = 20; GM_setValue(STORAGE_FOLD_THRESHOLD, 20);
                previewLines = 0; enablePreviewLines = false; GM_setValue(STORAGE_PREVIEW_LINES, 0);
                tableButtonsEnabled = true; GM_setValue(STORAGE_TABLE_BUTTONS_ENABLED, true);
                thinkDisplayMode = 'legacy'; GM_setValue(STORAGE_THINK_DISPLAY, 'legacy');
                thinkPreviewHeight = 200; GM_setValue(STORAGE_THINK_PREVIEW_HEIGHT, 200);
                thinkPreviewMin = 300; GM_setValue(STORAGE_THINK_PREVIEW_MIN, 300);
                tableKeepCitations = true; GM_setValue(STORAGE_TABLE_KEEP_CITATIONS, true);
                notifyOnDone = false; GM_setValue(STORAGE_NOTIFY_DONE, false);
                replyReminder.reset();
                autoCollapseThinking = true; GM_setValue(STORAGE_AUTO_COLLAPSE_THINKING, true);
                simulateClickThinking = true; GM_setValue(STORAGE_SIMULATE_CLICK_THINKING, true);
                tableThemeMode = 'auto'; GM_setValue(STORAGE_TABLE_THEME_MODE, 'auto');
                tableHeadAlign = 'auto'; GM_setValue(STORAGE_TABLE_HEAD_ALIGN, 'auto');
                tableWidthAlgo = 'smart'; GM_setValue(STORAGE_TABLE_WIDTH_ALGO, 'smart');
                tableFill = 'fill'; GM_setValue(STORAGE_TABLE_FILL, 'fill');
                tableOverflow = 'scroll'; GM_setValue(STORAGE_TABLE_OVERFLOW, 'scroll');
                wideScreen = false; GM_setValue(STORAGE_WIDE_SCREEN, false);
                wideScreenWidth = WIDE_WIDTH_DEFAULT; GM_setValue(STORAGE_WIDE_WIDTH, WIDE_WIDTH_DEFAULT);
                ctrlEnterEnabled = false; GM_setValue(STORAGE_CTRL_ENTER, false);
                notifyShortcutChange();
                tableButtonsAlways = false; GM_setValue(STORAGE_TABLE_BUTTONS_ALWAYS, false); setTableButtonsAlways(false);
                pinGroupCollapsible = false; GM_setValue(STORAGE_PIN_COLLAPSIBLE, false);
                codeBgEnhance = true; GM_setValue(STORAGE_CODE_BG, true);
                codeBgLevel = 'light'; GM_setValue(STORAGE_CODE_BG_LEVEL, 'light');
                tableExportRounded = true; GM_setValue(STORAGE_TABLE_EXPORT_ROUNDED, true);
                mdExportEnabled = true; GM_setValue(STORAGE_MD_EXPORT_ENABLED, true);
                mdExportUnit.clearPrefs();                  // 清掉「记住我的选择」+ v1 遗留键
                mdExportAppendDate = true; GM_setValue(STORAGE_MD_EXPORT_APPEND_DATE, true);
                codeExportEnabled = true; GM_setValue(STORAGE_CODE_EXPORT_ENABLED, true);
                codeImagePrefs = null; GM_setValue(STORAGE_CODE_IMAGE_PREFS, null);   // 导图样式偏好也回到默认
                mdExportUnit.stopSelection();               // 若正处勾选态则退出
                applyCodeBlockBg(true, 'light');
                applyCodeExportButtons(true);               // 导出按钮默认开 → 即时补回已移除的按钮
                if (folderManagerEnabled) {           // 默认关闭 → 恢复默认需停用并整体清理
                    folderManagerEnabled = false;
                    GM_setValue(STORAGE_FOLDER_MANAGER, false);
                    folderUnit.off();
                }
                applyTableThemeClass('auto');
                applyTableHeadAlign('auto');
                applyWideScreen(false);
                reapplyFoldToAllCodeBlocks();
                toggleTableButtons(true);
                reapplyThinkingSections();
                document.querySelectorAll('.ds-markdown table').forEach(t => applyTableStyles(t));
                showToast('已恢复默认设置');
                // 让提示先显示，再重建同一分区。
                closeOverlay();
                openControlPanel._reopenTimer = setTimeout(openControlPanel, 300);
            }
        });

        function mountOverlay() {
            const settingsFab = document.getElementById('ds-settings-fab');
            if (settingsFab) settingsFab.hidden = true;
            overlay.appendChild(panel);
            document.body.appendChild(overlay);
            overlay.addEventListener('click', e => {
                if (e.target === overlay) closeOverlay();
            });
            overlay.addEventListener('keydown', e => {
                if (e.key === 'Escape') {
                    e.stopPropagation();
                    closeOverlay();
                }
            });
        }
        mountOverlay();
        showPage(openControlPanel._lastPage);
        closeX.focus({ preventScroll: true });
    }
