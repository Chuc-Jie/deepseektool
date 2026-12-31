    function createCodeImagePreferences({ resolveTheme }) {
        const DEFAULT_OPTS = {
            bg: 'grad-indigo', window: 'macos', padding: 32, shadow: true,
            fontSize: 13, lineHeight: 22, lineNumbers: false, scale: 2, theme: '',
        };

        // ---------- 样式偏好读写（记住上次选择） ----------
        function loadPrefs() {
            try {
                if (codeImagePrefs) return typeof codeImagePrefs === 'string' ? JSON.parse(codeImagePrefs) : codeImagePrefs;
            } catch (_) { /* 数据损坏则忽略，回落默认 */ }
            return {};
        }
        function savePrefs(p) {
            try { saveSetting(STORAGE_CODE_IMAGE_PREFS, JSON.stringify(p)); } catch (_) { /* 忽略 */ }
        }

        function initialOptions() {
            const opts = Object.assign({}, DEFAULT_OPTS, loadPrefs());
            if (!opts.theme) opts.theme = resolveTheme(opts).name;
            return opts;
        }

        return { initialOptions, savePrefs };
    }
