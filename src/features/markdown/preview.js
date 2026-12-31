    function createMdPreview({ OWN_ATTR_PREFIX }, { wrapFromSource }) {
        // ==================== 模板预览 ====================
        // 每张模板卡上方都有一段 132px 的「缩微排版预览」，用真实选中内容渲染，
        // 让用户在点之前就看懂模板长什么样。这里按同样思路实现，但复用自己的标准化 DOM。

        // 采集预览素材：既有问答时最多 2 组；只选提问时最多 8 条
        // 入参是记录数组 [{role, src}]，因此**已滚出视野的消息也能参与预览**。
        function extractPreview(recs) {
            const questions = [], answers = [];
            const hasAi = recs.some(r => r.role === 'assistant');
            for (const rec of recs) {
                let wrap = null;
                try { wrap = wrapFromSource(rec.role, rec.src, { includeReasoning: false }); } catch (e) { wrap = null; }
                if (!wrap) continue;
                // 剥掉自有属性与 style/class/id，只留语义标签（strong/code/table…），交给预览 CSS 接管
                try {
                    [...wrap.querySelectorAll('*')].forEach(n => {
                        [...n.attributes].forEach(a => {
                            if (a.name.startsWith(OWN_ATTR_PREFIX) || a.name === 'style' || a.name === 'class' || a.name === 'id') {
                                n.removeAttribute(a.name);
                            }
                        });
                    });
                } catch (e) { /* 忽略 */ }
                const html = String(wrap.innerHTML || '').trim();
                if (!html) continue;
                if (rec.role === 'assistant') answers.push(html); else questions.push(html);
                if (hasAi) {
                    if (questions.length >= 2 && answers.length >= 2) break;
                } else if (questions.length >= 8) break;
            }
            return { questions, answers };
        }

        // 按纯文本长度截断但**保留 DOM 结构**
        function clipHtml(html, limit) {
            if (!html) return '';
            const holder = document.createElement('div');
            holder.innerHTML = html;
            if (String(holder.textContent || '').length <= limit) return html;
            let used = 0;
            const out = document.createElement('div');
            const walk = (node, parent) => {
                if (used >= limit) return false;
                if (node.nodeType === Node.TEXT_NODE) {
                    const room = limit - used;
                    const text = node.textContent || '';
                    if (text.length > room) {
                        parent.appendChild(document.createTextNode(text.slice(0, room) + '...'));
                        used = limit;
                        return false;
                    }
                    parent.appendChild(node.cloneNode(true));
                    used += text.length;
                } else if (node.nodeType === Node.ELEMENT_NODE) {
                    const el = node.cloneNode(false);
                    parent.appendChild(el);
                    for (const child of node.childNodes) if (!walk(child, el)) return false;
                }
                return true;
            };
            for (const child of holder.childNodes) if (!walk(child, out)) break;
            return out.innerHTML;
        }
        // 取纯文本摘要并转义
        function plainHtml(html, limit) {
            if (!html) return '';
            const holder = document.createElement('div');
            holder.innerHTML = html;
            const text = String(holder.textContent || '').replace(/\s+/g, ' ').trim();
            if (!text) return '';
            const cut = text.length > limit ? text.slice(0, limit) + '...' : text;
            const esc = document.createElement('div');
            esc.textContent = cut;
            return esc.innerHTML;
        }
        const pvC = (inner, mod) => (inner ? `<div class="ds-md-pv-c${mod ? ' ' + mod : ''}">${inner}</div>` : '');

        // 每套模板的缩微预览骨架（自有 ds-md-pv-* 前缀，避免与页面样式冲突）
        function previewHtml(id, texts) {
            const q = (texts && texts.questions) || [];
            const a = (texts && texts.answers) || [];
            const n = q[0] || '', o = q[1] || '', r = q[2] || '', i = q[3] || '', s4 = q[4] || '', s5 = q[5] || '';
            const l = a[0] || '', d = a[1] || '';
            const line = (cls, html) => `<div class="ds-md-pv-line${cls ? ' ' + cls : ''}">${html}</div>`;
            const H1 = 'ds-md-pv-line--h1', BOLD = 'ds-md-pv-line--bold', ACC = 'ds-md-pv-line--accent';
            const MUTED = 'ds-md-pv-c--muted';
            const div = '<div class="ds-md-pv-div"></div>';
            const gap = '<div class="ds-md-pv-gap"></div>';
            const sec = (inner) => `<div class="ds-md-pv-sec">${inner}</div>`;

            const maps = {
                plain: () => sec(pvC(clipHtml(n, 200))) +
                    (l ? gap + sec(pvC(clipHtml(l, 200))) : ''),
                structured: () => sec(
                    line(H1, '1、' + plainHtml(n, 15)) +
                    line(BOLD, '问题详情：') +
                    pvC(clipHtml(n, 100), MUTED) + gap +
                    line(BOLD, '回答（Answer）：') + pvC(clipHtml(l, 150))
                ) + (o ? div + sec(
                    line(H1, '2、' + plainHtml(o, 15)) +
                    line(BOLD, '问题详情：') +
                    pvC(clipHtml(o, 100), MUTED) + gap +
                    line(BOLD, '回答（Answer）：') + pvC(clipHtml(d, 150))
                ) : ''),
                conversation: () => sec(
                    line(BOLD, '提问：') + pvC(clipHtml(n, 100), MUTED) + gap +
                    line(BOLD, '回答：') + pvC(clipHtml(l, 200))
                ) + (o ? div + sec(
                    line(BOLD, '提问：') + pvC(clipHtml(o, 100), MUTED) + gap +
                    line(BOLD, '回答：') + pvC(clipHtml(d, 200))
                ) : ''),
                knowledgeDoc: () => sec(
                    line(H1, '1. ' + plainHtml(n, 40)) + pvC(clipHtml(l, 250))
                ) + (o ? gap + sec(
                    line(H1, '2. ' + plainHtml(o, 40)) + pvC(clipHtml(d, 250))
                ) : ''),
                rolePlay: () => sec(
                    line(BOLD, '我说：') + pvC(clipHtml(n, 100), MUTED) + gap +
                    line(BOLD, 'DeepSeek说：') + pvC(clipHtml(l, 200))
                ) + (o ? div + sec(
                    line(BOLD, '我说：') + pvC(clipHtml(o, 100), MUTED) + gap +
                    line(BOLD, 'DeepSeek说：') + pvC(clipHtml(d, 200))
                ) : ''),
                qStructured: () => sec(
                    line(H1, '1、' + plainHtml(n, 15)) +
                    line(BOLD, '问题详情：') + pvC(clipHtml(n, 160), MUTED)
                ) + (o ? div + sec(
                    line(H1, '2、' + plainHtml(o, 15)) +
                    line(BOLD, '问题详情：') + pvC(clipHtml(o, 160), MUTED)
                ) : ''),
                qOutline: () => sec(line(H1, '1. ' + plainHtml(n, 60))) +
                    (o ? sec(line(H1, '2. ' + plainHtml(o, 60))) : '') +
                    (r ? sec(line(H1, '3. ' + plainHtml(r, 60))) : '') +
                    (i ? sec(line(H1, '4. ' + plainHtml(i, 60))) : '') +
                    (s4 ? sec(line(H1, '5. ' + plainHtml(s4, 60))) : ''),
                qCards: () => `<div class="ds-md-pv-card">` +
                    line(ACC + ' ' + BOLD, 'Q1：') +
                    `<div class="ds-md-pv-quote">${pvC(clipHtml(n, 140))}</div></div>` +
                    (o ? `<div class="ds-md-pv-card">` +
                        line(ACC + ' ' + BOLD, 'Q2：') +
                        `<div class="ds-md-pv-quote">${pvC(clipHtml(o, 140))}</div></div>` : ''),
                qPlainText: () => sec(
                    line('', '1. ' + plainHtml(n, 92)) +
                    (o ? line('', '2. ' + plainHtml(o, 92)) : '') +
                    (r ? line('', '3. ' + plainHtml(r, 92)) : '') +
                    (i ? line('', '4. ' + plainHtml(i, 92)) : '') +
                    (s4 ? line('', '5. ' + plainHtml(s4, 92)) : '') +
                    (s5 ? line('', '6. ' + plainHtml(s5, 92)) : '')
                ),
            };
            const fn = maps[id];
            return fn ? fn() : '';
        }

        return { extractPreview, previewHtml };
    }
