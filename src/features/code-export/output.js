    function createCodeImageOutput({ renderToCanvas }) {
        // ---------- 输出 ----------
        const canCopyImage = () => !!(navigator.clipboard && navigator.clipboard.write && window.ClipboardItem);
        function copyBlob(blob) {
            return navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
        }
        function makeFilename(lang) {
            const d = new Date();
            const p = (n) => String(n).padStart(2, '0');
            const ts = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
            return `code-${lang || 'snippet'}-${ts}.png`;
        }

        async function exportImage(preEl, opts, lang, mode) {
            const canvas = await renderToCanvas(preEl, opts);
            const blob = await canvasToBlob(canvas);
            if (!blob) throw new Error('无法生成图片数据');
            if (mode === 'copy') {
                await copyBlob(blob);
                showToast('图片已复制到剪贴板');
            } else {
                downloadBlob(blob, makeFilename(lang));
                showToast('图片已下载');
            }
        }

        return { canCopyImage, exportImage };
    }
