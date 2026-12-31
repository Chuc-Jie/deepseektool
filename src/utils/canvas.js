    // 限制单张画布约 64 MiB RGBA，并留出浏览器单边长度余量。
    function exportScale(node, requested) {
        const rect = node.getBoundingClientRect();
        const w = Math.ceil(rect.width), h = Math.ceil(rect.height);
        if (!w || !h) throw new Error('无法测量图片尺寸');
        const scale = Math.min(requested, 16384 / Math.max(w, h), Math.sqrt(16777216 / (w * h)));
        if (scale < 0.5) throw new Error('图片过长，请分段导出');
        if (scale < requested) showToast('图片较大，已自动降低导出倍率');
        return scale;
    }

    // 下载和复制都只需要 Blob；编码完成后立即释放像素缓冲。
    async function canvasToBlob(canvas, fallback = false) {
        try {
            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
            if (blob || !fallback) return blob;
            return await (await fetch(canvas.toDataURL('image/png'))).blob();
        } finally {
            canvas.width = canvas.height = 0;
        }
    }

    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 200);
    }
