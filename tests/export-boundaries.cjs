// NODE_PATH 指向 jsdom 所在 node_modules，运行 node tests/export-boundaries.cjs。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { window } = new JSDOM('<table><tbody><tr><th>A</th><th>B</th></tr><tr><td>a</td><td>b</td></tr></tbody><tbody><tr><td>c</td><td>d</td></tr></tbody></table>');
let markdown, csv;
const context = vm.createContext({ document: window.document, Node: window.Node, Blob, showToast() {},
    navigator: { clipboard: { async writeText(text) { markdown = text; } } },
});
for (const file of ['features/table/follow', 'features/table/clone', 'features/table/export', 'utils/canvas']) {
    const source = fs.readFileSync(path.join(__dirname, '../src', file + '.js'), 'utf8');
    vm.runInContext(source, context, { filename: file });
}
context.downloadBlob = blob => { csv = blob; };
const table = window.document.querySelector('table');
const pinned = window.document.createElement('table');
pinned.innerHTML = '<thead class="ds-follow-head" style="--ds-head-y:400px"><tr><th>Title</th></tr></thead>';
const exported = context.getCleanTableClone(pinned, { keepColGroup: true });
assert.equal(exported.tHead.classList.contains('ds-follow-head'), false);
assert.equal(exported.tHead.style.getPropertyValue('--ds-head-y'), '');
assert.equal(pinned.tHead.style.getPropertyValue('--ds-head-y'), '400px');
context.exportTableAsMD(table);
context.exportTableAsCSV(table);
assert.equal(markdown, '| A | B |\n| --- | --- |\n| a | b |\n| c | d |');
const scale = height => context.exportScale({ getBoundingClientRect: () => ({ width: 800, height }) }, 3);
assert.equal(scale(300), 3);
assert.equal(scale(32768), 0.5);
assert.throws(() => scale(32769), /分段/);
(async () => {
    assert.equal(await csv.text(), 'A,B\na,b\nc,d');
    const canvas = { width: 1024, height: 512, toBlob(cb) { cb(new Blob(['sample'])); } };
    assert.equal(await (await context.canvasToBlob(canvas)).text(), 'sample');
    assert.deepEqual([canvas.width, canvas.height], [0, 0]);
    canvas.width = canvas.height = 100;
    canvas.toBlob = () => { throw new Error('fixture'); };
    await assert.rejects(context.canvasToBlob(canvas), /fixture/);
    assert.deepEqual([canvas.width, canvas.height], [0, 0]);
    console.log('table export and canvas boundaries OK');
})().finally(() => window.close()).catch(error => { console.error(error); process.exitCode = 1; });
