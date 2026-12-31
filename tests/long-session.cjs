// Run with jsdom on NODE_PATH. No browser profile, network or persistent storage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const { window } = new JSDOM('<html data-mode="light"><body></body></html>', { url: 'https://fixture.invalid/' });
const { document } = window;
const count = 300;
const folders = Array.from({ length: 20 }, (_, i) => ({ id: 'f' + i, name: 'folder' + i }));
const links = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [String(i), 'f' + (i % folders.length)]));
const context = vm.createContext({ window, document, location: window.location, Node: window.Node,
    getComputedStyle: window.getComputedStyle.bind(window), runtime: { register(f) { if (f.id === 'folder') context.feature = f; } }, console,
    STORAGE_FOLDER_DATA: 'folders', STORAGE_PIN_COLLAPSED: 'pin', folderManagerEnabled: true,
    GM_getValue: (k, fallback) => k === 'folders' ? JSON.stringify({ folders, links }) : fallback,
    GM_setValue: () => assert.fail('unexpected write') });
// Expose private functions only inside this isolated VM; execute the actual module bodies.
function load(name, marker, hooks) {
    const source = fs.readFileSync(path.join(__dirname, '../src/features', name + '.js'), 'utf8');
    assert.ok(source.includes(marker));
    vm.runInContext(source.replace(marker, hooks + '\n' + marker), context, { filename: name + '.js' });
}
Object.assign(context, { MutationObserver: window.MutationObserver, clearTimeout, setTimeout });
const chat = vm.runInContext(require('./markdown-source.cjs'), context);
load('folder', 'return { on, off, schedule,', 'globalThis.folder = { renderFolders, refreshTags, nativeLinks, needsRefresh, data, dirty: () => treeDirty, bindTitleTip };');
const { folder } = context;
const tokens = Array.from({ length: count }, (_, i) => `msg${String(i).padStart(4, '0')}`);
document.body.innerHTML = tokens.map((v,i) => `<div class="ds-message"><div class="${i%2 ? 'ds-markdown' : 'ds-collapsible-text'}">${v}</div></div>`).join('');
const query = document.querySelectorAll.bind(document);
let scans = 0;
document.querySelectorAll = selector => { if (selector === '.ds-message') scans++; return query(selector); };
console.time('sync');
assert.equal(chat.startSelection(), true);
console.timeEnd('sync');
console.log({ scans });
assert.equal(scans, 2); // 检查消息存在 + 同步勾选框
query('.ds-message input')[299].click();
assert.equal(query('input:checked').length, 1);
assert.equal(query('input:checked')[0].dataset.mdKey, 'ix:299');
const scansBeforeExport = scans;
const json = JSON.parse(chat.buildJson().text);
assert.deepEqual(json.messages.map(m => m.content), tokens);
const md = chat.buildMarkdown();
assert.deepEqual(md.md.match(/msg\d+/g), tokens);
assert.equal(scans - scansBeforeExport, 2); // Markdown 和 JSON 各遍历一次
chat.stopSelection();
assert.equal(query('.ds-message input').length, 0);
document.body.innerHTML = '<aside style="overflow-y:auto"><div id="dsFolderPanel"><div class="dsList"></div></div>' +
    Object.keys(links).map(id => `<a href="/a/chat/s/${id}"><div class="c08e6e93">chat${id}</div></a>`).join('') + '</aside>';
const items = folder.nativeLinks();
const descriptor = Object.getOwnPropertyDescriptor(window.Element.prototype, 'innerHTML');
let rowParses = 0;
Object.defineProperty(window.Element.prototype, 'innerHTML', { ...descriptor, set(value) {
    if (String(value).includes('dsConvBar')) rowParses++;
    descriptor.set.call(this, value);
} });
console.time('folder');
folder.renderFolders(items);
folder.refreshTags(items);
console.timeEnd('folder');
assert.equal(query('.dsConvRow').length, 1000);
assert.equal(query('.dsTag').length, 1000);
assert.equal(query('[data-ds-archived]').length, 1000);
assert.ok([...query('.dsCount')].every(node => node.textContent === '50'));
assert.equal(query('.dsCount').length, folders.length);
console.time('refresh');
folder.refreshTags(items);
console.timeEnd('refresh');
console.time('rerender');
folder.renderFolders(items);
console.timeEnd('rerender');
console.log({ rowParses });
assert.equal(rowParses, 0);
assert.equal(query('.dsConvTitle').length, 1000);
assert.equal(query('.dsConvTitle')[0].textContent, 'chat0');
folder.data.links['0'] = 'missing';
folder.renderFolders(items);
folder.refreshTags(items);
assert.notEqual(items[0].style.display, 'none');
assert.equal(items[0].querySelector('.dsTag'), null);
assert.equal(folder.data.links['0'], 'missing');
const title = document.querySelector('.dsConvTitle');
title.style.textOverflow = 'ellipsis';
title.dispatchEvent(new window.MouseEvent('mouseenter'));
assert.equal(document.querySelector('.dsFolderTip')?.style.display === 'block', false);
const menu = document.createElement('div');
menu.className = 'ds-dropdown-menu'; menu.setAttribute('role','menu');
vm.runInContext('folderUnit.schedule = () => {}', context);
context.feature.onMutation({records:[{target:menu}, {target: items[1].firstChild, type:'characterData'}]});
assert.equal(folder.dirty(), true);
window.close();
