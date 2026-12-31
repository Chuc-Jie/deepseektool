    function createMdConverter({ ATTR, isEl, tag, isInside, headingLevel }) {
        const lf = (s) => String(s).replace(/\r\n?/g, '\n');                       // CRLF → LF
        const stripNl = (s) => lf(s).replace(/^\n+/, '').replace(/\n+$/, '');     // 去首尾换行
        const maxRun = (s, ch) => { let best = 0, cur = 0; for (const c of s) { if (c === ch) { cur++; if (cur > best) best = cur; } else cur = 0; } return best; };
        // 反引号自适应：比内容中最长反引号串多 1（至少 min）。代码块内含 ``` 时否则必然被提前闭合。
        const fenceOf = (s, min) => '`'.repeat(Math.max(min, maxRun(s, '`') + 1));
        // 行内代码：前后含空格时补空格包裹（CommonMark 规定）
        const inlineCodeWrap = (s) => { const f = fenceOf(s, 1); return f + ((s.startsWith(' ') || s.endsWith(' ')) ? ' ' + s + ' ' : s) + f; };
        // 表格单元格：换行折叠为空格 + 转义竖线
        const cellText = (s) => lf(s).replace(/\n+/g, ' ').replace(/\|/g, '\\|').trim();
        const escLinkText = (s) => String(s).replace(/\\/g, '\\\\').replace(/\[/g, '\\[').replace(/\]/g, '\\]');
        // ---------- 转换引擎：13 条规则（顺序敏感） ----------
        // 规则表顺序决定了嵌套处理：先"吞内容"的块级，再行内。首个命中即用。
        function findCodeChild(el) {
            return [...el.children].find(c => tag(c) === 'code') || el.querySelector('code') || null;
        }

        const RULE_CODE_BLOCK = {
            name: 'code-block',
            filter: (el) => tag(el) === 'pre' && !!findCodeChild(el),
            replacement(el) {
                const code = findCodeChild(el);
                if (!code) return '';
                const lang = String(
                    code.getAttribute(ATTR.LANG) ?? el.getAttribute(ATTR.LANG) ?? ''
                ).trim();
                const body = stripNl(lf(code.textContent ?? '')).replace(/\n+$/g, '');
                const f = fenceOf(body, 3);
                return f + lang + '\n' + body + '\n' + f + '\n\n';
            },
        };

        const RULE_INLINE_CODE = {
            name: 'inline-code',
            filter: (el) => tag(el) === 'code' && !isInside(el, ['pre']),
            replacement(el) {
                const t = el.textContent ?? '';
                return t.trim() ? inlineCodeWrap(t) : '';
            },
        };

        const RULE_MATH = {
            name: 'math',
            filter: (el) => {
                const mt = el.getAttribute(ATTR.MATH);
                const tex = el.getAttribute(ATTR.TEX);
                return (mt === 'inline' || mt === 'block') && typeof tex === 'string' && tex.trim().length > 0;
            },
            replacement(el) {
                const mt = el.getAttribute(ATTR.MATH);
                const tex = lf(el.getAttribute(ATTR.TEX) ?? '').trim();
                if (!tex) return '';
                return mt === 'inline' ? '$' + tex.replace(/\n+/g, ' ') + '$' : '$$\n' + tex + '\n$$\n\n';
            },
        };

        const RULE_TABLE = {
            name: 'table',
            filter: (el) => tag(el) === 'table',
            replacement(el, _content, ctx) {
                const rows = [...el.querySelectorAll('tr')];
                if (!rows.length) return '';
                const cells = (row) => [...row.children].filter(c => tag(c) === 'td' || tag(c) === 'th');
                // 表头：首个含 th 的行；都没有则首行充作表头
                let header = rows.find(r => cells(r).some(c => tag(c) === 'th')) || null;
                let body;
                if (header) body = rows.filter(r => r !== header);
                else { header = rows[0]; body = rows.slice(1); }
                if (!header) return '';
                const conv = (row) => cells(row).map(c => cellText(stripNl(ctx.api.children(c, ctx.state))));
                const hc = conv(header);
                const bc = body.map(conv);
                const cols = Math.max(1, hc.length, ...bc.map(r => r.length));
                const pad = (arr) => '| ' + Array.from({ length: cols }, (_, i) => arr[i] ?? '').join(' | ') + ' |';
                const sep = pad(Array.from({ length: cols }, () => '---'));
                return pad(hc) + '\n' + sep + (bc.length ? '\n' + bc.map(pad).join('\n') : '') + '\n\n';
            },
        };

        const RULE_HEADING = {
            name: 'heading',
            filter: (el) => headingLevel(tag(el)) > 0,
            replacement(el, content) {
                const lv = headingLevel(tag(el));
                const t = stripNl(content).trim();
                return t ? '#'.repeat(lv) + ' ' + t + '\n\n' : '';
            },
        };

        const RULE_HR = {
            name: 'hr',
            filter: (el) => tag(el) === 'hr',
            replacement: () => '---\n\n',
        };

        const RULE_BLOCKQUOTE = {
            name: 'blockquote',
            filter: (el) => tag(el) === 'blockquote',
            replacement(_el, content) {
                const s = stripNl(content).trim();
                if (!s) return '';
                return lf(s).split('\n').map(l => (l.trim() ? '> ' + l : '>')).join('\n') + '\n\n';
            },
        };

        const RULE_LIST = {
            name: 'list',
            filter: (el) => tag(el) === 'ul' || tag(el) === 'ol' || tag(el) === 'li',
            replacement(el, _content, ctx) {
                const t = tag(el);
                // 容器 ul / ol：整体缩进交给子 li 处理，这里只负责外层换行
                if (t === 'ul' || t === 'ol') {
                    const inner = stripNl(ctx.api.children(el, {
                        listDepth: ctx.state.listDepth + 1,
                        listIndent: ctx.state.listIndent,
                    })).replace(/\n+$/g, '');
                    if (!inner.trim()) return '';
                    return (tag(el.parentElement) === 'li' ? '\n' : '') + inner + '\n\n';
                }
                // li：marker + 续行缩进对齐
                const parent = el.parentElement;
                let marker;
                if (tag(parent) === 'ol') {
                    const raw = String(parent.getAttribute('start') ?? '').trim();
                    const n = Number.parseInt(raw, 10);
                    const base = Number.isFinite(n) ? n : 1;
                    const idx = [...parent.children].filter(c => tag(c) === 'li').indexOf(el);
                    marker = (base + (idx >= 0 ? idx : 0)) + '.';
                } else {
                    marker = '-';
                }
                // 每层缩进 2 空格；续行缩进 = 缩进 + marker 长度 + 1（与首行文字左对齐）
                const indent = ctx.state.listIndent || '  '.repeat(Math.max(0, ctx.state.listDepth - 1));
                const contIndent = indent + ' '.repeat(marker.length + 1);
                const inner = stripNl(ctx.api.children(el, {
                    listDepth: ctx.state.listDepth,
                    listIndent: contIndent,
                })).trim();
                if (!inner) return '';
                const lines = lf(inner).split('\n');
                const first = lines[0] ?? '';
                const nested = first.startsWith(contIndent) && /^([-*+]|\d+\.)\s+/.test(first.trimStart());
                const out = nested ? [indent + marker] : [indent + marker + ' ' + first.trim()];
                for (let i = nested ? 0 : 1; i < lines.length; i++) {
                    const l = lines[i] ?? '';
                    if (!l.trim()) continue;
                    out.push(l.startsWith(contIndent) ? l : contIndent + l.trim());
                }
                return out.join('\n') + '\n';
            },
        };

        const RULE_PARAGRAPH = {
            name: 'paragraph',
            filter: (el) => tag(el) === 'p',
            replacement(_el, content, ctx) {
                const t = stripNl(content).trim();
                if (!t) return '';
                return ctx.state.listDepth > 0 ? t + '\n' : t + '\n\n';   // 列表内单换行，列表外双换行
            },
        };

        const RULE_LINK = {
            name: 'link',
            filter: (el) => tag(el) === 'a',
            replacement(el, content) {
                const href = String(el.getAttribute('href') ?? '').trim();
                const text = stripNl(content).trim() || String(el.textContent ?? '').trim() || href;
                return href ? '[' + escLinkText(text) + '](' + href + ')' : text;
            },
        };

        const RULE_IMAGE = {
            name: 'image',
            filter: (el) => tag(el) === 'img',
            replacement(el) {
                const src = String(el.getAttribute('src') ?? '').trim();
                if (!/^https?:\/\//i.test(src)) return '';    // 跳过 data:/blob: 等内联大图
                const alt = String(el.getAttribute('alt') ?? '').trim();
                return '![' + alt.replace(/[\[\]]/g, '') + '](' + src + ')';
            },
        };

        const RULE_STRONG = {
            name: 'strong',
            filter: (el) => tag(el) === 'strong' || tag(el) === 'b',
            replacement(_el, content) {
                const t = stripNl(content).trim();
                return t ? '**' + t + '**' : '';
            },
        };

        const RULE_EMPHASIS = {
            name: 'emphasis',
            filter: (el) => tag(el) === 'em' || tag(el) === 'i',
            replacement(_el, content) {
                const t = stripNl(content).trim();
                return t ? '*' + t + '*' : '';
            },
        };

        const RULES = [
            RULE_CODE_BLOCK, RULE_INLINE_CODE, RULE_MATH, RULE_TABLE,
            RULE_HEADING, RULE_HR, RULE_BLOCKQUOTE, RULE_LIST,
            RULE_PARAGRAPH, RULE_LINK, RULE_IMAGE, RULE_STRONG, RULE_EMPHASIS,
        ];

        const INIT_STATE = { listDepth: 0, listIndent: '' };

        function convertNode(api, n, state) {
            if (n.nodeType === Node.TEXT_NODE) {
                const v = n.nodeValue ?? '';
                // HTML 排版换行（含换行且 trim 后为空）必须丢弃，否则 Markdown 里会留下多余空格
                if (/[^\S\r\n]*[\r\n][^\S\r\n]*/.test(v) && v.trim() === '') return '';
                return lf(v).replace(/\n+/g, ' ').replace(/[\t\f\v]+/g, ' ');
            }
            if (!isEl(n)) {
                if (n.nodeType === Node.DOCUMENT_NODE || n.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
                    return api.children(n, state);
                }
                return '';
            }
            const t = tag(n);
            if (t === 'script' || t === 'style') return '';
            if (t === 'br') return '\n';
            const ctx = { api, state };
            const rule = RULES.find(r => { try { return r.filter(n, ctx); } catch (e) { return false; } });
            if (!rule) return api.children(n, state);   // 无规则 → 透明穿透
            try {
                return rule.replacement(n, api.children(n, state), ctx);
            } catch (e) {
                return api.children(n, state);
            }
        }

        const converter = {
            children(node, state) {
                let out = '';
                node.childNodes.forEach(n => { out += convertNode(this, n, state); });
                return out;
            },
            convert(root) {
                const raw = convertNode(this, root, Object.assign({}, INIT_STATE));
                // 收尾：CRLF→LF → 三个及以上换行压成两个 → 去首尾空白
                return lf(raw).replace(/\n{3,}/g, '\n\n').trim();
            },
        };
        const toMarkdown = (wrap) => {
            const md = converter.convert(wrap);
            return md.trim() ? md.trim() : null;
        };

        return { toMarkdown };
    }
