# 双端源码

清单中单个 CSS 路径独立注入，非空 CSS 数组按列出顺序拼接后注入一次。每个片段都参与构建监听。调整顺序会影响层叠，尤其要保留响应式覆盖的位置。

`ui/theme.css` 保留基础面板样式和扩展弹窗共用的主题变量，提取范围由 `@theme-start` 和 `@theme-end` 标记。设置控件放在 `ui/settings/`，功能样式放在对应的 `features/` 子目录。

`modules.json` 是组装顺序。首项 `metadata.txt` 保存用户脚本声明，版本与扩展 manifest 保持一致。JS 片段共享一个严格模式闭包，不是可单独 import 的 ES 模块。CSS 由组装器包装为 GM_addStyle。

- 在 `core/config.js` 的 `settings` 中声明默认值、校验规则和内存赋值。新增条目自动参与恢复默认，文件夹数据等需要保留的用户内容应单独存储。
- 本页用 `saveSetting(key, value)` 或 `saveSettings(entries)` 提交。跨页变更由 `syncSettings` 读取。两者均在整批更新后分发一次 `onSettingsChange(has)`，面板只在外部变更时通过 `onExternalSettingsChange` 刷新。仅重置时需要的清理放在 `onSettingsReset`。
- `core/lifecycle.js` 提供 runtime.register；每个 id 唯一，按注册顺序初始化，反向销毁。init(signal) 的全局监听优先交给 signal；计时器、观察器在 destroy 中释放。同步钩子错误按功能记录，异步任务仍由功能处理。
- `core/observer.js` 收集 records 与已连接的新增元素 added。功能按需实现 onMutation({ records, added }) 与 onSettingsChange(has)，勿在核心添加业务分支。
- `features/` 中的表格、代码折叠、思考、文件夹、对话导出和代码图片导出按职责分文件。按需触发的导出不需要常驻监听。
- 代码块工具栏通过 `onCodeImageExport(preEl)` 传递原始代码节点，由 `features/code-export/index.js` 打开弹窗。调整卡片布局时修改 `render.js` 的 `buildShot`，预览与 PNG 共用该入口。先从原始节点采集高亮色，只在克隆上清除折叠样式。
- 对话导出由 `onConversationExport({ restart })` 触发。菜单传入 `false` 保留已有勾选，设置面板传入 `true` 开始新选择。`onClearConversationExportPrefs` 只清除记住的导出偏好。
- `features/folder/index.js` 统一管理启停。文件夹数据通过 `store.js` 修改，原生侧栏适配放在 `sidebar.js`，刷新由 `scheduler.js` 合并调度。
- `features/markdown/index.js` 组装对话导出，保留 `mdExportUnit` 入口。新增模块在 `modules.json` 里放到入口之前。记录缓存归 `records.js` 管理，选择状态归 `selection.js` 管理，确认导出时先复制选中键再退出选择。
- `ui/` 包含样式、入口、设置与公共控件。各功能先注册，主入口最后启动观察器。
- `core/composer.js` 管理输入框缓存和尺寸监听。回复提醒通过 `composer.locate()` 获取输入框与容器，表格、宽度拖柄和悬浮按钮通过 `onComposerResize(host)` 接收更新。面板通过 `onPanelVisibilityChange(open)` 通知开关状态，关闭时重新测量输入区。

修改后运行 `npm run build`，提交源码和根目录用户脚本，不提交 dist。`npm run check:user` 校验同步，`node tests/lifecycle.mjs` 验证异常隔离与清理，浏览器回归见 tests/README.md。
