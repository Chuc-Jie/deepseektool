const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = path => fs.readFileSync(require('node:path').join(__dirname, '..', path), 'utf8');
const sent = [];
let hook, tick, now = 10000, icon = 'send', connected = true;
const tail = { textContent: '' };
const send = { classList: { contains: () => icon === 'send' }, getAttribute: () => null,
    querySelector: () => ({ getAttribute: () => icon }) };
const context = { runtime: { register: f => { hook = f; } }, console,
    location: { pathname: '/a/chat/s/1' }, Date: { now: () => now },
    document: { hidden: true, querySelectorAll: () => [tail] },
    setTimeout(fn) { tick = fn; return 1; }, clearTimeout() { tick = null; },
    notifyOnDone: false, IS_EXTENSION_INSTANCE: false, STORAGE_NOTIFY_DONE: 'deepseek_notify_done',
    GM_notification: o => sent.push(o.text),
    composer: {
        locate: () => connected ? { input: { value: '' }, host: { querySelector: () => send } } : {},
    },
    chrome: { runtime: { sendMessage: async o => sent.push(o.type) } },
};
vm.runInNewContext(read('src/features/reply-reminder.js'), context);
function sample(value) {
    icon = value; now += 250; hook.onMutation();
    const next = tick; tick = null; next();
}
hook.init(); hook.onMutation(); assert.equal(tick, null);
context.notifyOnDone = true; hook.onSettingsChange(() => true);
sample('send'); sample('stop'); sample('send'); sample('stop'); sample('send');
assert.deepEqual(sent, []); sample('send'); sample('send');
assert.deepEqual(sent, ['回复已完成']);
context.document.hidden = false; sample('stop'); sample('send'); sample('send');
context.document.hidden = true; sample('stop'); context.location.pathname += '2'; sample('send'); sample('send');
assert.equal(sent.length, 1);
context.IS_EXTENSION_INSTANCE = true; connected = false;
for (let i = 0; i < 24; i++) { tail.textContent += 'a'; sample(); }
now += 8000; sample(); sample(); assert.deepEqual(sent, ['回复已完成', 'ds-reply-done']);
hook.destroy(); assert.equal(tick, null);

async function testPopup() {
    const source = read('extension/popup.js');
    const bind = vm.runInNewContext(source.slice(source.indexOf('async function bindReminder'), source.indexOf('bindReminder(globalThis.chrome')) + '\nbindReminder');
    let change, requests = 0, enabled = false, granted = false;
    const box = { addEventListener(_, fn) { change = fn; } };
    const doc = { getElementById: id => id === 'notify-done' ? box : {} };
    const api = { permissions: { contains: async () => granted, request: async () => { requests++; return granted; } },
        storage: { local: { get: async () => ({}), set: o => { enabled = o.deepseek_notify_done; } } } };
    await bind(api, doc);
    assert.equal(requests, 0);
    box.checked = true; await change(); assert.equal(enabled, false); assert.equal(box.checked, false);
    granted = true; box.checked = true; await change(); assert.equal(enabled, true);
    box.checked = false; await change(); assert.equal(enabled, false); assert.equal(requests, 2);
}

async function testWorker() {
    await testPopup();
    let receive, removed, granted = false, enabled = true;
    const notifications = [];
    const chrome = { runtime: { id: 'ext', onMessage: { addListener(fn) { receive = fn; } } },
        storage: { local: { get: async () => ({ deepseek_notify_done: enabled }), set: o => { enabled = o.deepseek_notify_done; } } },
        notifications: { create: async (id, o) => notifications.push(o.message) },
        permissions: { contains: async () => granted, onRemoved: { addListener(fn) { removed = fn; } } } };
    vm.runInNewContext(read('extension/notifications.js'), { chrome, console });
    const event = { type: 'ds-reply-done' };
    const sender = { id: 'ext', frameId: 0, tab: { id: 1 }, origin: 'https://chat.deepseek.com' };
    const flush = () => new Promise(resolve => setImmediate(resolve));
    receive(event, sender); await flush(); granted = true;
    receive(event, { ...sender, frameId: 1 }); receive(event, { ...sender, origin: 'https://example.com' });
    receive(event, sender); await flush();
    removed({ permissions: ['notifications'] }); receive(event, sender); await flush();
    assert.deepEqual(notifications, ['回复已完成']);
    console.log('reply reminder: disabled, foreground, dedupe, route, fallback, MV3 permissions OK');
}
testWorker().catch(error => { console.error(error); process.exitCode = 1; });
