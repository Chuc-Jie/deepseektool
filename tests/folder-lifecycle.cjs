const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');

const { window: w } = new JSDOM(`<html data-mode="light"><body>
    <aside style="overflow-y:auto">
        <section><div id="pin" style="position:sticky">置顶</div>
            <div id="pinned"><a href="/a/chat/s/a">A</a></div></section>
        <a id="history" href="/a/chat/s/a"><div class="c08e6e93">A</div><button class="ds-button">...</button></a>
    </aside>
    <div class="ds-dropdown-menu" role="menu">重命名 删除</div>
</body></html>`, { url: 'https://chat.deepseek.com/a/chat/s/a', runScripts: 'outside-only' });
const $ = selector => w.document.querySelector(selector);
Object.defineProperties($('#pin'), { clientHeight: { value: 30 }, innerText: { value: '置顶' } });
const values = new Map();
const pending = new Set();
const warnings = [];
let feature;
Object.assign(w, {
    folderManagerEnabled: true, pinGroupCollapsible: true,
    STORAGE_FOLDER_MANAGER: 'enabled', STORAGE_FOLDER_DATA: 'data',
    STORAGE_PIN_COLLAPSIBLE: 'canPin', STORAGE_PIN_COLLAPSED: 'pin',
    runtime: { register(f) { feature = f; } },
    GM_getValue: (key, fallback) => values.get(key) ?? fallback,
    GM_setValue: (key, value) => values.set(key, value),
    prompt: () => ' Project ', confirm: () => true, showToast: msg => warnings.push(msg),
    setTimeout(fn) { pending.add(fn); return fn; }, clearTimeout(fn) { pending.delete(fn); },
});
function flush() {
    for (const fn of [...pending]) { pending.delete(fn); fn(); }
}
const update = key => feature.onSettingsChange((...keys) => keys.includes(key));
const data = () => JSON.parse(values.get('data'));
const errors = [];
w.addEventListener('error', event => errors.push(event.message));
try {
    w.eval(require('./folder-source.cjs'));
    feature.init();
    flush();
    assert.equal($('section').nextElementSibling.id, 'dsFolderPanel');
    $('.dsNew').click();
    const id = data().folders[0].id;
    assert.equal(data().folders[0].name, 'Project');
    $('#history button').click();
    $('[data-ds-move]').click();
    $('.dsmpItem').click();
    assert.equal(data().links.a, id);
    assert.equal($('#history').style.display, 'none');
    assert.equal($('#pinned a').style.display, '');
    $('.dsCaret').click();
    assert.equal(data().expanded[id], false);
    $('#pin').click();
    assert.equal(values.get('pin'), true);
    assert.equal($('#pinned').style.display, 'none');
    w.folderManagerEnabled = false;
    update('enabled');
    assert.equal($('#pinned').style.display, '');
    assert.equal($('#history').style.display, '');
    assert.equal($('#dsFolderPanel, .dsTag, [data-ds-move], #ds-folder-css'), null);
    assert.equal(pending.size, 0);
    w.folderManagerEnabled = true;
    update('enabled');
    flush();
    assert.equal($('#pinned').style.display, 'none');
    assert.equal($('.dsConvRow'), null);
    $('.dsCaret').click();
    assert.equal($('.dsConvTitle').textContent, 'A');
    w.prompt = () => 'Renamed';
    $('[data-act=rename]').click();
    assert.equal($('#history .dsTag').textContent, 'Renamed');
    $('.dsOut').click();
    assert.deepEqual(data().links, {});
    assert.equal($('#history').style.display, '');
    $('[data-act=del]').click();
    assert.deepEqual(data().folders, []);
    assert.deepEqual(data().expanded, {});

    const valid = values.get('data');
    values.set('data', '{broken');
    const reports = [];
    w.console.error = message => reports.push(message);
    update('data');
    flush();
    $('.dsNew').click();
    assert.equal(values.get('data'), '{broken');
    assert.equal(reports.length, 1);
    assert.equal(warnings.length, 1);
    values.set('data', valid);
    update('data');
    flush();
    $('.dsNew').click();
    assert.equal(data().folders.length, 1);
    assert.deepEqual(errors, []);
    feature.destroy();
    console.log('文件夹：移动、置顶豁免、折叠、启停、损坏保护和跨页恢复通过');
} finally { w.close(); }
