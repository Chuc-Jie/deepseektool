import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const manifest = path.join(src, 'modules.json');
export const output = path.resolve(src, '../deepseektool.user.js');

export async function assemble() {
  const names = JSON.parse(await readFile(manifest, 'utf8'));
  if (new Set(names).size !== names.length) throw new Error('模块清单中存在重复项');
  const files = names.map(name => path.join(src, name));
  const parts = await Promise.all(files.map(async file => {
    const body = (await readFile(file, 'utf8')).replace(/\r\n/g, '\n').trimEnd();
    if (file.endsWith('.css')) return '    // ==================== 全局样式 ====================\n    GM_addStyle(`\n' + body.replace(/`|\$\{/g, '\\$&') + '\n    `);';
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
