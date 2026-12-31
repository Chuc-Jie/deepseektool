const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');

// 通过实际选择、模板预览和 Blob 下载验证，避免依赖模块内部变量。
const { window: w } = new JSDOM(`<title>Notes</title>
    <div class="ds-virtual-list-items">
        <div data-virtual-list-item-key="1"><div class="ds-message">
            <div class="ds-collapsible-text">Question</div>
        </div></div>
        <div data-virtual-list-item-key="2"><div class="ds-message">
            <div class="ds-think-content"><div class="ds-markdown">Reason</div></div>
            <div class="ds-markdown"><p>Answer <strong>one</strong></p></div>
        </div></div>
    </div>`, { url: 'https://chat.deepseek.com/a/chat/s/1', runScripts: 'outside-only', pretendToBeVisual: true });
const d = w.document;
const saved = new Map();
const files = [];
const errors = [];
Object.assign(w, {
    Blob, runtime: { register() {} }, mdExportEnabled: true, mdExportAppendDate: false,
    STORAGE_MD_EXPORT_PREFS: 'prefs', LEGACY_MD_KEYS: [], showToast() {},
    GM_getValue: (key, fallback) => saved.get(key) ?? fallback,
    GM_setValue: (key, value) => saved.set(key, value),
});
w.addEventListener('error', event => errors.push(event.message));
w.URL.createObjectURL = blob => { files.push({ blob }); return 'blob:fixture'; };
w.URL.revokeObjectURL = () => {};
w.HTMLAnchorElement.prototype.click = function () { files.at(-1).name = this.download; };
const chat = w.eval(require('./markdown-source.cjs'));
const click = selector => d.querySelector(selector).click();

async function run() {
    chat.beginExportFlow();
    d.querySelectorAll('.ds-message input').forEach(input => input.click());
    assert.ok(await chat.exportSelected());
    click('[data-format="md"]');
    assert.equal(d.querySelectorAll('.ds-md-pv').length, 5);
    d.querySelector('.ds-md-chk-remember').checked = true;
    click('[data-template="conversation"]');
    assert.equal(chat.isSelecting(), false);
    assert.equal(files[0].name, 'Notes.md');
    const md = await files[0].blob.text();
    assert.match(md, /提问：.*Question/s);
    assert.match(md, /回答：.*Answer \*\*one\*\*/s);
    const prefs = saved.get('prefs');
    assert.equal(JSON.parse(prefs).templateId, 'conversation');

    chat.beginExportFlow();
    click('[data-virtual-list-item-key="2"] input');
    // 虚拟列表卸载选中的回答后仍应能按稳定键导出快照。
    d.querySelector('[data-virtual-list-item-key="2"]').remove();
    assert.ok(await chat.exportSelected());
    click('[data-format="json"]');
    assert.equal(files[1].name, 'Notes.json');
    const json = JSON.parse(await files[1].blob.text());
    assert.deepEqual(json.messages, [
        { index: 0, role: 'assistant', content: 'Answer **one**', reasoning: 'Reason' },
    ]);
    assert.equal(saved.get('prefs'), prefs);
    assert.deepEqual(errors, []);
    console.log('对话导出：模板、选中快照、JSON 思考内容及偏好隔离通过');
}
run().finally(() => w.close()).catch(error => { console.error(error); process.exitCode = 1; });
