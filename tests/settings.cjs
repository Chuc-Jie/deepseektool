const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { JSDOM } = require('jsdom');

const { window: w } = new JSDOM(`<textarea></textarea>
    <div class="ds-virtual-list-items"><div data-virtual-list-item-key="1">
        <div class="ds-message"><div class="ds-collapsible-text">Question</div></div>
    </div></div>
    <div class="md-code-block"><pre><code>first</code></pre></div>
    <div class="md-code-block"><pre><code>second</code></pre></div>`, {
    url: 'https://chat.deepseek.com/', runScripts: 'outside-only', pretendToBeVisual: true,
});
const d = w.document;
const saved = new Map([['deepseek_folder_manager_data_v2', '{"folders":[],"links":{}}']]);
const menus = new Map();
const errors = [];
Object.assign(w, {
    GM_getValue: (key, fallback) => saved.has(key) ? saved.get(key) : fallback,
    GM_setValue: (key, value) => saved.set(key, value),
    GM_registerMenuCommand: (name, fn) => menus.set(name, fn),
    GM_addStyle() {}, confirm: () => true,
    ResizeObserver: class { observe() {} disconnect() {} unobserve() {} },
});
w.console.error = (...args) => errors.push(args.join(' '));
w.addEventListener('error', event => errors.push(event.message));
async function checkExportEntries() {
    menus.get('导出对话')();
    const selected = () => d.querySelector('.ds-message input');
    selected().click();
    menus.get('导出对话')();
    assert.ok(selected().checked);
    menus.get('设置')();
    const [restart, clear] = d.querySelectorAll('.ds-md-export-run');
    saved.set('deepseek_md_export_prefs', '{"format":"md"}');
    clear.click();
    assert.equal(saved.get('deepseek_md_export_prefs'), '');
    restart.click();
    assert.equal(d.querySelector('#ds-control-panel-overlay'), null);
    assert.equal(selected().checked, false);
    d.querySelector('.ds-md-cancel-sel').click();
    menus.get('设置')();
    const enabled = d.querySelector('[data-page="mdexport"] input[type=checkbox]');
    enabled.click();
    d.querySelector('.ds-md-export-run').click();
    menus.get('导出对话')();
    assert.ok(enabled.isConnected);
    assert.equal(selected(), null);
    enabled.click();
    d.querySelector('#ds-control-panel-overlay').click();
    d.querySelectorAll('.ds-code-export-btn')[1].click();
    const preview = d.querySelector('.ds-ci-preview-wrap');
    for (let i = 0; i < 50 && !preview.shadowRoot; i++) {
        await new Promise(resolve => w.setTimeout(resolve, 10));
    }
    assert.match(preview.shadowRoot.querySelector('pre').textContent, /second/);
    d.querySelector('.ds-ci-close').click();
    assert.deepEqual(errors, []);
}

async function checkSettings() {
    w.eval(readFileSync(join(__dirname, '../deepseektool.user.js'), 'utf8'));
    d.dispatchEvent(new w.Event('DOMContentLoaded'));
    await checkExportEntries();
    menus.get('设置')();
    const toggle = () => d.querySelector('[data-page="wide"] input[type=checkbox]');
    const wide = () => d.documentElement.classList.contains('ds-wide-screen');
    const input = toggle();
    input.click();
    assert.equal(saved.get('deepseek_wide_screen'), true);
    assert.ok(wide() && input.isConnected);

    saved.set('deepseek_wide_screen', false);
    d.dispatchEvent(new w.CustomEvent('ds-storage-changed', {
        detail: { keys: ['deepseek_wide_screen', 'unrelated'] },
    }));
    assert.equal(wide(), false);
    assert.equal(toggle().checked, false);
    toggle().click();
    d.querySelector('#ds-panel-reset').click();
    assert.deepEqual(errors, []);
    assert.equal(wide(), false);
    assert.equal(saved.get('deepseek_wide_screen_width'), 1000);
    assert.equal(saved.get('deepseek_folder_manager_enabled'), false);
    assert.equal(saved.get('deepseek_folder_manager_data_v2'), '{"folders":[],"links":{}}');
    menus.get('设置')();
    toggle().click();
    const write = w.GM_setValue;
    w.GM_setValue = (key, value) => {
        if (key === 'deepseek_wide_screen_width') throw Error('storage full');
        write(key, value);
    };
    let failures = 0;
    d.addEventListener('ds-storage-error', () => failures++);
    d.querySelector('#ds-panel-reset').click();
    assert.equal(saved.get('deepseek_wide_screen'), false);
    assert.equal(wide(), false);
    assert.equal(failures, 1);
    assert.deepEqual(errors, []);
    assert.equal(toggle().checked, false);
    console.log('设置面板、跨页同步与恢复默认通过');
}
checkSettings().finally(() => w.close()).catch(error => {
    console.error(error);
    process.exitCode = 1;
});
