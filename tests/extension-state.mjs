import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const shim = read('extension/src/gm-shim.js').replace(/^export /gm, '');
const events = [], writes = [];
let changed;
const local = { async get() { throw Error('read'); }, async set(obj) { writes.push(obj); } };
const ctx = vm.createContext({ chrome: { storage: { local, onChanged: { addListener(fn) { changed = fn; } } } },
    CustomEvent: class { constructor(type, opts) { this.type = type; this.detail = opts?.detail; } },
    document: { dispatchEvent(event) { events.push(event.type); } } });
const run = code => vm.runInContext(code, ctx);
run(shim);
assert.equal(await run('preloadStorage()'), false);
run(read('src/core/config.js'));
assert.equal(writes.length, 0);
local.get = async () => ({ example: 1 });
local.set = async () => { throw Error('write'); };
assert.equal(await run('preloadStorage()'), true);
run("GM_setValue('example', 2)");
await new Promise(resolve => setImmediate(resolve));
assert.equal(run("GM_getValue('example')"), 1);
assert.ok(events.includes('ds-storage-error'));
const pending = [];
local.set = () => new Promise((resolve, reject) => pending.push({resolve,reject}));
run("GM_setValue('example', 3); GM_setValue('example', 4)");
pending[0].resolve(); pending[1].reject(Error('write'));
await new Promise(resolve => setImmediate(resolve));
assert.equal(run("GM_getValue('example')"), 3);
run("GM_setValue('example', 5); GM_setValue('example', 6)");
pending[3].reject(Error('late write failed')); pending[2].resolve();
await new Promise(resolve => setImmediate(resolve));
assert.equal(run("GM_getValue('example')"), 5);
run("GM_setValue('example', 7)");
changed({example:{newValue:7}}, 'local');
changed({example:{newValue:8}}, 'local');
pending[4].resolve();
await new Promise(resolve => setImmediate(resolve));
assert.equal(run("GM_getValue('example')"), 8);
const popup = read('extension/popup.js').split('function createPopupView')[0];
const create = vm.runInNewContext(popup + '\ncreateTabService', {URL, setTimeout, clearTimeout});
let reloads = 0, calls = 0;
const tabs = {query: async () => [{url:'https://chat.deepseek.com/',id:1}],
    reload: async () => reloads++, sendMessage(id, msg, cb) { cb({ok: ++calls > 1}); }};
const api = create({runtime:{id:'test'}, tabs});
assert.equal(await api.connect(()=>{}, ()=>{}), true);
assert.equal(reloads, 0);
tabs.sendMessage = (id, msg, cb) => cb({ok:false});
await assert.rejects(api.connect(()=>{}, ()=>{}), /手动刷新/);
assert.equal(reloads, 0);
for (const order of [[true,false],[false,true]]) {
    const document = {documentElement:{dataset:{}}};
    for (const [i, source] of order.entries()) {
        const result = vm.runInNewContext(read('src/core/environment.js') + '\n[IS_EXTENSION_INSTANCE,RUNTIME_CONFLICT]', {document, DS_EXTENSION_BUILD:source});
        assert.deepEqual([...result], [source, i === 1]);
    }
}
console.log('extension state OK');
