// node tests/pr-thinking.cjs — 使用真实生命周期及 DOM 观察器，不依赖已构建产物。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const src = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');
const part = name => src('features/thinking/' + name);
const message = key => `<div data-virtual-list-item-key="${key}"><div class="ds-message">
    <section><div class="_5ab5d64"><span>正在思考</span></div><div class="box">
        <div class="ds-think-content">第一段</div><aside>工具</aside><div class="ds-think-content">第二段</div>
    </div></section><div class="ds-assistant-message-main-content">回答</div></div></div>`;
const dom = new JSDOM(`<style>${part("preview.css")}</style><div class="ds-virtual-list">
    ${message(1)}${message(2)}<pre>${message(3)}</pre></div>`, {
    url: 'https://chat.deepseek.com/a/chat/s/1', runScripts: 'outside-only',
});
const { window } = dom;
const { document } = window;
const $ = selector => document.querySelector(selector);
const wait = () => new Promise(resolve => setTimeout(resolve, 190));
const dimensions = (el, height, view) => Object.defineProperties(el, {
    scrollHeight: { value: height, writable: true }, clientHeight: { value: view, writable: true },
});
const list = $('.ds-virtual-list');
const [box, short] = document.querySelectorAll('.box');
dimensions(list, 4000, 600);
dimensions(box, 500, 200);
dimensions(short, 300, 200);
window.GM_getValue = (_, fallback) => fallback;
window.GM_setValue = () => {};
const api = window.eval([
    '"use strict";', src('core/lifecycle.js'), src('core/config.js'), src('core/observer.js'),
    part('settings.js'), part('preview.js'), part('index.js'),
    `runtime.register({ id: 'observer', init: observeDOM });
     ({ start: runtime.start, stop: runtime.stop, set(mode, min = 300, height = 200) {
         thinkDisplayMode = mode; thinkPreviewMin = min; thinkPreviewHeight = height;
         autoCollapseThinking = true; simulateClickThinking = false;
         runtime.dispatch('onSettingsChange', (...keys) => keys.includes(STORAGE_THINK_DISPLAY));
     } });`,
].join('\n'));
const preview = el => el.classList.contains('ds-think-preview');
function scroll(el, top) {
    el.scrollTop = top;
    el.dispatchEvent(new window.Event('scroll'));
}

async function run() {
    api.set('preview');
    api.start();
    assert.ok(preview(box));
    assert.ok(!preview(short));
    assert.equal(document.querySelectorAll('.ds-think-preview').length, 1);
    const piece = box.lastElementChild;
    piece.firstChild.data += 'a';
    await wait();
    assert.equal(box.scrollTop, 300);
    box.scrollHeight = 700;
    scroll(box, 300); // 上一次追新的异步 scroll 到达时又增长了 200px
    piece.textContent += 'b';
    await wait();
    assert.equal(box.scrollTop, 500);
    scroll(box, 180);
    piece.textContent += 'c';
    await wait();
    assert.equal(box.scrollTop, 180);
    scroll(box, 490);
    box.scrollHeight = 900;
    piece.textContent += 'd';
    await wait();
    assert.equal(box.scrollTop, 700);
    const bar = $('._5ab5d64');
    let clicks = 0;
    bar.addEventListener('click', () => clicks++);
    bar.firstElementChild.click();
    assert.equal(clicks, 0);
    assert.ok(!preview(box));
    piece.getBoundingClientRect = () => ({ bottom: 700 });
    list.getBoundingClientRect = () => ({ bottom: 600 });
    piece.textContent += 'e';
    await wait();
    assert.equal(list.scrollTop, 100);
    scroll(list, 50);
    piece.textContent += 'f';
    await wait();
    assert.equal(list.scrollTop, 50);
    bar.click();
    assert.equal(clicks, 1);
    list.firstElementChild.outerHTML = message(1);
    api.set('title');
    assert.notEqual(window.getComputedStyle($('.box')).display, 'none');
    assert.equal(window.getComputedStyle(short).display, 'none');
    assert.equal(window.getComputedStyle($('pre .box')).display, 'block');
    window.history.pushState({}, '', '/a/chat/s/2');
    api.set('title');
    assert.equal(window.getComputedStyle($('.box')).display, 'none');
    short.previousElementSibling.click();
    assert.equal(window.getComputedStyle(short).display, 'block');
    api.set('native');
    assert.equal($('.ds-think-preview,.ds-think-title-only'), null);
    assert.equal(document.documentElement.style.getPropertyValue('--ds-think-preview-height'), '');
    short.previousElementSibling.click();
    api.set('preview', 0, 420);
    assert.equal(document.documentElement.style.getPropertyValue('--ds-think-preview-height'), '420px');
    assert.ok(preview(short));
    let native = 0;
    short.previousElementSibling.addEventListener('click', () => native++);
    short.clientHeight = short.scrollHeight;
    short.previousElementSibling.click();
    assert.equal(native, 1); // 没夹断的短内容直接交给原生
    api.set('native');
    short.clientHeight = 200;
    api.set('preview', 0);
    short.style.opacity = '0';
    short.previousElementSibling.click();
    assert.equal(native, 2); // 原生已经收起，不能再拦截展开
    short.style.removeProperty('opacity');
    list.insertAdjacentHTML('beforeend', `<div class="ds-message"><section><div>Thinking</div>
        <div class="ds-think-content">a</div><aside>search</aside><div class="ds-think-content">b</div></section></div>`);
    await wait();
    const flat = list.lastElementChild.firstElementChild;
    assert.ok(preview(flat));
    assert.ok(flat.firstElementChild.classList.contains('ds-think-preview-head'));
    api.set('title');
    assert.equal(flat.querySelectorAll('.ds-think-title-only').length, 3);
    const migrated = flat.lastElementChild;
    migrated.remove();
    await wait();
    assert.ok(flat.children[1].classList.contains('ds-think-title-only'));
    flat.appendChild(migrated);
    await wait();
    assert.equal(flat.querySelectorAll('.ds-think-title-only').length, 3);
    flat.firstElementChild.click();
    assert.equal(flat.querySelectorAll('.ds-think-title-only').length, 0);
    api.set('legacy');
    assert.ok($('[data-ds-script-collapsed]'));
    api.set('preview', 0);
    assert.equal($('[data-ds-script-collapsed],#ds-think-css-mode'), null);
    flat.lastElementChild.textContent += 'pending';
    await Promise.resolve();
    api.stop();
    await wait();
    assert.equal($('.ds-think-preview,.ds-think-title-only,.ds-think-preview-head'), null);
    api.start();
    assert.ok(preview(flat));
    api.stop();
    console.log('pr-thinking OK');
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => window.close());
