# Chrome MV3 扩展

业务源码位于 `src/`，扩展与用户脚本使用同一份源码快照。
根目录 `deepseektool.user.js` 是随仓库提交的发布产物，不直接编辑。

## 构建

```bash
npm ci               # 首次按锁文件安装
npm run build        # 同步生成根目录用户脚本与 dist/
npm run build:user   # 仅生成用户脚本
npm run check:user   # 比较源码与发布脚本，不写入
npm run watch        # 监听源码，自动重建
npm run build:min    # 压缩版
```

完整开发与验证使用 Node.js 24。构建依赖包括 esbuild、html2canvas、sharp。

## 本地加载

1. 打开 `chrome://extensions/`
2. 右上角开启「开发者模式」
3. 点击「加载已解压的扩展程序」，选择本仓库的 `dist/` 目录
4. 打开或刷新 `https://chat.deepseek.com/`

修改源码后重新 `npm run build`，再到扩展页点击刷新按钮，并刷新 DeepSeek 页面。

## 目录

```
extension/
  manifest.json        MV3 声明（storage + chat.deepseek.com；notifications 可选）
  notifications.js     后台回复完成提醒，仅处理本扩展对话页的固定事件，不读取消息正文
  popup.html/css/js    工具栏入口：打开设置面板 / 导出对话
  icons/icon.svg       品牌图标源（官方鲸鱼原图 + 环绕齿轮；构建生成 PNG，popup/面板复用）
  src/gm-shim.js       GM_* → chrome.* 兼容层
  assemble.mjs         读取业务清单，生成脚本快照及监听列表
  src/content-entry.js 预加载存储 → 挂载 html2canvas → 执行用户脚本
  build.mjs            esbuild 构建脚本
dist/                  构建产物（gitignore），加载扩展时选它
```

## 发布（GitHub Release）

- **版本线**：`extension/manifest.json` 的 `version` 必须等于 `deepseektool.user.js` 的 `@version`（选项 1，一次发布一个版本号）。
- **自动打包**。发布工作流核对脚本与 manifest 版本，匹配时构建扩展包。压缩包根目录包含 `manifest.json`，解压后可以直接加载。触发条件和发布检查见 [发布指南](../RELEASE.md)。
- **手动安装**：下载该 zip 解压到任意目录 → `chrome://extensions/` → 开发者模式 → 「加载已解压的扩展程序」选解压目录。

## 关键设计

- **设置界面**：`openControlPanel` 内的 `sections` 统一注册导航、说明和控件。设置面板跟随页面的 `body.dark`，不依赖导出弹窗。
- **工具栏菜单**：`popup.js` 分为标签页服务、视图及操作调度；菜单根据系统配色切换。
- **共享主题**：仅在 `src/ui/theme.css` 的 `@theme-start` / `@theme-end` 间维护浅、深两组 `--dst-*` 变量。构建自动生成 `dist/theme.css`；运行 `npm run build` 后可用 `node tests/panel-theme.mjs` 验证。

- **单一源码**。`build.mjs` 从 `assemble.mjs` 取得同一份源码快照，生成用户脚本和扩展内容脚本。业务文件顺序和样式分组见 [源码指南](../src/README.md)。
- **GM_* 兼容层**：通过 esbuild `inject` 把 `GM_getValue` / `GM_setValue` /
  `GM_addStyle` / `GM_registerMenuCommand` 绑定到 `src/gm-shim.js`。
- **存储预加载**：`chrome.storage.local.get(null)` 一次读入内存，`GM_getValue` 保持同步语义；
  `runUserScript()` 在预加载完成后才执行，避免顶层设置读取拿到默认值。
  读取失败时降级为默认设置继续运行（设置只在当前页面内存生效），不会让整个扩展停摆。
- **注入时机**：`document_end`，与 userscript 的 `@run-at document-end` 对齐；
  比 `document_idle` 更早接管首屏，同时保证 DOM 已可操作。
- **跨标签同步**：`chrome.storage.onChanged` 更新内存缓存并派发 `ds-storage-changed`，
  主脚本据此重读相关键。适配层按键记录本页写入，过滤本地回环。异步回执按提交顺序处理，队列清空后若需恢复已确认值，会通知页面重读缓存并报告存储错误。
- **环境识别**。`src/core/environment.js`（仓库根目录下）根据构建标记识别扩展，页面标记用于检测双端冲突。
- **本地依赖**：html2canvas 打包进 `content.js`，无远程代码；扩展图标由 SVG 生成 PNG，
  面板/表格图标内联为 data URI，不请求第三方图标服务。
- **菜单替代**：popup 通过 `chrome.tabs.sendMessage` 触发原 `GM_registerMenuCommand` 的两个命令。

## 与用户脚本的关系

两者功能相同、存储互相隔离，**请二选一启用**。同时开启会重复注入按钮与监听器。
版本以 [扩展清单](manifest.json) 与 [用户脚本声明](../src/metadata.txt) 为准。设置面板在扩展环境优先读取 manifest 版本。

## 验证范围

- `npm run verify` 包含脚本同步、存储异常与回执顺序、弹窗主题、DOM 行为和两端 Chromium 回归。浏览器配置见 [验证台](../tests/README.md)。
- 自动回归使用本地模拟页面。发布前在真实站点复核菜单消息、页面样式、图片下载和复制、通知权限以及重启后的数据持久化。
