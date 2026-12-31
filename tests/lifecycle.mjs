import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../src/core/lifecycle.js', import.meta.url), 'utf8');
const log = [];
const runtime = runInNewContext(source + '\nruntime;', {
  AbortController, console: { error: message => log.push(message) },
});
runtime.register({ id: 'a', init() { throw new Error('fixture'); }, destroy() { log.push('a'); } });
assert.throws(() => runtime.register({ id: 'a' }), /重复注册/);
runtime.register({
  id: 'b',
  init(signal) { signal.addEventListener('abort', () => log.push('abort')); },
  onMutation() { log.push('mutation'); },
  destroy() { log.push('b'); },
});
runtime.start();
runtime.start();
runtime.dispatch('onMutation');
runtime.stop();
runtime.stop();
runtime.dispatch('onMutation');
assert.deepEqual(log, ['[DS Toolbox] a.init', 'mutation', 'abort', 'b', 'a']);
runtime.register({ id: 'async', async init() { throw new Error('async fixture'); } });
runtime.start();
await new Promise(resolve => setImmediate(resolve));
assert.ok(log.includes('[DS Toolbox] async.init'));
runtime.stop();
// 不加载悬浮按钮，输入区仍应独立通知消费者并释放监听。
const composerSource = await readFile(new URL('../src/core/composer.js', import.meta.url), 'utf8');
const hosts = [];
let frame, observer, input;
const window = Object.assign(new EventTarget(), { innerHeight: 800, getComputedStyle: () => ({}) });
const app = runInNewContext(source + '\n' + composerSource + '\nruntime;', {
  AbortController, window, console,
  document: { querySelectorAll: () => [input] },
  requestAnimationFrame(fn) { frame = fn; return 1; },
  cancelAnimationFrame() { frame = undefined; },
  ResizeObserver: class {
    constructor(callback) { this.resize = callback; }
    observe(node) { observer = this; this.node = node; }
    disconnect() { this.node = null; }
  },
});
const makeInput = () => ({
  isConnected: true, closest: () => null, matches: () => true,
  getClientRects: () => [{}],
  getBoundingClientRect: () => ({ width: 300, height: 50, top: 700, bottom: 750 }),
});
input = makeInput();
app.register({ id: 'consumer', onComposerResize: host => hosts.push(host) });
app.start();
frame();
const first = observer;
assert.equal(first.node, input);
first.resize();
frame();
assert.deepEqual(hosts, [input, input]);
input.isConnected = false;
input = makeInput();
app.dispatch('onMutation', { added: [input] });
frame();
assert.equal(first.node, null);
assert.equal(hosts.at(-1), input);
frame = undefined;
app.dispatch('onPanelVisibilityChange', false);
assert.equal(typeof frame, 'function');
app.stop();
window.dispatchEvent(new Event('resize'));
assert.equal(frame, undefined);
assert.equal(observer.node, null);
console.log('lifecycle OK');
