const {JSDOM} = require('jsdom');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const dom = new JSDOM(`<div class="md-code-block">
    <div class="md-code-block-banner-wrap"><span>复制</span><span>Python</span></div>
    <pre class="ds-fold-hidden" style="display:none"><code><span class="token keyword" style="color:rgb(1,2,3)">demo</span></code></pre>
</div><table></table>`, {runScripts:'outside-only', pretendToBeVisual:true});
const w = dom.window, d = w.document;
const tasks = [];
const downloads = [], shots = [];
let rendering;
const original = d.querySelector('.md-code-block').outerHTML;
Object.assign(w, {codeExportEnabled:true,codeImagePrefs:null,showToast(){},
    exportScale: (_, requested) => requested,
    html2canvas(node, options) {
        shots.push({ node, options, css: node.ownerDocument.head.textContent });
        rendering.resolve();
        return w.startTask();
    },
    downloadBlob(_, name){ downloads.push(name); },canvasToBlob: async () => ({}),
    startTask: () => new Promise(resolve => tasks.push(resolve))});
const run = source => vm.runInContext(source,dom.getInternalVMContext());
const load = name => readFileSync(join(__dirname,'../src/features',name+'.js'),'utf8');
run(require('../src/modules.json').filter(name => name.startsWith('features/code-export/') && name.endsWith('.js'))
    .map(name => readFileSync(join(__dirname, '../src', name), 'utf8')).join('\n\n'));
const open = async () => {
    run("codeImageUnit.open(document.querySelector('pre'))");
    rendering = Promise.withResolvers();
    d.querySelector('.ds-ci-btn.primary').click();
    const timer = setTimeout(() => rendering.reject(Error('未开始渲染')), 3000);
    try { await rendering.promise; } finally { clearTimeout(timer); }
    return d.querySelector('.ds-ci-modal');
};
(async () => {
    const a = await open();
    const { node, options } = shots[0];
    assert.notEqual(node.ownerDocument, d);
    assert.equal(node.querySelector('pre').textContent, 'demo');
    assert.equal(node.querySelector('.ds-fold-hidden, .md-code-block-banner-wrap'), null);
    assert.equal(node.querySelector('pre').style.display, '');
    assert.match(node.ownerDocument.head.textContent, /rgb\(1, 2, 3\)/);
    assert.equal(options.scale, 2);
    a.querySelector('.ds-ci-close').click();
    const b = await open();
    assert.equal(tasks.length, 2);
    tasks[0](); await new Promise(setImmediate);
    assert.ok(b.isConnected);
    tasks[1](); await new Promise(setImmediate);
    assert.ok(!b.isConnected);
    assert.equal(d.querySelectorAll('iframe').length, 0);
    assert.equal(d.querySelector('.md-code-block').outerHTML, original);
    assert.equal(downloads.length, 2);
    assert.match(downloads[0], /^code-python-\d{8}-\d{6}\.png$/);
    const tableTasks = [];
    w.startTask = () => new Promise(resolve => tableTasks.push(resolve));
    run(load('table/export').replace('const srcW =', 'await startTask(); return; const srcW ='));
    const table = d.querySelector('table');
    const first = w.exportTableAsPNG(table);
    await w.exportTableAsPNG(table);
    assert.equal(tableTasks.length,1);
    tableTasks[0](); await first;
    const next = w.exportTableAsPNG(table);
    assert.equal(tableTasks.length,2);
    tableTasks[1](); await next;
    // 不支持剪贴板的环境中，渲染失败后只能重试下载。
    const errors = [];
    w.console.error = (...args) => errors.push(args.join(' '));
    const failure = Promise.withResolvers();
    w.startTask = () => failure.promise;
    const failed = await open();
    failure.reject(new Error('render failed'));
    await new Promise(setImmediate);
    assert.match(errors[0], /render failed/);
    assert.ok(failed.isConnected);
    assert.equal(failed.querySelector('.primary').disabled, false);
    assert.equal(failed.querySelector('.ds-ci-btn:not(.primary)').disabled, true);
    assert.equal(d.querySelectorAll('iframe').length, 0);
    failed.querySelector('.ds-ci-close').click();
    // 切换代码底色后，预览和输出使用相同色板，复制路径不触发下载。
    const copied = [];
    w.ClipboardItem = class { constructor(values) { this.values = values; } };
    Object.defineProperty(w.navigator, 'clipboard', { value: { write: items => copied.push(...items) } });
    w.STORAGE_CODE_IMAGE_PREFS = 'prefs';
    const saved = Promise.withResolvers();
    w.saveSetting = (_, value) => { w.codeImagePrefs = value; saved.resolve(); };
    w.startTask = () => Promise.resolve({});
    run("codeImageUnit.open(document.querySelector('pre'))");
    const dialog = d.querySelector('.ds-ci-modal');
    [...dialog.querySelectorAll('.ds-ci-seg-btn')].find(btn => btn.textContent === '深色底').click();
    const timeout = setTimeout(() => saved.reject(Error('预览未保存')), 3000);
    try { await saved.promise; } finally { clearTimeout(timeout); }
    assert.equal(JSON.parse(w.codeImagePrefs).theme, 'dark');
    const shadow = dialog.querySelector('.ds-ci-preview-wrap').shadowRoot;
    const css = shadow.querySelector('style').textContent;
    assert.doesNotMatch(css, /rgb\(1, 2, 3\)/);
    const complete = Promise.withResolvers();
    w.showToast = message => complete.resolve(message);
    dialog.querySelector('.ds-ci-btn:not(.primary)').click();
    const copyTimeout = setTimeout(() => complete.reject(Error('复制未完成')), 3000);
    try { assert.equal(await complete.promise, '图片已复制到剪贴板'); }
    finally { clearTimeout(copyTimeout); }
    await new Promise(setImmediate);
    assert.equal(shots.at(-1).css, css);
    assert.ok(copied[0].values['image/png']);
    assert.equal(downloads.length, 2);
    assert.equal(shadow.childElementCount, 0);
    assert.equal(d.querySelectorAll('iframe').length, 0);
    console.log('export tasks OK');
})().catch(e => {console.error(e); process.exitCode=1;}).finally(()=>w.close());
