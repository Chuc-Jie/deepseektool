    function createMdContent({ SEL, ATTR, OWN_ATTR_PREFIX, isEl, tag, isInside }) {
        // ---------- 规范化：把 DeepSeek 的 DOM 洗成引擎认识的语义 DOM ----------

        // 表格外层滚动壳脱壳（.ds-scroll-area 会架空 table 的父子关系）
        function unwrapTableShell(root) {
            root.querySelectorAll(SEL.SCROLL_AREA).forEach(shell => {
                const tb = shell.querySelector('table');
                if (tb && shell.parentNode) shell.parentNode.replaceChild(tb, shell);
            });
        }

        // KaTeX → data-ds-md-tex / data-ds-md-math（从 MathML 的 annotation 里取回原始 LaTeX 源码）
        // 引擎只需认自有属性，与官网 KaTeX 内部结构解耦。
        function normalizeMath(root) {
            const mark = (el, tex, isDisplay) => {
                const span = document.createElement('span');
                span.setAttribute(ATTR.NODE, 'math');
                span.setAttribute(ATTR.TEX, tex);
                span.setAttribute(ATTR.MATH, isDisplay ? 'block' : 'inline');
                try { el.replaceWith(span); } catch (e) { /* 已脱离文档则忽略 */ }
            };
            root.querySelectorAll(SEL.KATEX_DISPLAY).forEach(el => {
                const ann = el.querySelector('annotation[encoding="application/x-tex"]');
                const tex = String((ann && ann.textContent) || '').trim();
                if (tex) mark(el, tex, true);
            });
            root.querySelectorAll(SEL.KATEX).forEach(el => {
                if (el.closest(SEL.KATEX_DISPLAY)) return;
                const ann = el.querySelector('annotation[encoding="application/x-tex"]');
                let tex = String((ann && ann.textContent) || '').trim();
                if (!tex) return;
                tex = tex.replace(/\r\n?|\n/g, ' ').replace(/\s{2,}/g, ' ').trim();
                mark(el, tex, false);
            });
        }

        // 代码块：提取语言 → 剥离 banner/装饰 svg → 合成 <code> 包裹
        // 真实 DOM 的 pre 只有语法高亮 span，没有 <code>，需要自己合成。
        const CODE_OP_LABEL = /^(复制|下载|展开|收起|编辑|运行|预览|copy|download|expand|collapse|edit|run)$/i;
        function normalizeCodeBlocks(root) {
            root.querySelectorAll(SEL.CODE_BLOCK).forEach(block => {
                const banner = block.querySelector(SEL.CODE_BANNER);
                let lang = '';
                if (banner) {
                    // 双 Tab（代码/图表）→ mermaid
                    const tabs = [...banner.querySelectorAll('div[role="tab"], .ds-segmented-button')]
                        .map(e => String(e.textContent || '').trim().toLowerCase())
                        .filter(Boolean);
                    if (tabs.includes('图表') && tabs.includes('代码')) lang = 'mermaid';
                    // 否则取 banner 内首个非操作按钮的短文本（banner 文案 = "语言\n复制\n下载\n展开"）
                    if (!lang) {
                        for (const sp of banner.querySelectorAll('span')) {
                            const s = String(sp.textContent || '').trim();
                            if (!s || s.length > 40 || CODE_OP_LABEL.test(s)) continue;
                            lang = s.split(/\s+/)[0].trim().toLowerCase();
                            if (lang) break;
                        }
                    }
                    banner.remove();
                }
                [...block.children].forEach(c => { if (tag(c) === 'svg') c.remove(); });
                const pre = block.querySelector('pre');
                if (!pre) return;
                [...pre.children].forEach(c => { if (tag(c) === 'svg') c.remove(); });
                let code = pre.querySelector('code');
                if (!code) {
                    code = document.createElement('code');
                    code.innerHTML = pre.innerHTML;
                    pre.innerHTML = '';
                    pre.appendChild(code);
                }
                if (lang) code.setAttribute(ATTR.LANG, lang);
            });
        }

        // <ol> 只保留 start（其余属性归零），<li> 去掉 value
        function normalizeLists(root) {
            root.querySelectorAll('ol').forEach(ol => {
                let start = 1;
                const n = Number.parseInt(String(ol.getAttribute('start') ?? '').trim(), 10);
                if (Number.isFinite(n)) start = n;
                [...ol.attributes].forEach(a => ol.removeAttribute(a.name));
                ol.setAttribute('start', String(start));
            });
            root.querySelectorAll('li').forEach(li => li.removeAttribute('value'));
        }

        // 纯文本 div → <p>（用户消息体没有 <p>，不补则得不到段落换行）
        // 注意排除自有标记元素：section 容器必须保持 <div>，否则模板装饰的 insertBefore 会产出
        // 非法的 <p> 嵌套（浏览器会重排，装饰失效）。
        const BLOCKISH = 'table, pre, ul, ol, blockquote, hr, h1, h2, h3, h4, h5, h6, .md-code-block';
        function isSimpleTextDiv(el) {
            if (tag(el) !== 'div') return false;
            try {
                if ([...el.attributes].some(a => a.name.startsWith(OWN_ATTR_PREFIX))) return false;
            } catch (e) { /* 忽略 */ }
            try {
                if (el.querySelector(BLOCKISH)) return false;
                if (el.querySelector('div')) return false;
                return !!String(el.textContent || '').trim();
            } catch (e) { return false; }
        }
        function divToParagraph(root) {
            // 自内向外替换，避免上层判定被下层替换结果影响
            [...root.querySelectorAll('div')].reverse().forEach(d => {
                if (!isSimpleTextDiv(d)) return;
                const p = document.createElement('p');
                p.innerHTML = d.innerHTML;
                try { d.replaceWith(p); } catch (e) { /* 忽略 */ }
            });
        }

        // 行内图标标记（引用角标 / 联网标识）
        // 实测结构：<span class="_2ed5dee" style="display:inline">
        //             <span style="opacity:0;margin:0 6.455px">-</span>        ← 隐藏占位，撑宽度
        //             <span style="position:absolute;left:50%">…14×14 svg…</span>  ← 悬浮图标层
        //           </span>
        // 判据用「样式特征」而非哈希类名：含 absolute 或 opacity:0 的装饰子层，且剥掉装饰后仅剩
        // 极短编号（或空）。这样官网改版换类名也不失效。
        const ABS_RE = /position\s*:\s*absolute/i;
        const ZERO_RE = /opacity\s*:\s*0(?:\.0+)?/i;
        const styleOf = (el) => String((el && el.getAttribute && el.getAttribute('style')) || '');
        function isCitationBadge(el) {
            const t = tag(el);
            if (t !== 'span' && t !== 'a') return false;
            if (isInside(el, ['pre', 'code', 'katex'])) return false;
            const kids = [...el.children];
            const hasAbs = kids.some(c => ABS_RE.test(styleOf(c)));
            const hasZero = kids.some(c => ZERO_RE.test(styleOf(c)));
            if (!hasAbs && !hasZero) return false;
            // 剥掉装饰子层后，剩余文本必须为空或极短的引用编号
            const clone = el.cloneNode(true);
            clone.querySelectorAll('svg').forEach(s => s.remove());
            clone.querySelectorAll('*').forEach(c => {
                const st = styleOf(c);
                if (ABS_RE.test(st) || ZERO_RE.test(st)) { try { c.remove(); } catch (e) { /* 忽略 */ } }
            });
            const rest = String(clone.textContent || '').replace(/[\s\u200b\ufeff\u200c\u200d]+/g, '');
            return rest.length <= 3;
        }

        // 噪音清理：引用角标 → 按钮/图标 → 装饰 svg → 空 span 解包
        // 注意顺序：角标判据依赖「绝对定位层 + 装饰 svg」，必须先于删 svg 执行。
        function stripNoise(root) {
            [...root.querySelectorAll('a, span')].forEach(n => {
                if (!n.parentNode) return;
                if (!isCitationBadge(n)) return;
                try { n.remove(); } catch (e) { /* 忽略 */ }
            });
            // 角标剥离后可能留下空链接（只剩 href）→ 一并清掉
            [...root.querySelectorAll('a')].forEach(n => {
                if (!n.parentNode) return;
                if (String(n.textContent || '').trim()) return;
                if (n.querySelector('img')) return;
                try { n.remove(); } catch (e) { /* 忽略 */ }
            });
            root.querySelectorAll('button, [role="button"], .ds-icon').forEach(n => {
                try { n.remove(); } catch (e) { /* 忽略 */ }
            });
            // 数学已抽成自有 span，其余 svg 均为装饰
            root.querySelectorAll('svg').forEach(n => {
                if (isInside(n, ['katex'])) return;
                try { n.remove(); } catch (e) { /* 忽略 */ }
            });
            [...root.querySelectorAll('span')].forEach(n => {
                if (!n.parentNode) return;
                if (n.closest('.katex, .katex-display')) return;
                const attrs = [...n.attributes].map(a => a.name);
                if (attrs.some(a => a.startsWith(OWN_ATTR_PREFIX))) return;   // 自有标记不展开
                if (attrs.includes('class')) return;                         // 带 class 的 span 保守保留
                if (String(n.textContent || '').trim()) return;              // 有文字则保留
                try {                                                        // 无 class 无属性的空 span → 解包
                    while (n.firstChild) n.parentNode.insertBefore(n.firstChild, n);
                    n.remove();
                } catch (e) { /* 忽略 */ }
            });
        }

        // 八步规范化（各自容错，单点失败不阻断其余）
        function normalizeContent(doc, root, opts) {
            const steps = [
                () => unwrapTableShell(root),
                () => normalizeMath(root),
                () => normalizeCodeBlocks(root),
                () => normalizeLists(root),
                () => divToParagraph(root),
                () => stripNoise(root),
            ];
            steps.forEach(fn => { try { fn(); } catch (e) { console.warn('[deepseektool] 导出规范化步骤失败：', e); } });
        }

        // ---------- 提取：DeepSeek DOM → 语义消息 ----------

        // AI 答案根：取消息内第一个「不在思考区里」的 .ds-markdown。
        // 陷阱：思考过程正文自身也是 .ds-markdown，且在文档顺序上位于答案之前，
        // 直接 querySelector('.ds-markdown') 会错拿到思考内容。
        // 用显式过滤（`closest('.ds-think-content')`）而非 CSS `:not(.a .b)`，兼容性更好。
        function resolveAiContent(msgEl) {
            let all = [];
            try { all = [...msgEl.querySelectorAll(SEL.AI_CONTENT)]; } catch (e) { return null; }
            for (const el of all) {
                let inThink = false;
                try { inThink = !!el.closest(SEL.THINK_CONTENT); } catch (e) { inThink = false; }
                if (!inThink) return el;
            }
            return null;
        }

        // 思考过程正文：直接取 .ds-think-content（语义类名，实测稳定）。
        // 注意结构陷阱：思考正文并不在折叠条的兄弟层，而是挂在折叠条容器（._245c867）的祖父层
        // （._74c0879）下 —— 一条消息可能有多个 .ds-think-content（分片流式输出），需全部收集。
        // 另需排除「已阅读 N 个网页」这类联网标识（同为 .ds-think-content，但不是思考过程）。
        const WEB_READ_RE = /^已阅读\s*\d+\s*个网页$/;
        function collectReasoningNodes(msgEl) {
            let nodes = [];
            try { nodes = [...msgEl.querySelectorAll(SEL.THINK_CONTENT)]; } catch (e) { return []; }
            return nodes.filter(n => {
                const txt = String(n.textContent || '').trim();
                if (!txt) return false;
                return !WEB_READ_RE.test(txt);
            });
        }

        // 用户文本根：优先语义类名 .ds-collapsible-text，回退「直接子级中文本最长且无 AI 内容/媒体/按钮」
        function resolveUserRoot(msgEl) {
            const collapsible = msgEl.querySelector(SEL.COLLAPSIBLE);
            if (collapsible) return collapsible;
            let best = null, bestLen = 0;
            [...msgEl.children].forEach(c => {
                if (!isEl(c)) return;
                try {
                    if ([...c.querySelectorAll(SEL.AI_CONTENT)].some(x => !x.closest(SEL.THINK_CONTENT))) return;
                } catch (e) { /* 忽略 */ }
                if (c.querySelector('img, video, canvas, figure, button, [role="button"]')) return;
                const len = String(c.textContent || '').trim().length;
                if (len > bestLen) { bestLen = len; best = c; }
            });
            return best;
        }

        // 只保留「思考体 + 答案体」，其余（折叠条 / 操作栏 / 引用来源 / 附件缩略图 / 头像）一律丢弃。
        // 这比逐个枚举待删选择器稳健得多 —— 官网加任何新的装饰层都不会污染输出。
        // 产出的是**语义 DOM**（不做字符串转换），以便模板装饰阶段在其上插入 h1/p/blockquote。
        //
        // 拆成「来源 → 语义 DOM」两步，是因为长对话必须靠快照导出（虚拟列表会把滚过的消息卸载）：
        // 快照存的是原始素材（HTML 串），导出时用同一个函数还原，保证两条路径产出一致。
        function wrapFromSource(role, src, opts) {
            if (!src) return null;
            const wrap = document.createElement('div');
            const fill = (host, html) => {
                if (!html) return;
                const tmp = document.createElement('div');
                tmp.innerHTML = html;
                while (tmp.firstChild) host.appendChild(tmp.firstChild);
            };
            if (role === 'assistant') {
                if (opts.includeReasoning && src.reasoningHTML) {
                    const bq = document.createElement('blockquote');
                    fill(bq, src.reasoningHTML);
                    if (bq.firstChild) wrap.appendChild(bq);
                }
                if (!src.answerHTML) return null;
                const sec = document.createElement('div');
                sec.setAttribute(ATTR.SECTION, 'answer');
                fill(sec, src.answerHTML);
                wrap.appendChild(sec);
            } else {
                if (!src.questionHTML) return null;
                const sec = document.createElement('div');
                sec.setAttribute(ATTR.SECTION, 'question');
                fill(sec, src.questionHTML);
                wrap.appendChild(sec);
            }
            normalizeContent(document, wrap, opts);
            return wrap;
        }

        return { resolveAiContent, collectReasoningNodes, resolveUserRoot, normalizeContent, wrapFromSource };
    }
