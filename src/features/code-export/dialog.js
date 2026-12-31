    function createCodeImageDialog({ extractLang }, { BG_PRESETS }, preferences, renderer, { canCopyImage, exportImage }) {
        // ---------- 弹窗 ----------
        let _activeModal = null;

        function closeDialog() {
            if (_activeModal) {
                _activeModal.preview.destroy();
                _activeModal.modal.remove();
                _activeModal = null;
            }
            document.removeEventListener('keydown', onDialogKeydown, true);
        }
        function onDialogKeydown(e) {
            if (e.key === 'Escape') { e.stopPropagation(); closeDialog(); }
        }

        function openDialog(preEl) {
            if (!codeExportEnabled) { showToast('代码块导出已关闭，请在「设置 → 代码块」中开启'); return; }
            const block = preEl.closest('.md-code-block');
            if (!block) return;
            closeDialog();

            const lang = extractLang(block);
            const opts = preferences.initialOptions();
            const modal = document.createElement('div');
            modal.className = 'ds-ci-modal';
            const dialog = document.createElement('div');
            dialog.className = 'ds-ci-dialog';

            // ----- 头部 -----
            const header = document.createElement('div');
            header.className = 'ds-ci-header';
            const title = document.createElement('h3');
            title.className = 'ds-ci-title';
            title.textContent = '导出代码为图片';
            const closeBtn = document.createElement('button');
            closeBtn.type = 'button';
            closeBtn.className = 'ds-ci-close';
            closeBtn.setAttribute('aria-label', '关闭');
            closeBtn.textContent = '✕';
            closeBtn.addEventListener('click', closeDialog);
            header.appendChild(title);
            header.appendChild(closeBtn);

            // ----- 主体 -----
            const body = document.createElement('div');
            body.className = 'ds-ci-body';
            const previewWrap = document.createElement('div');
            previewWrap.className = 'ds-ci-preview-wrap';
            body.appendChild(previewWrap);

            const options = document.createElement('div');
            options.className = 'ds-ci-options';
            body.appendChild(options);

            // ----- 页脚 -----
            const footer = document.createElement('div');
            footer.className = 'ds-ci-footer';
            const copyBtn = document.createElement('button');
            copyBtn.type = 'button';
            copyBtn.className = 'ds-ci-btn';
            copyBtn.textContent = '复制图片';
            const dlBtn = document.createElement('button');
            dlBtn.type = 'button';
            dlBtn.className = 'ds-ci-btn primary';
            dlBtn.textContent = '下载 PNG';
            footer.appendChild(copyBtn);
            footer.appendChild(dlBtn);

            dialog.appendChild(header);
            dialog.appendChild(body);
            dialog.appendChild(footer);
            modal.appendChild(dialog);

            const preview = createCodeImagePreview(previewWrap, preEl, opts, renderer, preferences);
            buildCodeImageControls(options, opts, BG_PRESETS, preview.refresh);

            // ----- 导出动作 -----
            let _busy = false;
            async function runExport(mode) {
                if (_busy) return;
                _busy = true;
                copyBtn.disabled = true;
                dlBtn.disabled = true;
                const oldText = dlBtn.textContent;
                dlBtn.textContent = '生成中…';
                try {
                    await exportImage(preEl, opts, lang, mode);
                    if (_activeModal?.modal === modal) closeDialog();
                } catch (err) {
                    console.error('[代码导图] 导出失败:', err);
                    showToast('导出失败：' + ((err && err.message) || '未知错误'));
                } finally {
                    _busy = false;
                    copyBtn.disabled = !canCopyImage();
                    dlBtn.disabled = false;
                    dlBtn.textContent = oldText;
                }
            }
            dlBtn.addEventListener('click', () => runExport('download'));
            copyBtn.addEventListener('click', () => runExport('copy'));
            if (!canCopyImage()) { copyBtn.disabled = true; copyBtn.title = '当前环境不支持复制图片'; }

            document.body.appendChild(modal);
            _activeModal = { modal, preview };
            modal.addEventListener('click', (e) => { if (e.target === modal) closeDialog(); });
            document.addEventListener('keydown', onDialogKeydown, true);
            preview.refresh();
        }

        return { open: openDialog };
    }
