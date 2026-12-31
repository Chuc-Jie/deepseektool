// Exercise the source modules, not the generated distribution.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

function fixture(t) {
    const html = '<section class=ds-virtual-list-visible-items><div class=ds-markdown style="position:static">' +
        '<table data-internal-buttons-added=true><tbody><tr><td>A</td></tr></tbody></table>'.repeat(2) +
        '<div class=table-internal-buttons></div>'.repeat(2) + '</div></section>';
    const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true });
    const { window } = dom;
    const { document } = window;
    const context = dom.getInternalVMContext();
    const controller = new window.AbortController();
    let feature, observed, notified;
    const noop = () => {};
    Object.assign(window, {
        runtime: { register(f) { feature = f; } },
        ResizeObserver: class {
            constructor(callback) { notified = callback; }
            observe(el) { observed = el; }
            disconnect() { observed = null; }
        },
        tableButtonsEnabled: true, tableButtonsAlways: false, tableThemeMode: 'auto', tableHeadAlign: 'auto',
        applyTableThemeClass: noop, applyTableHeadAlign: noop, applyTableStyles: noop,
        setTableButtonsAlways: noop, setTableScrollHost: noop,
    });
    for (const name of ['controls', 'follow', 'buttons', 'scheduler']) {
        const file = path.resolve(__dirname, '../src/features/table', name + '.js');
        vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
    }
    t.after(() => { controller.abort(); window.close(); });
    return { window, document, feature, init: () => feature.init(controller.signal),
        read: expression => vm.runInContext(expression, context), observed: () => observed,
        resize: el => notified([{ target: el, borderBoxSize: [{ inlineSize: 720 }] }]) };
}

test('text append, equal-length edit and removal dirty only their owner', t => {
    const {document,window,feature,init,read} = fixture(t);
    init();
    const cell = document.querySelector('td');
    const observer = new window.MutationObserver(() => {});
    observer.observe(cell, {characterData:true, childList:true, subtree:true});
    const text = document.createTextNode('a');
    for (const change of [() => cell.append(text), () => text.data = 'b', () => text.remove()]) {
        change();
        feature.onMutation({records:observer.takeRecords()});
        assert.deepEqual([...read('dirtyTables')], [cell.closest('table')]);
        read('layoutDirtyTables()');
    }
    observer.disconnect();
    feature.destroy();
});

test('multiple tables: stale groups are disposed and rebuilt once', t => {
    const { document, window, init, feature, read } = fixture(t);
    const groups = () => [...document.querySelectorAll('.table-internal-buttons')];
    const tables = [...document.querySelectorAll('table')];
    let disposed = 0;
    for (const group of groups()) group.disposeHover = () => disposed++;
    init();
    assert.equal(disposed, 2);
    assert.equal(read('trackedTables.size'), 2);
    const [original] = groups();
    let exports = 0;
    window.exportTableAsCSV = () => exports++;
    original.children[1].click();
    window.toggleTableButtons(false);
    original.children[1].click();
    assert.equal(exports, 1);
    assert.equal(groups().length, 0);
    assert.equal(read('trackedTables.size'), 0);
    window.toggleTableButtons(true);
    window.toggleTableButtons(true);
    assert.equal(groups().length, 2);
    const [first, second] = groups();
    tables[0].dispatchEvent(new window.Event('mouseenter'));
    assert.ok(first.classList.contains('is-visible'));
    assert.ok(!second.classList.contains('is-visible'));
    assert.ok(!original.classList.contains('is-visible'));
    feature.destroy();
    assert.equal(groups().length, 0);
    assert.equal(document.querySelector('.ds-markdown').style.position, 'static');
    tables[1].dispatchEvent(new window.Event('mouseenter'));
    assert.ok(!second.classList.contains('is-visible'));
    init();
    assert.equal(groups().length, 2);
    const host = tables[0].parentElement;
    const survivor = groups()[1];
    tables[0].remove();
    feature.onMutation({ records: [{ type: 'childList', target: host, removedNodes: [tables[0]], addedNodes: [] }] });
    assert.deepEqual(groups(), [survivor]);
    assert.equal(read('trackedTables.size'), 1);
    assert.equal(host.style.position, 'relative');
    feature.destroy();
    assert.equal(host.style.position, 'static');
});

test('SPA removal detaches width probe even with no replacement, then rebinds', t => {
    const { document, feature, init, read, observed, resize } = fixture(t);
    init();
    const old = document.querySelector('section');
    assert.equal(observed(), old);
    resize(old);
    old.remove();
    const change = (removedNodes, addedNodes) => feature.onMutation({ records: [
        { type: 'childList', target: document.body, removedNodes, addedNodes },
    ] });
    change([old], []);
    assert.equal(observed(), null);
    assert.equal(read('_tableWidthProbe'), null);
    resize(old);
    assert.equal(read('_tableWidthTimer'), null);
    const next = old.cloneNode(true);
    document.body.append(next);
    change([], [next]);
    read('layoutDirtyTables()');
    assert.equal(observed(), next);
    feature.destroy();
    assert.equal(observed(), null);
});
