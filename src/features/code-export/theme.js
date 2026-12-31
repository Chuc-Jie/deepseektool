    function createCodeImageTheme() {
        const MONO_STACK = 'Menlo, Monaco, Consolas, "Cascadia Mono", "Ubuntu Mono", "DejaVu Sans Mono", "Liberation Mono", "JetBrains Mono", "Fira Code", Courier, monospace';

        // 背景预设：渐变 / 纯色 / 透明
        const BG_PRESETS = [
            { id: 'grad-indigo', css: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', label: '靛蓝渐变' },
            { id: 'grad-sunset', css: 'linear-gradient(135deg, #fa709a 0%, #fee140 100%)', label: '日落渐变' },
            { id: 'grad-mint', css: 'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)', label: '薄荷渐变' },
            { id: 'grad-ocean', css: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)', label: '海洋渐变' },
            { id: 'grad-night', css: 'linear-gradient(135deg, #232526 0%, #414345 100%)', label: '深空渐变' },
            { id: 'solid-gray', css: '#e9edf2', label: '浅灰' },
            { id: 'solid-dark', css: '#1e1e24', label: '墨黑' },
            { id: 'transparent', css: 'transparent', label: '透明' },
        ];
        const bgCssOf = (id) => {
            const hit = BG_PRESETS.filter(p => p.id === id)[0];
            return hit ? hit.css : BG_PRESETS[0].css;
        };

        // 浅色 / 深色代码色板。
        // 取值来源：官网真机实测（comment / keyword / function / operator / constant / punctuation）
        // + 标准 One Light / One Dark 对剩余 token 类型的约定。
        // ⚠️ 这份色板只负责「导出底色与页面当前底色**不一致**」的跨主题场景；
        //    底色一致时以 harvestTokenColors() 采到的页面实测色为准（见 buildShotCss）。
        const THEME_LIGHT = {
            name: 'light', bg: '#f3f4f6', text: '#383a42',
            comment: '#a0a1a7', prolog: '#a0a1a7', cdata: '#a0a1a7',
            keyword: '#a626a4', boolean: '#b76b01',
            string: '#50a14f', 'template-string': '#50a14f', 'template-punctuation': '#50a14f',
            'attr-value': '#50a14f', char: '#50a14f', regex: '#50a14f', variable: '#50a14f', inserted: '#50a14f',
            number: '#b76b01', constant: '#b76b01', symbol: '#b76b01', 'attr-name': '#b76b01',
            'class-name': '#b76b01', deleted: '#b76b01',
            tag: '#e45649', selector: '#e45649',
            function: '#4078f2', 'function-variable': '#4078f2', atrule: '#4078f2', operator: '#4078f2',
            property: '#e45649', 'literal-property': '#e45649',
            url: '#0184bc',
            parameter: '#383a42', punctuation: '#383a42',
        };
        const THEME_DARK = {
            name: 'dark', bg: '#282c34', text: '#abb2bf',
            comment: '#5c6370', prolog: '#5c6370', cdata: '#5c6370',
            keyword: '#c678dd',
            string: '#98c379', 'template-string': '#98c379', 'template-punctuation': '#98c379',
            'attr-value': '#98c379', char: '#98c379', regex: '#98c379', variable: '#98c379',
            inserted: '#98c379', selector: '#98c379', builtin: '#98c379',
            number: '#d19a66', constant: '#d19a66', boolean: '#d19a66',
            'attr-name': '#d19a66', 'class-name': '#d19a66', atrule: '#d19a66',
            function: '#61afef', 'function-variable': '#61afef',
            property: '#e06c75', 'literal-property': '#e06c75', tag: '#e06c75', symbol: '#e06c75',
            deleted: '#e06c75', important: '#e06c75',
            operator: '#56b6c2', url: '#56b6c2',
            parameter: '#abb2bf', punctuation: '#abb2bf',
        };

        function resolveTheme(opts) {
            if (opts.theme === 'light') return THEME_LIGHT;
            if (opts.theme === 'dark') return THEME_DARK;
            return isPageDark() ? THEME_DARK : THEME_LIGHT;
        }

        const isPageDark = () => document.body.classList.contains('dark');

        // ---------- 页面实测 token 颜色采集 ----------
        // 为什么需要它：官网高亮色定义在跨域样式表 / CSS-in-JS 里，cssRules 读不到，
        // 自建色板又只能覆盖「我们想得到的」token 类型 —— 实测真机 html 代码块用的是
        // tag / attr-name / attr-value，一度全部落在色板之外，导致 1264/1270 个
        // 本来有颜色的 token 在导出图上掉回纯文字色。
        // 但「当前页面正在渲染的 token」其计算色一定读得到：就地按类名采集，
        // 既不依赖任何外部定义，也能自动覆盖官网后续新增的 token 类型。
        // 仅用于「导出底色 == 页面当前底色」；跨主题时仍走自建色板，否则明暗会串味。
        const TOKEN_CLS_OK = /^[A-Za-z_][\w-]*$/;
        const RESERVED_KEYS = ['name', 'bg', 'text'];
        function harvestTokenColors(root) {
            const map = {};
            if (!root || !root.querySelectorAll) return map;
            root.querySelectorAll('.token').forEach(el => {
                let color;
                String(el.className).split(/\s+/).forEach(c => {
                    if (!c || c === 'token' || RESERVED_KEYS.indexOf(c) >= 0) return;
                    if (!TOKEN_CLS_OK.test(c) || c in map) return;
                    // 同类型 token 只需首个有效颜色，避免每个词都读计算样式。
                    color ??= getComputedStyle(el).color;
                    if (color) map[c] = color;
                });
            });
            return map;
        }

        // ---------- 组装样式（自建，不依赖官网规则） ----------
        // liveColors：由 harvestTokenColors() 在**原 DOM** 上采到的「类名 → 计算色」。
        // 只有「导出底色 == 页面当前底色」时才用它（完全还原官网观感）；
        // 跨主题时忽略，改用自建色板，否则浅色 token 会被搬到深色底上。
        function buildShotCss(opts, theme, liveColors) {
            const palette = Object.assign({}, theme);
            if (liveColors && (theme.name === 'dark') === isPageDark()) {
                Object.keys(liveColors).forEach(k => { palette[k] = liveColors[k]; });
            }
            const tokenRules = Object.keys(palette)
                .filter(k => RESERVED_KEYS.indexOf(k) === -1)
                .map(k => `.ds-shot-root .token.${k}{color:${palette[k]} !important;}`)
                .join('');
            const gutter = opts.lineNumbers ? `
                .ds-shot-root pre{counter-reset:ds-shot-line;}
                .ds-shot-root pre > span{counter-increment:ds-shot-line;}
                .ds-shot-root pre > span::before{
                    content:counter(ds-shot-line);display:inline-block;min-width:2.1em;padding-right:1em;
                    text-align:right;opacity:.4;
                }` : '';
            return `
                *{box-sizing:border-box;}
                html,body{margin:0;padding:0;}
                body{display:inline-block;}
                .ds-shot-root{display:inline-block;}
                .ds-shot-root pre{
                    margin:0;padding:16px;display:block;
                    font-family:${MONO_STACK};
                    font-size:${opts.fontSize}px;line-height:${opts.lineHeight}px;
                    color:${theme.text};background:transparent;
                    white-space:pre;overflow:visible;tab-size:4;
                }
                .ds-shot-root .token{color:${theme.text};}
                ${tokenRules}
                ${gutter}
            `;
        }

        return { BG_PRESETS, bgCssOf, resolveTheme, harvestTokenColors, buildShotCss };
    }
