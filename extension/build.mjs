/**
 * Extension 构建脚本（esbuild）
 *
 * - 把 deepseektool.user.js 包成 runUserScript()，保证存储预加载先于业务执行
 * - GM_* 通过 inject 绑定到 src/gm-shim.js
 * - html2canvas 本地打包，满足 MV3 禁止远程代码的要求
 * - 从 SVG 源生成 16/32/48/128 PNG 图标
 *
 * 用法：
 *   node extension/build.mjs            # 一次性构建到 dist/
 *   node extension/build.mjs --minify   # 压缩 content.js
 *   node extension/build.mjs --watch    # 监听源码变化
 */

import { build, context } from 'esbuild';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { assemble, publish } from './assemble.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const dist = path.resolve(root, 'dist');

const watch = process.argv.includes('--watch');
const minify = process.argv.includes('--minify');

/** 把 userscript 源码包成一个延迟调用的函数，避免静态 import 立即执行。 */
const wrapUserscript = {
  name: 'wrap-userscript',
  setup(buildApi) {
    let snapshot;
    buildApi.onEnd(async result => {
      if (result.errors.length) return;
      await copyStatic(snapshot.source);
      await publish(snapshot.source);
    });
    buildApi.onResolve({ filter: /deepseektool\.user\.js$/ }, () => ({
      path: 'deepseektool.user.js', namespace: 'toolbox',
    }));
    buildApi.onLoad({ filter: /deepseektool\.user\.js$/ }, async (args) => {
      snapshot = await assemble();
      const { source, files } = snapshot;
      return {
        contents: `export function runUserScript() {\nconst DS_EXTENSION_BUILD = true;\n${source}\n}`,
        watchFiles: files.concat([...assets, 'icons/icon.svg'].map(file => path.join(__dirname, file))),
        loader: 'js',
        resolveDir: path.dirname(args.path),
      };
    });
  },
};

const assets = ['manifest.json', 'popup.html', 'popup.css', 'popup.js', 'notifications.js'];

// 独立脚本无需预构建。仅提取主题声明，将页面主题选择器映射到菜单的系统主题。
function popupTheme(source) {
  const block = source.split('/* @theme-start */')[1]?.split('/* @theme-end */')[0];
  const rules = block?.match(/\{[^{}]*\}/g);
  if (rules?.length !== 2 || !rules.every(rule => rule.includes('--dst-fg:'))) {
    throw new Error('共享主题应包含浅色、深色两组 CSS 变量');
  }
  return `:root ${rules[0]}\n@media (prefers-color-scheme: dark) { :root ${rules[1]} }\n`;
}

async function copyStatic(source) {
  await writeFile(path.join(dist, 'theme.css'), popupTheme(source));
  await mkdir(path.join(dist, 'icons'), { recursive: true });
  for (const file of assets) {
    await cp(path.join(__dirname, file), path.join(dist, file));
  }

  const svg = path.join(__dirname, 'icons', 'icon.svg');
  await cp(svg, path.join(dist, 'icons', 'icon.svg'));
  for (const size of [16, 32, 48, 128]) {
    await sharp(svg).resize(size, size).png().toFile(path.join(dist, 'icons', `${size}.png`));
  }
}

const options = {
  entryPoints: [path.join(__dirname, 'src', 'content-entry.js')],
  bundle: true,
  format: 'iife',
  target: ['chrome111'],
  outfile: path.join(dist, 'content.js'),
  inject: [path.join(__dirname, 'src', 'gm-shim.js')],
  plugins: [wrapUserscript],
  minify,
  sourcemap: watch ? 'inline' : false,
  logLevel: 'info',
};

if (watch) {
  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });
  const ctx = await context(options);
  await ctx.watch();
  console.log('[DS Toolbox] watching extension sources...');
} else {
  await rm(dist, { recursive: true, force: true });
  await build(options);
  console.log('[DS Toolbox] build complete ->', dist);
}
