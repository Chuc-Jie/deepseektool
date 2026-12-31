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
console.log('lifecycle OK');
