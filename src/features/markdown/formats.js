    function createMdFormats({ collectRecords, getRecord }, { toMarkdown },
        { normalizeContent, wrapFromSource }, { TEMPLATE_DECORATORS, templateNameOf }) {
        // ---------- 文件名生成 ----------
        const FALLBACK_TITLE = 'DeepSeek对话';
        function resolveTitle() {
            let t = String(document.title || '').trim();
            const SUFFIX = ' - DeepSeek';
            if (t.endsWith(SUFFIX)) t = t.slice(0, -SUFFIX.length).trim();
            return t || FALLBACK_TITLE;
        }
        const pad2 = (n) => String(n).padStart(2, '0');
        // 文件名时间戳：YYYY-MM-DD-HH-mm（带时分，避免同日多次导出互相覆盖）
        function formatExportDate(d) {
            const t = (d instanceof Date && !Number.isNaN(d.getTime())) ? d : new Date();
            return `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}-${pad2(t.getHours())}-${pad2(t.getMinutes())}`;
        }
        // 空格→下划线、Windows 非法字符→下划线、截断到 limit 字（默认 50）
        const FILENAME_MAX = 50;
        function sanitizeFilename(name, limit) {
            return (String(name == null ? '' : name).trim() || FALLBACK_TITLE)
                .replace(/\s+/g, '_')
                .replace(/[<>:"/\\|?*]/g, '_')
                .substring(0, typeof limit === 'number' && limit > 0 ? limit : FILENAME_MAX);
        }
        function buildFilename(ext) {
            const base = resolveTitle();
            const stamp = mdExportAppendDate ? formatExportDate() : '';
            // 时间戳必须原样保留：先按「总长 - 时间戳 - 连接符」截标题，再拼接。
            // 若先拼后截（旧实现），长标题会把时间戳整段截掉，「避免重名覆盖」的承诺即失效。
            if (!stamp) return sanitizeFilename(base) + '.' + ext;
            const room = FILENAME_MAX - stamp.length - 1;
            return sanitizeFilename(base, room > 0 ? room : FILENAME_MAX) + '-' + stamp + '.' + ext;
        }
        function download(text, filename, mime) {
            const blob = new Blob([text], { type: mime || 'text/markdown;charset=utf-8' });   // 不写 BOM：Markdown / JSON 都按 UTF-8 原文
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            a.style.display = 'none';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 100);
        }

        // opts: { includeReasoning, templateId, selectedKeys(Set<string>|null) }
        // 注意：**没有**「仅导出 AI 回答」这类选项 —— 导出哪些消息由勾选态决定
        //（勾选态已提供「全选提问 / 全选AI回答」）。在弹窗里再放一个同类开关会与之打架。
        function buildMarkdown(opts) {
            const o = opts && typeof opts === 'object' ? opts : {};
            const includeReasoning = o.includeReasoning === true;
            const templateId = o.templateId || null;
            const sel = o.selectedKeys instanceof Set ? o.selectedKeys : null;

            const { keys, pending } = collectRecords();
            if (!keys.length) return { ok: false, error: '未找到对话消息，请确认已打开一个对话。' };

            const list = sel ? keys.filter(k => sel.has(k)) : keys;
            if (!list.length) return { ok: false, error: '没有选中的消息。' };

            const recs = list.map(k => getRecord(k)).filter(Boolean);
            if (!recs.length) return { ok: false, error: '没有可导出的内容。' };

            const hasUser = recs.some(r => r.role === 'user');
            const hasAi = recs.some(r => r.role === 'assistant');
            const dec = templateId && TEMPLATE_DECORATORS[templateId] ? TEMPLATE_DECORATORS[templateId] : null;

            const parts = [];
            let aiCount = 0, userCount = 0, reasoningFound = 0;
            recs.forEach(rec => {
                const wrap = wrapFromSource(rec.role, rec.src, { includeReasoning });
                if (!wrap) return;
                // 模板装饰：用户消息序号自增（供模板编号使用）
                if (rec.role === 'user') userCount++;
                if (dec) {
                    const fn = rec.role === 'user' ? dec.onUser : dec.onAi;
                    try { if (typeof fn === 'function') fn(wrap, userCount); } catch (e) { console.warn('[deepseektool] 模板装饰失败：', e); }
                }
                const md = toMarkdown(wrap);
                if (!md) return;
                if (rec.role === 'assistant') {
                    aiCount++;
                    // 「勾了导出思考过程却什么都没多」是高频困惑点 —— 统计实际命中数，交给提示层回显
                    if (includeReasoning && rec.src && rec.src.reasoningHTML) reasoningFound++;
                }
                parts.push(md);
            });
            if (!parts.length) return { ok: false, error: '对话内容为空。' };
            const head = '# ' + resolveTitle() + '\n\n';
            const body = parts.join('\n\n---\n\n');
            return { ok: true, md: head + body + '\n', count: parts.length, aiCount, pending, hasUser, hasAi, reasoningFound };
        }

        // ---------- JSON 导出 ----------
        // 每条消息一条记录，content 为 Markdown 文本（保留代码块 / 表格 / 公式），
        // reasoning 单独成字段 —— 消费方不必再靠分隔符或前缀去拆内容。
        const JSON_SCHEMA = 'deepseektool.export.v1';
        function reasoningMarkdown(src) {
            if (!src || !src.reasoningHTML) return '';
            const box = document.createElement('div');
            box.innerHTML = src.reasoningHTML;
            normalizeContent(document, box, {});
            return toMarkdown(box) || '';
        }
        function buildJson(opts) {
            const o = opts && typeof opts === 'object' ? opts : {};
            const includeReasoning = o.includeReasoning === true;
            const sel = o.selectedKeys instanceof Set ? o.selectedKeys : null;

            const { keys, pending } = collectRecords();
            if (!keys.length) return { ok: false, error: '未找到对话消息，请确认已打开一个对话。' };
            const list = sel ? keys.filter(k => sel.has(k)) : keys;
            if (!list.length) return { ok: false, error: '没有选中的消息。' };

            const messages = [];
            let reasoningFound = 0;
            list.forEach(k => {
                const rec = getRecord(k);
                if (!rec) return;
                const wrap = wrapFromSource(rec.role, rec.src, { includeReasoning: false });
                if (!wrap) return;
                const content = toMarkdown(wrap);
                if (!content) return;
                const item = { index: messages.length, role: rec.role, content };
                if (rec.role === 'assistant' && includeReasoning) {
                    const reasoning = reasoningMarkdown(rec.src);
                    if (reasoning) { item.reasoning = reasoning; reasoningFound++; }
                }
                messages.push(item);
            });
            if (!messages.length) return { ok: false, error: '对话内容为空。' };

            const payload = {
                schema: JSON_SCHEMA,
                contentFormat: 'markdown',   // content / reasoning 都是 Markdown 文本，消费方按此解析
                title: resolveTitle(),
                url: String(location.href || ''),
                exportedAt: new Date().toISOString(),
                messageCount: messages.length,
                messages,
            };
            return {
                ok: true,
                text: JSON.stringify(payload, null, 2) + '\n',
                count: messages.length,
                pending,
                reasoningFound,
            };
        }
        function runExport(o, picked) {
            const isJson = !!o && o.format === 'json';
            let r;
            try {
                r = isJson
                    ? buildJson({ includeReasoning: o.includeReasoning, selectedKeys: picked })
                    : buildMarkdown({ includeReasoning: o.includeReasoning, templateId: o.templateId, selectedKeys: picked });
            } catch (e) {
                console.error('[deepseektool] 导出失败：', e);
                showToast('导出失败：' + (e && e.message ? e.message : '未知错误'));
                return false;
            }
            if (!r.ok) { showToast(r.error); return false; }
            if (isJson) {
                download(r.text, buildFilename('json'), 'application/json;charset=utf-8');
                // 把实际生效的选项写进提示 —— 「怎么少了内容」这类疑问必须一眼可见，而不是静默发生
                let jtip = `已导出 ${r.count} 条消息为 JSON`;
                if (o.includeReasoning) {
                    jtip += r.reasoningFound
                        ? '（含思考过程，见 reasoning 字段）'
                        : '；未发现「已思考」内容，需先在页面上展开过才会被导出';
                }
                if (r.pending < 0) jtip += '；对话较长，建议先点「全选」扫描后再导出';
                showToast(jtip, (o.includeReasoning && !r.reasoningFound) || r.pending < 0 ? 5200 : 4200);
                return true;
            }
            download(r.md, buildFilename('md'));
            // 把实际生效的选项写进提示 —— 「怎么少了内容」这类疑问必须一眼可见，而不是静默发生
            let tip = `已导出 ${r.count} 条消息为 Markdown`;
            const extras = [];
            if (o.includeReasoning) extras.push('含思考过程');
            const tplName = templateNameOf(o.templateId);
            if (tplName) extras.push('模板：' + tplName);
            if (extras.length) tip += `（${extras.join(' · ')}）`;
            // 勾了「导出思考过程」但一条都没取到 → 明确告知原因，不要静默无声
            if (o.includeReasoning && !r.reasoningFound) {
                tip += '；未发现「已思考」内容，需先在页面上展开过才会被导出';
            }
            if (r.pending < 0) tip += '；对话较长，建议先点「全选」扫描后再导出';
            showToast(tip, (o.includeReasoning && !r.reasoningFound) || r.pending < 0 ? 5200 : 4200);
            return true;
        }

        return { buildMarkdown, buildJson, runExport };
    }
