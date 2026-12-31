const {JSDOM} = require('jsdom');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const dom = new JSDOM('<div class=md-code-block><pre>demo</pre></div><table></table>', {runScripts:'outside-only'});
const w = dom.window, d = w.document;
const tasks = [];
Object.assign(w, {codeExportEnabled:true,codeImagePrefs:null,html2canvas(){},showToast(){},
    downloadBlob(){},canvasToBlob: async () => ({}), startTask: () => new Promise(resolve => tasks.push(resolve))});
const run = source => vm.runInContext(source,dom.getInternalVMContext());
const load = name => readFileSync(join(__dirname,'../src/features',name+'.js'),'utf8');
run(load('code-export').replace('await renderToCanvas(preEl, opts)', 'await startTask()'));
const open = () => {
    run("codeImageUnit.open(document.querySelector('pre'))");
    d.querySelector('.ds-ci-btn.primary').click();
    return d.querySelector('.ds-ci-modal');
};
(async () => {
    const a = open();
    a.querySelector('.ds-ci-close').click();
    const b = open();
    assert.equal(tasks.length, 2);
    tasks[0](); await new Promise(setImmediate);
    assert.ok(b.isConnected);
    tasks[1](); await new Promise(setImmediate);
    assert.ok(!b.isConnected);
    run(load('table/export').replace('const srcW =', 'await startTask(); return; const srcW ='));
    const table = d.querySelector('table');
    const first = w.exportTableAsPNG(table);
    await w.exportTableAsPNG(table);
    assert.equal(tasks.length,3);
    tasks[2](); await first;
    const next = w.exportTableAsPNG(table);
    assert.equal(tasks.length,4);
    tasks[3](); await next;
    console.log('export tasks OK');
})().catch(e => {console.error(e); process.exitCode=1;}).finally(()=>w.close());
