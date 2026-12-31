    function createCodeImagePreview(host, preEl, opts, { buildShot }, { savePrefs }) {
        let timer = null;
        let frame = null;

        function renderPreview() {
            const { dom, css } = buildShot(preEl, opts);
            const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
            shadow.innerHTML = '';
            const style = document.createElement('style');
            style.textContent = css;
            const wrap = document.createElement('div');
            wrap.style.cssText = 'display:inline-block;overflow:hidden;';
            wrap.appendChild(dom);
            shadow.appendChild(style);
            shadow.appendChild(wrap);
            if (frame !== null) cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                const availW = Math.max(120, host.clientWidth - 36);
                const w = dom.offsetWidth || 1;
                const k = Math.min(1, availW / w);
                dom.style.transformOrigin = 'top left';
                dom.style.transform = `scale(${k})`;
                wrap.style.width = Math.round(w * k) + 'px';
                wrap.style.height = Math.round((dom.offsetHeight || 1) * k) + 'px';
            });
        }

        function refresh() {
            clearTimeout(timer);
            timer = setTimeout(() => {
                try {
                    renderPreview();
                    savePrefs(opts);
                } catch (err) {
                    console.error('[代码导图] 预览失败:', err);
                }
            }, 30);
        }

        function destroy() {
            clearTimeout(timer);
            if (frame !== null) cancelAnimationFrame(frame);
            host.shadowRoot?.replaceChildren();
        }

        return { refresh, destroy };
    }
