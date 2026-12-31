// npm run build 后执行，验证发行菜单和页面面板共用两套主题。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const script = read('deepseektool.user.js');
const css = read('dist/theme.css');
const popup = read('dist/popup.css');
assert.match(read('dist/popup.html'), /href="theme.css"/);
assert.match(css, /prefers-color-scheme:\s*dark/);

function tokens(block) {
  return Object.fromEntries(Array.from(block.matchAll(/(--dst-[\w-]+):\s*([^;]+);/g), m => [m[1], m[2]]));
}
const panel = [...script.matchAll(/(?:body\.dark )?\.ds-panel, (?:body\.dark )?\.ds-settings-fab\s*\{([^}]+)\}/g)];
const menu = [...css.matchAll(/:root\s*\{([^}]+)\}/g)];
assert.equal(panel.length, 2);
assert.equal(menu.length, 2);
assert.match(panel[1][0], /^body\.dark /);
const vars = {};
for (const i of [0, 1]) {
  const source = tokens(panel[i][1]);
  assert.deepEqual(tokens(menu[i][1]), source);
  assert.ok(source['--dst-accent'] && source['--dst-on-accent']);
  assert.notEqual(source['--dst-accent'], source['--dst-on-accent']);
  Object.assign(vars, source);
  for (const [, key] of (script + popup).matchAll(/var\((--dst-[\w-]+)/g)) {
    assert.ok(vars[key], `主题 ${i} 未定义 ${key}`);
  }
}
// 对话导出有自己的配色，不要求与设置面板同值；深色可继承浅色。
const md = [...script.matchAll(/body(?:\.dark)?\s*\{([^{}]*--ds-md-text:[^{}]+)\}/g)];
assert.equal(md.length, 2);
const palette = {};
for (const [,block] of md) {
  for (const [,key,value] of block.matchAll(/(--ds-md-[\w-]+):\s*([^;]+);/g)) palette[key] = value;
  for (const [,key] of script.matchAll(/var\((--ds-md-[\w-]+)/g)) assert.ok(palette[key], key);
  assert.notEqual(palette['--ds-md-text'], palette['--ds-md-surface']);
}
console.log('设置面板与菜单：浅色、深色主题一致，导出主题完整');
