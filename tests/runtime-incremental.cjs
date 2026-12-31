// 先 npm run build；使用本机 playwright-core，通过 CHROME_PATH 指定支持扩展的 Chromium。
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');
const ext = path.resolve(__dirname, '../dist');
async function dragWidth(page) {
    await page.setViewportSize({ width: 1500, height: 800 });
    await page.evaluate(() => {
        document.body.replaceChildren(document.querySelector("#ds-settings-fab"));
        document.body.insertAdjacentHTML("beforeend", `<div class="ds-virtual-list" style="height:650px;overflow:auto;margin-left:100px">
            <div class="ds-virtual-list-items"><div class="ds-virtual-list-visible-items" style="max-width:calc(var(--message-list-max-width,840px) - 88px);margin:auto">
            <div class="ds-message" style="height:64px">普通聊天消息</div></div></div></div>`);
    });
    const grips = page.locator(".ds-width-grip");
    const width = () => page.locator(".ds-virtual-list-visible-items").evaluate(el => el.clientWidth + 88);
    const drag = async (i, dx, cancel = false) => {
        await grips.nth(i).waitFor();
        await page.waitForFunction(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))));
        const r = await grips.nth(i).boundingBox();
        const x = i ? r.x + 1 : r.x + r.width - 1;
        assert.ok(r.height >= 640);
        const y = i ? r.y + 12 : r.y + r.height - 12;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + dx, y, { steps: 6 });
        await page.waitForSelector(".ds-width-grip span:not(:empty)");
        if (cancel) await page.keyboard.press("Escape");
        await page.mouse.up();
        await page.waitForTimeout(120);
    };
    await grips.first().waitFor();
    const opacity = value => page.waitForFunction(expected => {
        const grip = document.querySelector(".ds-width-grip");
        return getComputedStyle(grip).opacity === expected;
    }, value);
    await page.mouse.move(10, 10);
    await opacity("0");
    await grips.first().hover();
    await opacity("1");
    await page.mouse.move(10, 10);
    await opacity("0");
    assert.equal(await width(), 840);
    assert.equal(await page.locator("table, .ds-markdown, .table-internal-buttons").count(), 0);
    await drag(1, 80);
    assert.equal(await width(), 1000);
    await drag(0, 80);
    assert.equal(await width(), 840);
    const hit = await page.evaluate(() => {
        const content = document.querySelector(".ds-virtual-list-visible-items");
        content.style.transform = "translateY(0)";
        const scroller = document.createElement("div");
        scroller.style.cssText = "position:absolute;top:0;left:-100px;width:calc(100% + 200px);height:600px;z-index:0";
        content.append(scroller);
        const buttons = document.createElement("div");
        buttons.className = "table-internal-buttons is-visible";
        buttons.style.cssText = "left:100%;top:270px;width:44px;height:112px";
        content.append(buttons);
        const r = buttons.getBoundingClientRect();
        window.dispatchEvent(new PointerEvent("pointermove", { clientX: r.left + 16, clientY: r.top + 55 }));
        const target = document.elementFromPoint(r.left + 16, r.top + 55).className;
        buttons.remove();
        return target;
    });
    assert.match(hit, /table-internal-buttons/);
    await drag(1, 80);
    assert.equal(await width(), 1000);
    await drag(0, -60, true);
    assert.equal(await width(), 1000);
    await drag(0, -60);
    assert.equal(await width(), 1120);
    await page.locator("#ds-settings-fab").click();
    const slider = page.locator("[aria-label=宽屏宽度]");
    assert.equal(await slider.inputValue(), "1120");
    await page.keyboard.press("Escape");
    await drag(1, 120);
    assert.equal(await width(), 1320);
    await grips.last().dblclick();
    assert.equal(await page.locator("html.ds-wide-screen").count(), 0);
    assert.equal(await width(), 840);
    await drag(0, -60);
    await drag(1, -90);
    assert.equal(await width(), 840);
    assert.equal(await page.locator("html.ds-wide-screen").count(), 1);
    await page.locator("#ds-settings-fab").click();
    const toggle = page.locator('[data-page="wide"] input[type="checkbox"]');
    assert.equal(await toggle.isChecked(), true);
    assert.equal(await slider.inputValue(), "840");
    await slider.evaluate(el => { el.value = 1000; el.dispatchEvent(new Event("change")); });
    await slider.evaluate(el => { el.value = 840; for (const type of ["input", "change"]) el.dispatchEvent(new Event(type)); });
    assert.equal(await toggle.isChecked(), true);
    assert.equal(await slider.isEnabled(), true);
    assert.equal(await width(), 840);
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 800, height: 800 });
    await grips.first().waitFor({state: "hidden"});
    await page.setViewportSize({ width: 1500, height: 800 });
    console.log("width handles: both sides, Escape, panel sync, double click, minimum stays enabled OK");
}

async function follow(page) {
    await page.evaluate(() => {
        const table = count => '<table style="border-spacing:0;overflow:hidden"><thead><tr><th>title</th></tr></thead><tbody>' + '<tr><td>demo</td></tr>'.repeat(count) + '</tbody></table>';
        const fab = document.querySelector('#ds-settings-fab');
        document.body.replaceChildren(fab);
        document.body.insertAdjacentHTML('beforeend', `<div class=ds-virtual-list style="height:600px;overflow:auto;width:min(720px,95vw)">
            <div class=ds-markdown><div class=markdown-table-wrapper style="width:70%;overflow:auto">${table(60)}</div>${table(5)}${table(5)}</div>
            <div style="height:480px"></div></div>
            <div id=composer style="position:fixed;top:510px;left:0;width:600px;height:130px"><textarea></textarea><button>send</button></div>`);
    });
    await page.waitForFunction(() => document.querySelectorAll('.table-internal-buttons').length === 3);
    const scroll = async offset => {
        await page.evaluate(y => { document.querySelector('.ds-virtual-list').scrollTop = y; }, offset);
        await page.waitForTimeout(150);
        return page.evaluate(() => [...document.querySelectorAll('table')].map((t, i) => {
            const r = t.getBoundingClientRect(), b = document.querySelectorAll('.table-internal-buttons')[i].getBoundingClientRect();
            return { top: b.top, bottom: b.bottom, end: r.bottom, right: r.right, left: b.left };
        }));
    };
    const [start] = await scroll(0);
    const header = async () => page.evaluate(() => {
        const list = document.querySelector('.ds-virtual-list'), t = list.querySelector('table');
        const h = t.tHead.getBoundingClientRect();
        return { top: h.top - list.getBoundingClientRect().top, bottom: h.bottom - t.getBoundingClientRect().bottom,
            active: list.querySelectorAll('.ds-follow-head').length,
            alignment: h.left - t.rows[1].cells[0].getBoundingClientRect().left };
    });
    assert.equal((await header()).active, 0);
    assert.ok(start.bottom <= 510 && start.bottom >= 485, JSON.stringify(start));
    const buttons = page.locator('.table-internal-buttons').first();
    await page.mouse.move(110, 300);
    await buttons.waitFor({state:'visible'});
    await page.mouse.move(2, 2);
    await buttons.waitFor({state:'hidden'});
    await page.evaluate(() => document.documentElement.classList.add('ds-export-always'));
    await buttons.waitFor({state:'visible'});
    const [middle] = await scroll(750);
    assert.equal((await header()).active, 1);
    assert.ok(Math.abs((await header()).top) < 1);
    await page.evaluate(() => {
        const wrapper = document.querySelector('.markdown-table-wrapper');
        wrapper.scrollLeft = 100; document.body.classList.add('dark');
    });
    await page.waitForFunction(() => document.querySelector(".markdown-table-wrapper").scrollLeft > 0);
    assert.ok(Math.abs((await header()).alignment) < 1);
    assert.equal(await page.locator('thead').first().evaluate(h => getComputedStyle(h).backgroundColor), 'rgb(33, 33, 33)');
    await page.evaluate(() => document.body.classList.remove('dark'));
    assert.ok(Math.abs(middle.bottom - start.bottom) <= 1);
    assert.ok(Math.abs(middle.left - middle.right) <= 1);
    await page.evaluate(() => { const e = document.querySelector('#composer'); e.style.top = '430px'; e.style.height = '210px'; });
    const [raised] = await scroll(750);
    assert.ok(raised.bottom <= 430 && raised.bottom >= 405);
    const end = await scroll(start.end - 180);
    for (const b of end) assert.ok(Math.abs(b.end - b.bottom) <= 1, JSON.stringify(b));
    assert.ok(end[1].top >= end[0].bottom && end[2].top >= end[1].bottom);
    await scroll(start.end - 10);
    assert.ok(Math.abs((await header()).bottom) < 1);
    await scroll(start.end + 20);
    assert.equal((await header()).active, 0);
    await scroll(0);
    assert.equal((await header()).active, 0);
    const size = page.viewportSize();
    await page.setViewportSize({width: 390, height: 740});
    const [narrow] = await scroll(300);
    assert.ok(narrow.left + 44 <= 391, JSON.stringify(narrow));
    await page.setViewportSize(size);
    console.log('long table follow, visibility, narrow viewport, composer resize, return and short tables OK');
}
async function measure(page, userscript) {
    await page.goto(userscript ? 'https://fixture.invalid/' : 'https://chat.deepseek.com/');
    if (userscript) {
        await page.evaluate(() => Object.assign(window, {
            GM_getValue: (_, fallback) => fallback, GM_setValue() {}, GM_registerMenuCommand() {},
            GM_addStyle(css) { document.head.appendChild(document.createElement('style')).textContent = css; },
        }));
        await page.addScriptTag({ path: path.resolve(__dirname, '../deepseektool.user.js') });
    }
    await page.waitForSelector('#ds-settings-fab');
    await page.evaluate(() => {
        const fixture = document.createElement('section');
        fixture.id = 'stream'; fixture.style.padding = '0 18px';
        fixture.innerHTML = '<div class=ds-markdown><table><tr><td>test</td></tr></table></div>'.repeat(12) + '<pre>begin</pre>';
        document.body.append(fixture);
        window.rebuilds = 0;
        new MutationObserver(records => {
            for (const m of records) if (m.target.tagName === 'COLGROUP') rebuilds += m.removedNodes.length;
        }).observe(fixture, { childList: true, subtree: true });
    });
    await page.waitForSelector('#stream .ds-fold-btn');
    const grow = n => page.evaluate(n => {
        document.querySelector('#stream pre').firstChild.data = 'code\n'.repeat(n);
    }, n);
    await grow(20);
    await page.waitForTimeout(450);
    const visible = () => page.locator('#stream pre').isVisible();
    assert.ok(await visible());
    await grow(21);
    await page.waitForTimeout(450);
    const result = [await page.evaluate(() => rebuilds), await visible()];
    assert.deepEqual(result, [0, false]);
    await page.locator('#stream .ds-fold-btn').click();
    await grow(28);
    await page.waitForTimeout(150);
    assert.ok(await visible(), '用户展开后流式更新不再收起');
    console.log('initial rebuilds 0, streaming fold and manual override OK');
    await page.locator('#stream').evaluate(e => e.remove());
    await page.evaluate(() => {
        const block = document.createElement('div');
        block.className = 'md-code-block';
        block.id = 'threshold-case';
        block.innerHTML = '<div><button class=ds-text-button>copy</button></div><pre style="line-height:22px;margin:0"></pre>';
        block.querySelector('pre').textContent = Array(22).fill('sample').join('\n');
        document.body.prepend(block);
    });
    const code = page.locator('#threshold-case pre');
    const fold = page.locator('#threshold-case .ds-fold-btn');
    await fold.waitFor();
    const setFold = async (threshold, preview) => {
        await page.locator('#ds-settings-fab').click();
        await page.locator('.ds-p-nav[data-target=fold]').click();
        const fields = page.locator('[data-page=fold] input[type=number]');
        for (const [i, value] of [threshold, preview].entries()) {
            await fields.nth(i).fill(String(value));
            await fields.nth(i).press('Tab');
        }
        await page.keyboard.press('Escape');
    };
    const height = () => code.evaluate(p => p.clientHeight);
    await setFold(20, 5);
    assert.equal(await height(), 110);
    await setFold(12, 5);
    await fold.click();
    assert.equal(await height(), 484);
    await fold.click();
    assert.equal(await height(), 110);
    await setFold(22, 5);
    assert.equal(await height(), 484);
    await setFold(20, 0);
    assert.equal(await height(), 0);
    await fold.click();
    assert.equal(await height(), 484);
    await page.locator('#threshold-case').evaluate(e => e.remove());
    console.log('threshold changes: 22 lines, preview, manual toggle, full hide OK');
    await page.evaluate(() => {
        document.body.insertAdjacentHTML('beforeend', '<div class=ds-markdown><table><tbody><tr><td>iii</td><td>测试</td></tr></tbody></table></div>'.repeat(40));
    });
    await page.waitForFunction(() => document.querySelectorAll('table colgroup').length === 40);
    await page.waitForTimeout(500);
    await page.evaluate(() => {
        window.refs = [...document.querySelectorAll('table')].map(t => t.querySelector('col'));
        document.querySelector('td').firstChild.data = '宽宽宽';
        const pre = document.createElement('pre'); pre.textContent = 'example'; document.body.append(pre);
    });
    await page.waitForFunction(() => !refs[0].isConnected && document.querySelector('.ds-fold-btn'));
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => refs.filter(c => !c.isConnected).length), 1);
    await page.evaluate(() => {
        window.current = document.querySelector('col');
        document.dispatchEvent(new CustomEvent('ds-storage-changed', { detail: { keys: ['deepseek_ctrl_enter'] } }));
    });
    await page.waitForTimeout(350);
    assert.ok(await page.evaluate(() => current.isConnected && refs.slice(1).every(c => c.isConnected)));
    await page.evaluate(() => {
        const first = document.querySelector('table'); first.parentNode.append(first);
    });
    await page.waitForTimeout(550);
    assert.equal(await page.locator('.table-internal-buttons').count(), 40);
    assert.equal(await page.locator('.ds-fold-btn').count(), 1);
    const before = await page.locator('table').first().evaluate(t => t.clientWidth);
    await page.setViewportSize({ width: page.viewportSize().width - 170, height: 780 });
    await page.waitForFunction(w => document.querySelector('table').clientWidth < w, before);
    await page.locator('#ds-settings-fab').click();
    const toggle = page.locator('.ds-setting-item').filter({ hasText: 'Ctrl+Enter 发送' }).locator('input');
    const enter = ctrlKey => page.evaluate(ctrl => {
        const field = document.createElement('textarea');
        document.body.append(field);
        const received = [];
        field.addEventListener('keydown', e => received.push(e.ctrlKey));
        field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: ctrl, bubbles: true, cancelable: true }));
        field.remove();
        return received;
    }, ctrlKey);
    assert.deepEqual(await enter(false), [false]);
    for (let i = 0; i < 2; i++) {
        await toggle.evaluate(el => el.click());
        assert.deepEqual(await enter(false), []);
        assert.deepEqual(await enter(true), [false]);
        await toggle.evaluate(el => el.click());
        assert.deepEqual(await enter(true), [true]);
    }
    await page.keyboard.press('Escape');
    console.log('resize + shortcut lifecycle OK');
    await page.locator('[aria-label^="放大查看"]').first().evaluate(el => el.click());
    const zoom = page.locator('#ds-table-zoom-box');
    await zoom.waitFor();
    assert.equal(await zoom.locator('table').count(), 1);
    assert.equal(await zoom.locator('.table-internal-buttons').count(), 0);
    assert.ok((await zoom.boundingBox()).width <= page.viewportSize().width * 0.75 + 1);
    await page.keyboard.press('Escape');
    await zoom.waitFor({ state: 'detached' });
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend',
        '<div class=ds-message><section><div><span>正在思考</span></div><div id=think-box><div class=ds-think-content style="height:600px">推理</div></div></section></div>'));
    await page.locator('#ds-settings-fab').click();
    const mode = value => page.locator(`.ds-custom-select-option[data-value="${value}"]`).first().evaluate(el => el.click());
    const previewInput = page.locator('.ds-setting-item').filter({ hasText: '预览窗口最高高度' }).locator('input');
    assert.ok(await previewInput.isDisabled());
    await mode('preview');
    assert.ok(await previewInput.isEnabled());
    await previewInput.evaluate(el => { el.value = '999'; el.dispatchEvent(new Event('change')); });
    assert.equal(await previewInput.inputValue(), '500');
    assert.equal(await page.locator('#think-box').evaluate(el => el.clientHeight), 500);
    await mode('title');
    assert.equal(await page.locator('#think-box').evaluate(el => el.clientHeight), 0);
    await mode('native');
    assert.equal(await page.locator('#think-box').evaluate(el => el.clientHeight), 600);
    await mode('legacy');
    await page.keyboard.press('Escape');
    console.log('zoom + Esc, preview height, title-only, native and legacy OK');
    await dragWidth(page);
    await follow(page);
    console.log(userscript ? 'userscript' : 'MV3', '40 tables: changed 1, shortcut 0, remount OK');
}
(async () => {
    const context = await chromium.launchPersistentContext('', {
        executablePath: process.env.CHROME_PATH, headless: true,
        args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
    try {
        await context.route('https://**/*', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
        const page = context.pages()[0];
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.setDefaultTimeout(5000);
        await measure(page, false);
        await measure(page, true);
        assert.deepEqual(errors, []);
    } finally { await context.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
