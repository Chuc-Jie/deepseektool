    function buildCodeImageControls(options, opts, BG_PRESETS, refreshPreview) {
        // ----- 选项控件辅助 -----
        const field = (labelText, controlEl, wide) => {
            const f = document.createElement('div');
            f.className = 'ds-ci-field' + (wide ? ' is-wide' : '');
            const l = document.createElement('div');
            l.className = 'ds-ci-label';
            l.textContent = labelText;
            f.appendChild(l);
            f.appendChild(controlEl);
            return f;
        };
        const seg = (items, current, onPick) => {
            const wrap = document.createElement('div');
            wrap.className = 'ds-ci-seg';
            items.forEach(it => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'ds-ci-seg-btn' + (it.value === current ? ' is-active' : '');
                b.textContent = it.label;
                b.addEventListener('click', () => {
                    wrap.querySelectorAll('.ds-ci-seg-btn').forEach(x => x.classList.remove('is-active'));
                    b.classList.add('is-active');
                    onPick(it.value);
                });
                wrap.appendChild(b);
            });
            return wrap;
        };
        const slider = (min, max, step, value, unit, onInput) => {
            const wrap = document.createElement('div');
            wrap.className = 'ds-ci-range';
            const input = document.createElement('input');
            input.type = 'range';
            input.min = min; input.max = max; input.step = step; input.value = value;
            const val = document.createElement('span');
            val.className = 'ds-ci-range-val';
            val.textContent = value + (unit || '');
            input.addEventListener('input', () => { val.textContent = input.value + (unit || ''); onInput(Number(input.value)); });
            wrap.appendChild(input);
            wrap.appendChild(val);
            return wrap;
        };
        const toggle = (labelText, checked, onChange) => {
            const l = document.createElement('label');
            l.className = 'ds-ci-switch';
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.checked = !!checked;
            input.addEventListener('change', () => onChange(input.checked));
            const s = document.createElement('span');
            s.textContent = labelText;
            l.appendChild(input);
            l.appendChild(s);
            return l;
        };

        // ----- 选项（8 项） -----
        // 1) 背景（色板，整行）
        const swRow = document.createElement('div');
        swRow.className = 'ds-ci-sw-row';
        BG_PRESETS.forEach(p => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ds-ci-sw' + (p.id === opts.bg ? ' is-active' : '') + (p.id === 'transparent' ? ' is-transparent' : '');
            b.title = p.label;
            b.setAttribute('aria-label', '背景：' + p.label);
            if (p.id !== 'transparent') b.style.background = p.css;
            b.addEventListener('click', () => {
                swRow.querySelectorAll('.ds-ci-sw').forEach(x => x.classList.remove('is-active'));
                b.classList.add('is-active');
                opts.bg = p.id;
                refreshPreview();
            });
            swRow.appendChild(b);
        });
        options.appendChild(field('背景', swRow, true));
        // 2) 窗口样式 / 8) 底色
        options.appendChild(field('窗口样式', seg(
            [{ value: 'macos', label: 'macOS 三点' }, { value: 'none', label: '无框' }],
            opts.window, v => { opts.window = v; refreshPreview(); }
        )));
        options.appendChild(field('代码底色', seg(
            [{ value: 'light', label: '浅色底' }, { value: 'dark', label: '深色底' }],
            opts.theme, v => { opts.theme = v; refreshPreview(); }
        )));
        // 3) 内边距 / 5) 字号
        options.appendChild(field('内边距', slider(16, 80, 2, opts.padding, 'px', v => { opts.padding = v; refreshPreview(); })));
        options.appendChild(field('字号', slider(12, 18, 1, opts.fontSize, 'px', v => { opts.fontSize = v; refreshPreview(); })));
        // 行高 / 7) 导出倍率
        options.appendChild(field('行高', slider(16, 30, 1, opts.lineHeight, 'px', v => { opts.lineHeight = v; refreshPreview(); })));
        options.appendChild(field('导出倍率', seg(
            [{ value: 1, label: '1x' }, { value: 2, label: '2x' }, { value: 3, label: '3x' }],
            opts.scale, v => { opts.scale = v; refreshPreview(); }
        )));
        // 4) 投影 / 6) 行号
        const toggles = document.createElement('div');
        toggles.className = 'ds-ci-toggles';
        toggles.appendChild(toggle('投影', opts.shadow, v => { opts.shadow = v; refreshPreview(); }));
        toggles.appendChild(toggle('行号', opts.lineNumbers, v => { opts.lineNumbers = v; refreshPreview(); }));
        options.appendChild(field('其他', toggles, true));
    }
