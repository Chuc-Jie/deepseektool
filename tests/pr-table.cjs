const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

function fixture(t, html) {
    const dom = new JSDOM(`<div class=ds-markdown><table id=source>${html}</table></div>`, {
        runScripts: 'outside-only', pretendToBeVisual: true,
    });
    const w = dom.window, d = w.document;
    const alerts = [], messages = [], errors = [];
    Object.assign(w, {
        Blob, tableKeepCitations: true, tableButtonsEnabled: true, tableButtonsAlways: false,
        tableThemeMode: 'auto', tableHeadAlign: 'auto', applyTableStyles() {}, setTableScrollHost() {},
        alert: m => alerts.push(m), showToast: m => messages.push(m),
    });
    w.console.error = (...args) => errors.push(args);
    const run = code => vm.runInContext(code, dom.getInternalVMContext());
    const names = ['controls', 'follow', 'clone', 'export', 'theme', 'visibility', 'zoom', 'buttons', 'scheduler'];
    for (const name of ['core/lifecycle', ...names.map(n => 'features/table/' + n)]) {
        run(fs.readFileSync(path.join(__dirname, '../src', name + '.js'), 'utf8'));
    }
    run('runtime.start()');
    t.after(() => { run('runtime.stop()'); w.close(); });
    return { w, d, run, alerts, messages, errors, table: d.querySelector('#source') };
}

test('表格导出不混入折叠按钮文字、不误删正文连接符', async t => {
    const { w, table } = fixture(t, '<tr><td>A<span>—</span>B</td><td><button class=ds-fold-btn>展开</button><pre class=ds-fold-hidden>demo</pre></td></tr>');
    const clone = w.getCleanTableClone(table);
    w.cleanTableDecorations(clone, false);
    assert.equal(clone.textContent, 'A—Bdemo');
    assert.equal(clone.querySelector('.ds-fold-hidden'), null);
});

test('引用开关只影响角标，普通链接不丢地址，PNG 不留图标或角标', async t => {
    const { w, table } = fixture(t,
        '<tr><th>来源</th><th>原文</th></tr><tr><td><strong>A<a href="/cite">– 12</a><span>-</span></strong></td>' +
        '<td><a href="/a">站点</a><span>—</span><br><a href="/b">/b</a><em>x|y</em></td></tr>');
    const before = table.outerHTML;
    let md, csv;
    w.navigator.clipboard = { writeText(text) { md = text; } };
    w.downloadBlob = b => { csv = b; };
    for (const keep of [true, false]) {
        w.tableKeepCitations = keep;
        await w.exportTableAsMD(table);
        w.exportTableAsCSV(table);
        assert.equal(md, `| 来源 | 原文 |\n| --- | --- |\n| **A${keep ? '[12](/cite)' : ''}** | [站点](/a) /b*x\\|y* |`);
        assert.equal(await csv.text(), `来源,原文\nA${keep ? '12 (/cite)' : ''},"站点 (/a)\n/bx|y"`);
        const png = w.getCleanTableClone(table, { keepColGroup: true });
        w.cleanTableDecorations(png, true);
        assert.equal(png.textContent, '来源原文A站点/bx|y');
        assert.equal(png.querySelectorAll('a').length, 2);
    }
    assert.equal(table.outerHTML, before);
});

test('剪贴板缺失、同步异常和异步拒绝均兜底；失败后清理临时节点', async t => {
    const { w, d, table, alerts, messages } = fixture(t, '<tr><td>text</td></tr>');
    const copies = [];
    d.execCommand = cmd => { copies.push([cmd, d.activeElement.value]); return true; };
    const denied = () => { throw new Error('denied'); };
    for (const writeText of [undefined, denied, async () => denied()]) {
        w.navigator.clipboard = writeText && { writeText };
        await w.exportTableAsMD(table);
    }
    assert.deepEqual(copies, Array(3).fill(['copy', '| text |\n| --- |']));
    assert.equal(messages.length, 3);
    d.execCommand = denied;
    await w.exportTableAsMD(table);
    assert.deepEqual(alerts, ['复制失败，请手动复制']);
    assert.equal(d.querySelector('textarea'), null);
});

test('导出按钮同时兜住同步异常和 Promise 拒绝', async t => {
    const { w, d, alerts, errors } = fixture(t, '<tr><td>text</td></tr>');
    w.exportTableAsPNG = async () => { throw new Error('image'); };
    w.exportTableAsCSV = () => { throw new Error('file'); };
    const [png, csv] = d.querySelectorAll('.internal-export-btn');
    csv.click(); png.click();
    await new Promise(setImmediate);
    assert.deepEqual(alerts, ['CSV导出失败：file', 'PNG导出失败：image']);
    assert.equal(errors.length, 2);
});

test('放大单实例不参与排版与跟随；Esc、遮罩、关闭按钮和生命周期清理', t => {
    const { w, d, run, table } = fixture(t,
        '<thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>A<br>B</td>' +
        '<td><pre class=ds-fold-hidden>code</pre><button class=ds-fold-btn></button></td></tr></tbody>');
    const before = table.outerHTML;
    const overlay = () => d.querySelector('#ds-table-zoom-overlay');
    const open = () => d.querySelector('.internal-export-btn:last-child').click();
    const observer = new w.MutationObserver(() => {});
    observer.observe(d.body, { childList: true, subtree: true });
    open(); open();
    assert.equal(d.querySelectorAll('#ds-table-zoom-overlay').length, 1);
    w.records = observer.takeRecords();
    run("runtime.dispatch('onMutation', {records}); processAllTables(); toggleTableButtons(true);");
    observer.disconnect();
    assert.equal(run('trackedTables.size'), 1);
    assert.equal(overlay().querySelector('.table-internal-buttons, .ds-fold-hidden, .ds-fold-btn, #source'), null);
    assert.ok(overlay().querySelector('br'));
    overlay().querySelector('td').click();
    assert.ok(overlay());
    const esc = () => d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    assert.equal(esc(), false); assert.equal(overlay(), null);
    open(); overlay().click(); assert.equal(overlay(), null);
    open(); d.querySelector('#ds-table-zoom-close').click(); assert.equal(overlay(), null);
    assert.equal(table.outerHTML, before);
    open(); w.dispatchEvent(new w.Event('resize')); run('runtime.stop()');
    assert.equal(overlay(), null); assert.equal(esc(), true);
});

test('单张表格布局失败不阻断同批后续表格', t => {
    const { w, d, table, errors } = fixture(t, '<tr><td>first</td></tr>');
    const second = d.createElement('table');
    second.innerHTML = '<tr><td>second</td></tr>';
    table.after(second);
    w.applyTableStyles = el => { if (el === table) throw Error('fixture'); };
    w.queueTable(table); w.queueTable(second); w.layoutDirtyTables();
    assert.equal(errors.length, 1);
    assert.equal(second.dataset.internalButtonsAdded, 'true');
});

test('自然宽度、保留短列和最小宽度保护', t => {
    const { w } = fixture(t, '<tr><td>x</td></tr>');
    assert.deepEqual(w.distributeCols([20, 40], 300), [20, 40]);
    assert.deepEqual(w.distributeCols([20, 200, 300], 180), [20, 80, 80]);
    assert.equal(w.distributeCols([20, 200, 300], 179), null);
    assert.equal(w.distributeCols([], 1), null);
});
