const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { JSDOM } = require('jsdom');

const { window: w } = new JSDOM('<textarea></textarea>', {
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
try {
    w.eval(readFileSync(join(__dirname, '../deepseektool.user.js'), 'utf8'));
    d.dispatchEvent(new w.Event('DOMContentLoaded'));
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
} finally {
    w.close();
}
