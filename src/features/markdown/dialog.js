    function createMdDialog({ CLS }, { orderedKeys, getRecord },
        { TEMPLATE_PLAIN, TEMPLATES, QUESTION_TEMPLATES, templatesFor },
        { extractPreview, previewHtml }) {
        let dialogEl = null;
        let dialogCleanup = null;
        // ---------- 模态框（两步：导出内容 → 内容模板） ----------
        // Markdown 进入模板选择，JSON 直接导出。记忆仅用于预填。
        // 弹窗选项的唯一来源：用户上次勾了「记住我的选择」才生效；否则一律走硬编码默认值。
        // 绝不回落读旧设置键 —— 那会让一个已从设置面板移除的开关继续隐形生效。
        // 默认「导出思考过程 = 开」。
        const DEFAULT_INCLUDE_REASONING = true;
        const ALL_TEMPLATE_IDS = new Set(
            [TEMPLATE_PLAIN.id].concat(TEMPLATES.map(t => t.id), QUESTION_TEMPLATES.map(t => t.id))
        );
        function currentPrefs() {
            let saved = null;
            try { saved = JSON.parse(GM_getValue(STORAGE_MD_EXPORT_PREFS, '') || 'null'); } catch (e) { saved = null; }
            // 只有用户真的勾过「记住我的选择」才会有落库值；没有就用默认
            const hasSaved = !!saved && typeof saved === 'object';
            const s = hasSaved ? saved : {};
            return {
                includeReasoning: typeof s.includeReasoning === 'boolean' ? s.includeReasoning : DEFAULT_INCLUDE_REASONING,
                templateId: ALL_TEMPLATE_IDS.has(s.templateId) ? s.templateId : TEMPLATE_PLAIN.id,
                remember: s.remember === true,
            };
        }
        function savePrefs(p) {
            try { GM_setValue(STORAGE_MD_EXPORT_PREFS, JSON.stringify(p)); } catch (e) { /* 忽略 */ }
        }
        // 清除记忆 = 清掉「记住我的选择」+ 一并归零 v1 遗留键（否则老用户会一直被隐形开关影响）
        function clearPrefs() {
            try { GM_setValue(STORAGE_MD_EXPORT_PREFS, ''); } catch (e) { /* 忽略 */ }
            LEGACY_MD_KEYS.forEach(k => { try { GM_setValue(k, false); } catch (e) { /* 忽略 */ } });
        }
        function openDialog(selectedKeys, onConfirm) {
            // 从缓存取记录（可能包含已滚出视野的消息）—— 这正是长对话能导全的原因
            const recs = orderedKeys().filter(k => selectedKeys.has(k)).map(k => getRecord(k)).filter(Boolean);
            if (!recs.length) { showToast('请先选择要导出的消息'); return; }
            closeDialog();

            const hasUser = recs.some(r => r.role === 'user');
            const hasAi = recs.some(r => r.role === 'assistant');
            const nUser = recs.filter(r => r.role === 'user').length;
            const nAi = recs.length - nUser;
            const prefs = currentPrefs();
            const tplList = templatesFor(hasUser, hasAi);
            const previewTexts = extractPreview(recs);   // 模板卡缩微预览的素材（最多 2 组问答）

            const modal = document.createElement('div');
            modal.className = CLS.MODAL;
            modal.innerHTML = `
                <div class="${CLS.DIALOG}" role="dialog" aria-modal="true" aria-label="导出对话内容">
                    <div class="ds-md-dlg-header">
                        <h2 class="${CLS.TITLE}">选择导出内容</h2>
                        <button type="button" class="ds-md-dlg-close" aria-label="关闭">✕</button>
                    </div>
                    <div class="ds-md-dlg-body">
                        <div class="ds-md-step ${CLS.STEP_CONTENT}">
                            <p class="${CLS.SUB}">即将导出 ${recs.length} 条消息（提问 ${nUser} 条 · 回答 ${nAi} 条）：</p>
                            <div class="ds-md-field">
                                <div class="ds-md-field-label">导出格式</div>
                                <div class="ds-md-format-options">
                                    <button type="button" class="${CLS.FMT_BTN} is-active" data-format="md"><span>Markdown</span></button>
                                    <button type="button" class="${CLS.FMT_BTN}" data-format="json"><span>JSON</span></button>
                                </div>
                            </div>
                        </div>
                        <div class="ds-md-step ${CLS.STEP_TEMPLATE}" style="display:none">
                            <div class="ds-md-tpl-head">
                                <button type="button" class="${CLS.BACK}">‹ 返回</button>
                                <p class="${CLS.SUB} ds-md-tpl-sub">点击所需模板即可导出：</p>
                            </div>
                            <div class="ds-md-template-options"></div>
                        </div>
                    </div>
                    <div class="ds-md-dlg-footer">
                        <div class="ds-md-footer-left">
                            <label class="ds-md-opt"><input type="checkbox" class="ds-md-switch ds-md-chk-reasoning"><span>导出思考过程</span><em class="ds-md-hint">需页面上展开过「已思考」</em></label>
                            <label class="${CLS.REMEMBER}"><input type="checkbox" class="ds-md-chk-remember"><span>记住我的选择，后续不再询问</span></label>
                        </div>
                        <div class="${CLS.ACTIONS}">
                            <button type="button" class="${CLS.CANCEL_DLG}">重新选择</button>
                        </div>
                    </div>
                </div>`;

            const q = (s) => modal.querySelector('.' + s);
            const stepContent = q(CLS.STEP_CONTENT);
            const stepTemplate = q(CLS.STEP_TEMPLATE);
            const titleEl = q(CLS.TITLE);
            const subEl = q(CLS.SUB);
            const tplSub = modal.querySelector('.ds-md-tpl-sub');
            const tplBox = modal.querySelector('.ds-md-template-options');
            const rememberWrap = q(CLS.REMEMBER);
            const rememberChk = modal.querySelector('.ds-md-chk-remember');
            const actions = q(CLS.ACTIONS);
            const reasoningChk = modal.querySelector('.ds-md-chk-reasoning');
            const backBtn = q(CLS.BACK);

            // 预填（来自上次「记住我的选择」）
            reasoningChk.checked = prefs.includeReasoning;
            rememberChk.checked = prefs.remember;

            const readOpts = () => ({
                includeReasoning: !!reasoningChk.checked,
                templateId: null,
            });

            const persist = (templateId) => {
                // 未勾选 = 用户明确表示「这次不要记住」→ 必须把既有记忆清掉。
                // 只做「不写入」会让上一轮的 remember:true 继续生效，下次仍然预填（隐形状态）。
                if (!rememberChk.checked) {
                    try { GM_setValue(STORAGE_MD_EXPORT_PREFS, ''); } catch (e) { /* 忽略 */ }
                    return;
                }
                const o = readOpts();
                savePrefs({ includeReasoning: o.includeReasoning, templateId, remember: true });
            };

            const finish = (templateId) => {
                const o = readOpts();
                o.templateId = templateId;
                o.format = 'md';
                persist(templateId);
                closeDialog();
                onConfirm(o);
            };

            // JSON 是结构化数据，没有「内容模板」这一层 → 点格式即导出，不进步 2。
            // 因此这里**不写偏好**：remember 开关在步 1 是隐藏的，落库等于让看不见的控件改写记忆。
            const finishJson = () => {
                const o = readOpts();
                o.templateId = null;
                o.format = 'json';
                closeDialog();
                onConfirm(o);
            };

            const showContentStep = (animate) => {
                stepContent.style.display = '';
                stepTemplate.style.display = 'none';
                titleEl.textContent = '选择导出内容';
                subEl.textContent = `即将导出 ${recs.length} 条消息（提问 ${nUser} 条 · 回答 ${nAi} 条）：`;
                actions.hidden = false;
                rememberWrap.hidden = true;    // 步 1 还没选模板，无可记住的内容
                modal.querySelector('.' + CLS.DIALOG).classList.remove('is-template-step');
                // 仅「从模板步返回」时播滑入动画（首次打开不播）
                if (animate) {
                    stepContent.classList.add('step-slide-back');
                    requestAnimationFrame(() => stepContent.classList.remove('step-slide-back'));
                }
            };
            const showTemplateStep = () => {
                stepContent.style.display = 'none';
                stepTemplate.style.display = '';
                titleEl.textContent = '选择内容模板';
                if (tplSub) tplSub.textContent = '点击所需模板即可导出：';
                actions.hidden = true;
                rememberWrap.hidden = false;
                modal.querySelector('.' + CLS.DIALOG).classList.add('is-template-step');
                // 模板清单已按选中内容（是否只有提问）确定，与步 1 的选项无关
                renderTemplates();
                stepTemplate.classList.add('step-slide-in');
                requestAnimationFrame(() => stepTemplate.classList.remove('step-slide-in'));
            };

            function renderTemplates() {
                tplBox.innerHTML = '';
                tplList.forEach(t => {
                    const card = document.createElement('button');
                    card.type = 'button';
                    card.className = CLS.TPL_CARD;
                    card.dataset.template = t.id;
                    if (t.id === prefs.templateId) card.classList.add('is-remembered');
                    // 结构：上半 = 132px 缩微预览，下半 = 名称 + 描述
                    const pv = document.createElement('div');
                    pv.className = 'ds-md-pv';
                    pv.innerHTML = previewHtml(t.id, previewTexts);
                    const info = document.createElement('div');
                    info.className = 'ds-md-tpl-info';
                    const nm = document.createElement('span');
                    nm.className = 'ds-md-tpl-name';
                    nm.textContent = t.name;
                    const ds = document.createElement('span');
                    ds.className = 'ds-md-tpl-desc';
                    ds.textContent = t.desc;
                    info.appendChild(nm);
                    info.appendChild(ds);
                    card.appendChild(pv);
                    card.appendChild(info);
                    card.addEventListener('click', () => finish(t.id));
                    tplBox.appendChild(card);
                });
            }

            // 格式卡：Markdown 进步 2 选内容模板；JSON 就地导出
            modal.querySelectorAll('.' + CLS.FMT_BTN).forEach(btn => {
                btn.addEventListener('click', () => {
                    if (btn.dataset.format === 'json') { finishJson(); return; }
                    showTemplateStep();
                });
            });
            backBtn.addEventListener('click', () => showContentStep(true));
            q(CLS.CANCEL_DLG).addEventListener('click', () => { closeDialog(); });   // 回到选择态（不退出）
            modal.querySelector('.ds-md-dlg-close').addEventListener('click', () => { closeDialog(); });
            modal.addEventListener('click', (e) => { if (e.target === modal) closeDialog(); });

            const onKey = (e) => { if (e.key === 'Escape') closeDialog(); };
            document.addEventListener('keydown', onKey);
            dialogCleanup = () => document.removeEventListener('keydown', onKey);

            showContentStep();
            document.body.appendChild(modal);
            dialogEl = modal;
            return true;
        }

        function closeDialog() {
            if (dialogCleanup) { try { dialogCleanup(); } catch (e) { /* 忽略 */ } dialogCleanup = null; }
            if (dialogEl) { try { dialogEl.remove(); } catch (e) { /* 忽略 */ } dialogEl = null; }
        }

        return { openDialog, clearPrefs };
    }
