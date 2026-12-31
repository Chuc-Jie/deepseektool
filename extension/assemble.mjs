import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const manifest = path.join(src, 'modules.json');
export const output = path.resolve(src, '../deepseektool.user.js');

export async function assemble() {
  const entries = JSON.parse(await readFile(manifest, 'utf8'));
  // 数组内的 CSS 依次拼接后只注入一次，独立 CSS 保持原来的注入位置。
  const groups = entries.map(entry => {
    if (typeof entry === 'string') return [entry];
    if (!Array.isArray(entry) || !entry.length || !entry.every(name => typeof name === 'string' && name.endsWith('.css'))) {
      throw new Error('模块分组必须是非空的 CSS 文件列表');
    }
    return entry;
  });
  const files = groups.flat().map(name => path.join(src, name));
  if (new Set(files).size !== files.length) throw new Error('模块清单中存在重复项');
  const parts = await Promise.all(groups.map(async names => {
    const fragments = await Promise.all(names.map(name => readFile(path.join(src, name), 'utf8')));
    const body = fragments.map(text => text.replace(/\r\n/g, '\n').trimEnd()).join('\n\n');
    if (names[0].endsWith('.css')) return '    // ==================== 全局样式 ====================\n    GM_addStyle(`\n' + body.replace(/`|\$\{/g, '\\$&') + '\n    `);';
    return body;
  }));
  const header = parts.shift();
  const source = [header, "(function() {\n    'use strict';", ...parts].join('\n\n') + '\n})();\n';
  new Script(source, { filename: output });
  return { source, files: [manifest, ...files] };
}

export async function publish(source, check = false) {
  const old = await readFile(output, 'utf8').catch(err => { if (err.code !== 'ENOENT') throw err; });
  if (old === source) return;
  if (check) throw new Error('单文件产物不同步，请运行 npm run build');
  await writeFile(output, source);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await publish((await assemble()).source, process.argv.includes('--check'));
}
