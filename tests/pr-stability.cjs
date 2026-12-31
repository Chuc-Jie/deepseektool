const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInContext } = require('node:vm');
const { JSDOM } = require('jsdom');

function fixture(t, html, config, ...modules) {
    const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'https://chat.deepseek.com/a/chat/s/demo' });
    const { window } = dom;
    const features = {};
    Object.assign(window, config, { runtime: { register(unit) { features[unit.id] = unit; } } });
    t.after(() => window.close());
    const source = modules.map(name => name === 'folder'
        ? require('./folder-source.cjs')
        : readFileSync(join(__dirname, '../src/features', name + '.js'), 'utf8')).join('\n');
    runInContext(source + (modules.includes('code-fold/icons') ? '\nObject.assign(window, { ICON_CHEVRON_DOWN, ICON_CHEVRON_UP });' : ''), dom.getInternalVMContext());
    return { window, document: window.document, features };
}

test('IME Enter stays native; ordinary Ctrl+Enter sends once, destroy unbinds', t => {
    const { window, document, features } = fixture(t, '<textarea></textarea>', { ctrlEnterEnabled: true }, 'shortcut');
    const input = document.querySelector('textarea');
    const seen = [];
    input.addEventListener('keydown', e => seen.push(e));
    features.shortcut.init(new window.AbortController().signal);
    function enter(options) {
        const event = new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...options });
        input.dispatchEvent(event);
        return event;
    }
    for (const options of [{ isComposing: true }, { keyCode: 229, ctrlKey: true }, { isComposing: true, metaKey: true }]) {
        const original = enter(options);
        assert.equal(original.defaultPrevented, false);
        assert.equal(seen.pop(), original);
    }
    enter({});
    assert.equal(seen.length, 0);
    assert.ok(enter({ ctrlKey: true }).defaultPrevented);
    assert.equal(seen.length, 1);
    assert.equal(seen.pop().ctrlKey, false);
    features.shortcut.destroy();
    const native = enter({});
    assert.equal(seen.pop(), native);
});

test('corrupt folders cannot be overwritten; valid storage refresh unlocks saving', t => {
    let raw, flush;
    const writes = [], notices = [];
    const { document, features } = fixture(t, '<aside style="overflow-y:auto"><a href="/a/chat/s/demo">demo</a></aside>', {
        folderManagerEnabled: true, pinGroupCollapsible: false, STORAGE_FOLDER_MANAGER: 'enabled',
        STORAGE_PIN_COLLAPSIBLE: 'pin', STORAGE_PIN_COLLAPSED: 'collapsed', STORAGE_FOLDER_DATA: 'data',
        GM_getValue: (key, fallback) => key === 'data' ? raw ?? fallback : fallback,
        GM_setValue: (key, value) => writes.push([key, JSON.parse(value)]),
        prompt: () => 'new', showToast: text => notices.push(text), console: { error() {} },
        setTimeout(cb) { flush = cb; return 1; },
    }, 'folder');
    const folder = features.folder;
    folder.init();
    flush();
    const create = () => document.querySelector('.dsNew').click();
    create();
    assert.equal(writes.pop()[1].folders[0].name, 'new');
    function sync(next) {
        raw = next;
        folder.onSettingsChange((...keys) => keys.includes('data'));
        flush();
    }
    for (const broken of ['{', '{"folders":[],"links":[]}', '{"folders":[null],"links":{}}']) {
        sync(broken);
        create();
        document.querySelector('.dsHeadTitle').click();
        assert.equal(writes.length, 0);
    }
    assert.ok(notices.some(s => s.includes('暂停保存')));
    sync(JSON.stringify({ folders: [{ id: 'old', name: 'old' }], links: {} }));
    create();
    assert.deepEqual(writes.pop()[1].folders.map(f => f.name), ['old', 'new']);
    // React 切换路由到下一次侧栏渲染之间，点击不能重复加载当前会话。
    sync(JSON.stringify({ folders: [{ id: 'old', name: 'old' }], links: { demo: 'old' } }));
    const native = document.querySelector('aside a');
    const row = document.querySelector('.dsConvRow');
    let count = 0;
    native.addEventListener('click', e => { e.preventDefault(); count++; });
    row.click();
    assert.equal(count, 0);
    document.defaultView.history.pushState(null, '', '/a/chat/s/other');
    native.setAttribute('href', '/a/chat/s/demo?source=sidebar');
    row.click();
    assert.equal(count, 1);
    document.defaultView.history.pushState(null, '', '/a/chat/s/demo');
    row.click();
    assert.equal(count, 1);
    folder.destroy();
});

test('streaming fold anchors a mounted toolbar without replaying scroll', t => {
    let frame;
    const { window, document, features } = fixture(t, '<div class=ds-virtual-list><pre>a</pre></div>',
        { foldThreshold: 2, codeExportEnabled: false, enablePreviewLines: false, requestAnimationFrame(fn) { frame = fn; return 1; } },
        'code-fold/icons', 'code-fold/index');
    const list = document.querySelector('div'), pre = document.querySelector('pre');
    Object.defineProperties(list, { clientHeight: { value: 400 }, scrollHeight: { value: 900 } });
    list.scrollTop = 100;
    window.processAllExistingCodeBlocks();
    document.querySelector('.ds-fold-btn').getBoundingClientRect = () => ({ top: pre.matches('.ds-fold-hidden') ? 15 : 45 });
    pre.textContent = 'a\nb\nc';
    features['code-fold'].onMutation({ added: [], records: [{ target: pre }] });
    frame();
    assert.equal(list.scrollTop, 70);
});

test('manual code folding anchors only the button, using the scrollable list or page', t => {
    const { window, document } = fixture(t, '<div class="ds-virtual-list"><pre style="line-height:20px">a\nb\nc</pre></div>',
        { foldThreshold: 2, previewLines: 1, enablePreviewLines: true, codeExportEnabled: false }, 'code-fold/icons', 'code-fold/index');
    const list = document.querySelector('div'), page = document.documentElement;
    Object.defineProperty(document, 'scrollingElement', { value: page });
    let height = 1000;
    Object.defineProperties(list, { clientHeight: { value: 500 }, scrollHeight: { get: () => height } });
    list.scrollTop = page.scrollTop = 100;
    window.processAllExistingCodeBlocks();
    const button = document.querySelector('.ds-fold-btn'), pre = document.querySelector('pre');
    const icon = () => button.querySelector('path').getAttribute('d');
    function expected(key) { return window[key].match(/ d="([^"]+)/)[1]; }
    assert.equal(icon(), expected('ICON_CHEVRON_DOWN'));
    assert.equal(list.scrollTop, 100);
    button.getBoundingClientRect = () => ({ top: pre.matches('.ds-fold-preview') ? 15 : 45 });
    button.click();
    assert.equal(icon(), expected('ICON_CHEVRON_UP'));
    assert.equal(list.scrollTop, 130);
    assert.equal(page.scrollTop, 100);
    height = 500;
    button.click();
    assert.equal(page.scrollTop, 70);
    assert.equal(list.scrollTop, 130);
    button.getBoundingClientRect = () => ({ top: 20 });
    button.click();
    assert.equal(page.scrollTop, 70);
});
