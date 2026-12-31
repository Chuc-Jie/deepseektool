    function createMdTemplates({ ATTR, tag, headingLevel }) {
        // ==================== 内容模板 ====================
        // 模板清单与装饰实现。
        // 装饰产出语义 DOM（h1/h2/p/blockquote），正好喂给上面的转换引擎直接得到 Markdown。
        // 模板清单里多加一项「原样输出」（无装饰），它也是本工具此前的默认行为。
        const TEMPLATE_PLAIN = { id: 'plain', name: '原样输出', desc: '不加任何标识前缀，原样导出问答内容' };
        const TEMPLATES = [
            { id: 'conversation', name: '简洁对话',   desc: '简洁的问答格式，用「提问」与「回答」标识每轮对话' },
            { id: 'structured',   name: '结构化笔记', desc: '以序号标题概括问题，附完整问题详情与标注前缀的回答' },
            { id: 'knowledgeDoc', name: '知识文档',   desc: '将问题作为章节标题，回答作为正文，适合整理成文档' },
            { id: 'rolePlay',     name: '角色对话',   desc: '用「我说」与「DeepSeek说」标识每轮对话，适合还原真实交流场景' },
        ];
        const QUESTION_TEMPLATES = [
            { id: 'qPlainText',  name: '问题清单（纯文本）', desc: '以纯文本序号列出问题，便于复制到聊天或笔记' },
            { id: 'qStructured', name: '问题清单（结构化）', desc: '以序号标题概括提问，附完整问题详情，适合整理问题清单' },
            { id: 'qOutline',    name: '问题大纲',           desc: '以每个提问作为章节标题，适合梳理需求与待解决问题' },
            { id: 'qCards',      name: '问题卡片',           desc: '以 Q1/Q2 卡片形式整理提问，适合快速回顾' },
        ];

        const secOf = (wrap, name) => wrap.querySelector('[' + ATTR.SECTION + '="' + name + '"]');
        // 全量问题文本：**保留换行**（仅归一 CRLF），换行交给调用方转成 `<br>`。
        // 注意不要在这个函数里压空白 —— 换行要留给调用方转成 <br>，否则多段提问会被挤成一行。
        const fullText = (el) => String((el && (el.innerText || el.textContent)) || '').replace(/\r\n?/g, '\n').trim();
        // 单行化：连续空白压成一个空格，仅用于「摘要」与「长度判断」。
        const oneLine = (s) => String(s || '').replace(/\s+/g, ' ').trim();
        const shorten = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n) + '...' : s; };
        // 用新节点替换元素内容，但保留其 class / id / 其余属性
        function replaceInner(el, nodes) {
            const cls = el.className, id = el.id;
            const attrs = [];
            try { [...el.attributes].forEach(a => { if (a.name !== 'class' && a.name !== 'id') attrs.push([a.name, a.value]); }); } catch (e) { /* 忽略 */ }
            el.innerHTML = '';
            el.className = cls;
            if (id) el.id = id;
            attrs.forEach(([k, v]) => { try { el.setAttribute(k, v); } catch (e) { /* 忽略 */ } });
            (Array.isArray(nodes) ? nodes : [nodes]).forEach(n => { if (n) el.appendChild(n); });
        }
        function injectBefore(el, node) {
            if (!node) return;
            if (el.firstChild) el.insertBefore(node, el.firstChild);
            else el.appendChild(node);
        }
        // 问题正文折叠成单段（`<br>` 分节），不保留原有块级结构。
        function collapseToParagraph(sec) {
            const text = fullText(sec);
            const p = document.createElement('p');
            p.setAttribute('style', 'margin:0');
            String(text).split('\n').forEach((line, i) => {
                if (i > 0) p.appendChild(document.createElement('br'));
                p.appendChild(document.createTextNode(line));
            });
            replaceInner(sec, p);
        }
        // 内容标题整体降一级（h1→h2 …），仅当内容里存在 h1 时才降
        // 目的：让正文标题层级落在模板插入的 h1 之下
        function demoteHeadings(sec) {
            let hasH1 = false;
            try { hasH1 = !!sec.querySelector('h1'); } catch (e) { hasH1 = false; }
            if (!hasH1) return;
            let list = [];
            try { list = [...sec.querySelectorAll('h1, h2, h3, h4, h5, h6')]; } catch (e) { return; }
            for (let i = list.length - 1; i >= 0; i--) {
                const h = list[i];
                if (!h || !h.parentNode) continue;
                const lv = headingLevel(tag(h));
                if (!lv || lv >= 6) continue;
                const nh = document.createElement('h' + Math.min(lv + 1, 6));
                try { [...h.attributes].forEach(a => nh.setAttribute(a.name, a.value)); } catch (e) { /* 忽略 */ }
                while (h.firstChild) nh.appendChild(h.firstChild);
                try { h.parentNode.replaceChild(nh, h); } catch (e) { /* 忽略 */ }
            }
        }
        const boldLabel = (text) => {
            const p = document.createElement('p');
            p.setAttribute('style', 'margin:0;margin-bottom:8px');
            const s = document.createElement('strong');
            s.textContent = text;
            p.appendChild(s);
            return p;
        };
        // 结构化笔记 / 问题清单（结构化）：序号 h1 + 摘要，超长时补「问题详情」。
        // 摘要用**单行化文本**判断长度与截断；「问题详情」用**保留换行**的全文（换行转 <br>）
        function structuredHeader(sec, index, hLevel) {
            const level = Math.min(Math.max(hLevel || 1, 1), 6);
            const full = fullText(sec);
            const sum = oneLine(full);
            const box = document.createElement('div');
            box.setAttribute('style', 'margin-bottom:8px');
            const h = document.createElement('h' + level);
            h.textContent = index + '、' + shorten(sum, 15);
            box.appendChild(h);
            if (sum.length > 15) {
                const detail = document.createElement('div');
                detail.setAttribute('style', 'margin-top:4px;margin-bottom:12px;color:#666');
                const p = document.createElement('p');
                p.setAttribute('style', 'margin:0');
                const s = document.createElement('strong');
                s.textContent = '问题详情：';
                p.appendChild(s);
                p.appendChild(document.createElement('br'));
                const lines = full.split('\n');
                lines.forEach((line, i) => {
                    p.appendChild(document.createTextNode(line));
                    if (i < lines.length - 1) p.appendChild(document.createElement('br'));
                });
                detail.appendChild(p);
                box.appendChild(detail);
            }
            replaceInner(sec, box);
        }
        // 知识文档（h1）/ 问题大纲（h2）：序号标题，层级由调用方传入。
        function outlineHeader(sec, index, hLevel, maxLen) {
            const level = Math.min(Math.max(hLevel || 2, 1), 6);
            const h = document.createElement('h' + level);
            h.textContent = index + '. ' + shorten(oneLine(fullText(sec)), maxLen);
            replaceInner(sec, h);
        }

        const TEMPLATE_DECORATORS = {
            conversation: {
                onUser: (wrap) => { const s = secOf(wrap, 'question'); if (s) { collapseToParagraph(s); injectBefore(s, boldLabel('提问：')); } },
                onAi: (wrap) => { const s = secOf(wrap, 'answer'); if (s) injectBefore(s, boldLabel('回答：')); },
            },
            structured: {
                onUser: (wrap, n) => { const s = secOf(wrap, 'question'); if (s) structuredHeader(s, n, 1); },
                onAi: (wrap) => { const s = secOf(wrap, 'answer'); if (!s) return; injectBefore(s, boldLabel('回答（Answer）：')); demoteHeadings(s); },
            },
            knowledgeDoc: {
                // 序号标题用 h1（章节标题与 structured 同级）
                onUser: (wrap, n) => { const s = secOf(wrap, 'question'); if (s) outlineHeader(s, n, 1, 60); },
                onAi: (wrap) => { const s = secOf(wrap, 'answer'); if (s) demoteHeadings(s); },
            },
            rolePlay: {
                // 角色对话 onUser：折叠成单段 + 「我说：」。折叠不可省，否则多段提问会破坏格式
                onUser: (wrap) => { const s = secOf(wrap, 'question'); if (s) { collapseToParagraph(s); injectBefore(s, boldLabel('我说：')); } },
                onAi: (wrap) => { const s = secOf(wrap, 'answer'); if (s) injectBefore(s, boldLabel('DeepSeek说：')); },
            },
            qStructured: {
                onUser: (wrap, n) => { const s = secOf(wrap, 'question'); if (s) structuredHeader(s, n, 1); },
                onAi: () => { },
            },
            qOutline: {
                // 序号标题默认 h2（n=2）
                onUser: (wrap, n) => { const s = secOf(wrap, 'question'); if (s) outlineHeader(s, n, 2, 60); },
                onAi: () => { },
            },
            qCards: {
                onUser: (wrap, n) => {
                    const s = secOf(wrap, 'question');
                    if (!s) return;
                    const box = document.createElement('div');
                    box.setAttribute('style', 'margin-bottom:8px');
                    const h = document.createElement('h1');
                    h.setAttribute('style', 'margin:0;margin-bottom:4px;color:#4f46e5');
                    h.textContent = 'Q' + n + '：';
                    box.appendChild(h);
                    const bq = document.createElement('blockquote');
                    bq.setAttribute('style', 'margin:0 0 8px 0;padding:8px 16px;border-left:3px solid #4f46e5;color:#555;background:rgba(79,70,229,0.04);border-radius:0 6px 6px 0');
                    const p = document.createElement('p');
                    p.setAttribute('style', 'margin:0');
                    fullText(s).split('\n').forEach((line, i, arr) => {
                        p.appendChild(document.createTextNode(line));
                        if (i < arr.length - 1) p.appendChild(document.createElement('br'));
                    });
                    bq.appendChild(p);
                    box.appendChild(bq);
                    replaceInner(s, box);
                },
                onAi: () => { },
            },
            qPlainText: {
                onUser: (wrap, n) => {
                    const s = secOf(wrap, 'question');
                    if (!s) return;
                    const p = document.createElement('p');
                    p.setAttribute('style', 'margin:0');
                    p.appendChild(document.createTextNode(n + '. '));
                    fullText(s).split('\n').forEach((line, i) => {
                        if (i > 0) p.appendChild(document.createElement('br'));
                        p.appendChild(document.createTextNode(line));
                    });
                    replaceInner(s, p);
                },
                onAi: () => { },
            },
        };
        // 按选中内容返回可选模板清单：
        // 只有提问（无回答）→ 问题清单类；否则 → 问答类
        function templatesFor(hasUser, hasAi) {
            const base = (hasUser && !hasAi) ? QUESTION_TEMPLATES : TEMPLATES;
            return [TEMPLATE_PLAIN].concat(base);
        }
        const templateNameOf = (id) => {
            if (!id) return '';
            if (id === TEMPLATE_PLAIN.id) return TEMPLATE_PLAIN.name;
            const hit = TEMPLATES.concat(QUESTION_TEMPLATES).find(t => t.id === id);
            return hit ? hit.name : '';
        };

        return { TEMPLATE_PLAIN, TEMPLATES, QUESTION_TEMPLATES, TEMPLATE_DECORATORS, templatesFor, templateNameOf };
    }
