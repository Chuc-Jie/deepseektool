    // 控件工厂

    /* 依赖置灰（子项依赖父开关）
       判据在每次面板构建时登记一次，控件变更后统一重算 —— 而不是在 build() 时求值一次。
       早期实现在 build() 里传布尔值，导致「关掉父开关后子项仍可点」，只有靠重开面板才刷新；
       现改为传函数，父项变更 → refreshPanelDeps() → 所有已登记项按当前值重算。 */
    const _panelDepWatchers = [];
    function applyDepState(el, off) {
        el.classList.toggle('dsDisabled', !!off);
        el.setAttribute('aria-disabled', off ? 'true' : 'false');
        const ctl = el.querySelector('.ds-switch input, .ds-custom-select-trigger, input[type="number"], input[type="range"]');
        if (ctl) ctl.disabled = !!off;
        const trig = el.querySelector('.ds-custom-select-trigger');
        if (trig) trig.classList.toggle('ds-select-disabled', !!off);
    }
    function refreshPanelDeps() {
        _panelDepWatchers.forEach(w => applyDepState(w.el, w.test()));
    }

    // 行式设置项外壳：label + 描述 在左、控件在右
    // disabled：布尔 = 构建时定值；函数 = 依父开关动态求值（变更后自动重算）
    function createSettingRow(labelText, description, controlEl, disabled) {
        const item = document.createElement('div');
        item.className = 'ds-setting-item';
        const isDynamic = typeof disabled === 'function';
        const resolve = isDynamic ? disabled : () => !!disabled;
        const labelBlock = document.createElement('div');
        labelBlock.className = 'ds-setting-label';
        const t = document.createElement('div');
        t.className = 'ds-setting-title';
        t.textContent = labelText;
        labelBlock.appendChild(t);
        if (description) {
            const d = document.createElement('small');
            d.textContent = description;
            labelBlock.appendChild(d);
        }
        const ctrl = document.createElement('div');
        ctrl.className = 'ds-setting-ctrl';
        ctrl.appendChild(controlEl);
        ctrl.querySelector('input, button')?.setAttribute('aria-label', labelText);
        item.appendChild(labelBlock);
        item.appendChild(ctrl);
        if (isDynamic) _panelDepWatchers.push({ el: item, test: resolve });
        applyDepState(item, resolve());   // 静态/动态统一在此落地初始态
        return item;
    }

    function createNumberSetting(labelText, description, unit, currentValue, onChange, { min = 0, max, disabled } = {}) {
        const wrap = document.createElement('div');
        wrap.className = 'ds-number-field';
        const input = document.createElement('input');
        input.type = 'number'; input.value = currentValue; input.min = min; input.step = 1;
        if (max !== undefined) input.max = max;
        input.className = 'ds-panel-input';
        input.addEventListener('change', () => {
            let val = parseInt(input.value, 10);
            val = Number.isFinite(val) ? Math.min(max ?? Infinity, Math.max(min, val)) : min;
            input.value = val;
            onChange(val);
            refreshPanelDeps();
        });
        wrap.appendChild(input);
        if (unit) {
            const u = document.createElement('span');
            u.className = 'ds-panel-unit';
            u.textContent = unit;
            wrap.appendChild(u);
        }
        return createSettingRow(labelText, description, wrap, disabled);
    }

    function createToggleSetting(labelText, description, checked, onToggle, disabled) {
        const label = document.createElement('label');
        label.className = 'ds-switch';
        const input = document.createElement('input');
        input.type = 'checkbox';
        if (checked) input.checked = true;
        const slider = document.createElement('span');
        slider.className = 'ds-slider';
        label.appendChild(input);
        label.appendChild(slider);
        // 始终绑定；禁用由原生 disabled 拦截点击（置灰态随父开关即时重算，见 refreshPanelDeps）
        input.addEventListener('change', () => { onToggle(input.checked); refreshPanelDeps(); });
        return createSettingRow(labelText, description, label, disabled);
    }

    function createSelectSetting(labelText, description, options, selectedValue, onChange, disabled) {
        const container = document.createElement('div');
        container.className = 'ds-custom-select';
        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'ds-custom-select-trigger';
        const dropdown = document.createElement('div');
        dropdown.className = 'ds-custom-select-dropdown';
        function setOpen(open) {
            trigger.setAttribute('aria-expanded', String(open));
            dropdown.style.display = open ? 'block' : 'none';
        }
        setOpen(false);
        container.addEventListener('focusout', e => {
            if (!container.contains(e.relatedTarget)) setOpen(false);
        });
        container.addEventListener('keydown', e => {
            if (e.key === 'Escape' && dropdown.style.display !== 'none') {
                e.stopPropagation();
                setOpen(false);
                trigger.focus();
            }
            if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
            e.preventDefault();
            if (dropdown.style.display === 'none') trigger.click();
            const items = Array.from(dropdown.children);
            const index = items.indexOf(e.target);
            const step = e.key === 'ArrowDown' ? 1 : -1;
            const next = index < 0 ? dropdown.querySelector('.active') || items[0]
                : items[(index + step + items.length) % items.length];
            next?.focus();
        });
        let selectedLabel = '';
        options.forEach(opt => {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'ds-custom-select-option';
            item.textContent = opt.label;
            item.dataset.value = opt.value;
            if (opt.value === selectedValue) {
                item.classList.add('active');
                selectedLabel = opt.label;
            }
            item.addEventListener('click', (e) => {
                e.stopPropagation();
                // 更新选中态
                dropdown.querySelectorAll('.ds-custom-select-option').forEach(o => o.classList.remove('active'));
                item.classList.add('active');
                trigger.textContent = opt.label;
                setOpen(false);
                trigger.focus();
                onChange(opt.value);
                refreshPanelDeps();
            });
            dropdown.appendChild(item);
        });
        trigger.textContent = selectedLabel;

        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            const opening = dropdown.style.display === 'none';
            setOpen(opening);
            if (!opening) return;
            dropdown.style.maxHeight = '';
            // 展开方向自适应：下方空间不足而上方便够时向上展开。
            // 否则下拉会被 .ds-p-scroll（overflow-y:auto）整块裁掉 —— 实测靠底部的
            // 「表格宽度 / 列过多时」在贴底位置展开时 0 个选项可见，看起来像"点了没反应"。
            const GAP = 6;
            const host = container.getBoundingClientRect();
            const need = dropdown.offsetHeight;
            const scroller = container.closest('.ds-p-scroll');
            const box = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
            const above = host.top - box.top - GAP;
            const below = box.bottom - host.bottom - GAP;
            const up = need > below && above > below;
            dropdown.classList.toggle('drop-up', up);
            dropdown.style.maxHeight = Math.min(210, Math.max(0, up ? above : below)) + 'px';
        });

        container.appendChild(trigger);
        container.appendChild(dropdown);
        return createSettingRow(labelText, description, container, disabled);
    }

    // 滑轨设置项：拖动中只预览（onInput），松手才落盘（onChange）。
    // 读数与轨道填充都由 --ds-range-pct 驱动，避免每帧重建 DOM / 重写文本节点以外的东西。
    // 不用 <output> / datalist：面板会在扩展与油猴两种环境下反复重建，越简单的节点越稳。
    function createRangeSetting(labelText, description, opts, currentValue, onInput, onChange, disabled) {
        const wrap = document.createElement('div');
        wrap.className = 'ds-range';
        const input = document.createElement('input');
        input.type = 'range';
        input.className = 'ds-range-input';
        input.min = opts.min;
        input.max = opts.max;
        input.step = opts.step || 1;
        input.value = currentValue;
        input.setAttribute('aria-label', labelText);
        const out = document.createElement('span');
        out.className = 'ds-range-value';
        const unit = opts.unit || '';
        const span = (opts.max - opts.min) || 1;
        const render = v => {
            out.textContent = v + unit;
            input.style.setProperty('--ds-range-pct', ((v - opts.min) / span * 100).toFixed(2) + '%');
        };
        render(currentValue);
        opts.bindValue?.(value => { input.value = value; render(value); });
        // input：拖动过程（每帧）—— 只做视觉预览，调用方负责传 skipInvalidate 之类的轻路径
        input.addEventListener('input', () => {
            const v = Number(input.value);
            render(v);
            onInput(v);
        });
        // change：松手 / 键盘调整完成后落盘
        input.addEventListener('change', () => {
            const v = Number(input.value);
            render(v);
            onChange(v);
            refreshPanelDeps();
        });
        // —— 拖动「透视」：按住滑轨时把遮罩与面板整体隐形，只留这条滑轨（CSS 的 .ds-peek），
        //    这样调宽度能直接看到对话区真实宽度。松手 / 失焦 / 指针取消 / Esc 都要能复原，
        //    否则面板会永久隐形；挂在 document 上的兜底监听只在拖动期间存在，退出即摘掉。
        let peekTimer = 0;
        const setPeek = on => {
            const ov = document.getElementById('ds-control-panel-overlay');
            if (!ov) return;
            wrap.classList.toggle('ds-peek-target', on);
            ov.classList.toggle('ds-peek', on);
        };
        const stopPeek = () => {
            clearTimeout(peekTimer); peekTimer = 0;
            setPeek(false);
            document.removeEventListener('pointerup', peekUp, true);
            document.removeEventListener('pointercancel', stopPeek, true);
            window.removeEventListener('blur', stopPeek);
        };
        // pointerup 早于 change：先等一小拍再复原，让「松手后的最终宽度」也落在透视状态里，
        // 否则面板先回来、宽度后跳，观感是闪一下。
        const peekUp = () => { clearTimeout(peekTimer); peekTimer = setTimeout(stopPeek, 90); };
        const startPeek = () => {
            if (input.disabled) return;
            setPeek(true);
            document.addEventListener('pointerup', peekUp, true);
            document.addEventListener('pointercancel', stopPeek, true);
            window.addEventListener('blur', stopPeek);
        };
        input.addEventListener('pointerdown', startPeek);
        // 键盘调值同样进透视；Esc 立即复原
        input.addEventListener('keydown', e => {
            if (e.key === 'Escape') { e.stopPropagation(); stopPeek(); return; }
            if (e.key.indexOf('Arrow') === 0 || e.key === 'Home' || e.key === 'End'
                || e.key === 'PageUp' || e.key === 'PageDown') startPeek();
        });
        input.addEventListener('keyup', stopPeek);
        input.addEventListener('blur', stopPeek);
        input.addEventListener('change', stopPeek);
        wrap.appendChild(input);
        wrap.appendChild(out);
        return createSettingRow(labelText, description, wrap, disabled);
    }

    // 说明性字（帮助/关于页）：竖向小标题 + 描述段，供 build() 返回
    function createInfoIntro(labelText, text) {
        const block = document.createElement('div');
        block.className = 'ds-info';
        const h = document.createElement('div');
        h.className = 'ds-info-title';
        h.textContent = labelText;
        const p = document.createElement('div');
        p.className = 'ds-info-body';
        p.textContent = text;
        block.appendChild(h);
        block.appendChild(p);
        return block;
    }

    // 设置页提示条（已知限制说明）：不参与开关逻辑，跟随面板主题
    function createSettingNote(text) {
        const note = document.createElement('div');
        note.className = 'ds-setting-note';
        note.textContent = text;
        return note;
    }
