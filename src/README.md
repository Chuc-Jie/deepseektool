# 双端开发指南

先看 [代码地图](../MAP.md) 确定模块和事件，再按 [验证台](../tests/README.md) 选回归测试。扩展专用逻辑见 [MV3 说明](../extension/README.md)，版本同步见 [发布指南](../RELEASE.md)。

## 开发与构建

在仓库根目录使用 Node.js 24，首次运行 `npm ci`。修改 `src/` 后运行 `npm run build`，生成根目录用户脚本和 `dist/`。提交业务源码与同步生成的 `deepseektool.user.js`，不要直接编辑产物或提交 `dist/`。仅检查同步可用 `npm run check:user`。完整检查用 `npm run verify`。

[modules.json](modules.json) 是两端唯一的业务组装清单。首项 `metadata.txt` 保存脚本声明。JS 片段共享一个严格模式闭包，顶层初始化按清单顺序执行。新建功能文件后将其加入清单，工厂放在使用它的入口之前，功能注册放在 `main.js` 之前，保留 `start.js` 在末尾。

## 按改动选择入口

| 改动 | 先看 | 重点验证 |
| --- | --- | --- |
| 设置、跨页同步、默认值 | `core/config.js`、`core/sync.js`、`ui/settings/` | 面板、本页写入失败、外部更新、重置保留用户内容 |
| 新增常驻功能 | `core/lifecycle.js`、`core/observer.js` | 初始 DOM、局部更新、节点替换、关闭清理 |
| 输入区、拖柄、悬浮入口 | `core/composer.js`、`features/widescreen.js`、`ui/width-handles.js`、`ui/launcher.js` | 容器替换、预览、取消、提交、窄窗口 |
| 折叠、表格、思考 | `features/code-fold/index.js`、`features/table/scheduler.js`、`features/thinking/index.js` | 流式回复、用户手动操作、移除后重新挂载 |
| 文件夹 | `features/folder/index.js` | 通过 `store.js` 修改数据，`sidebar.js` 适配站点，`scheduler.js` 合并刷新 |
| 对话导出 | `features/markdown/index.js` | `records.js` 保存快照，`selection.js` 在退出选择前复制选中键，菜单保留勾选，面板重新选择 |
| 代码图片 | `features/code-export/index.js` | `render.js` 的 `buildShot` 同时服务预览和 PNG，只清洗克隆，保留原节点高亮 |

## 注册和通信

- 用唯一的 `id` 调用 `runtime.register`。按注册顺序初始化、反向销毁。优先将全局监听交给 `init(signal)` 的信号，计时器、动画帧和观察器在 `destroy` 中清理。
- `onMutation({ records, added })` 中按功能筛选。新增元素检查 `added`，文本和移除检查 `records`。避免每次流式输出重扫整页，注意过滤自身插入的节点。
- 跨功能通知沿用 [运行时事件表](../MAP.md#31-运行时事件)。需要返回值时使用明确接口，如 `composer.locate()`。模块内依赖优先由入口传给工厂，避免跨目录操作私有缓存或计时器。
- 运行时隔离钩子抛错及返回的 Promise 拒绝。导出任务自身仍需清理临时 DOM，处理失败和并发关闭。

## 新增设置

1. 在 `core/config.js` 声明存储键与 `settings` 条目，指定默认值、校验和内存赋值。配置表中的每个键都参与恢复默认。需保留的用户数据独立存储。
2. 在 `ui/settings/panel.js` 维护 `sections`，复用 `controls.js`。通过 `saveSetting` 或 `saveSettings` 提交，检查返回值后再显示成功提示。
3. 由功能的 `onSettingsChange(has)` 响应本页提交和外部重读。只有恢复默认需要的额外操作放进 `onSettingsReset`。同步写入可能只完成一部分，已保存项仍会生效。
4. 扩展通过存储适配层通知其他页面。独立数据键如需同步，检查 `syncSettings` 的筛选及功能自己的重读逻辑。补充键表和回归测试。

## 样式与主题

单个 CSS 路径独立注入，非空 CSS 数组按列出顺序拼接后注入一次。所有片段都参与监听，注意响应式规则的覆盖顺序。设置控件放在 `ui/settings/`，功能样式放在对应的 `features/` 子目录。

`ui/theme.css` 中的 `@theme-start` 和 `@theme-end` 标记共享主题变量范围。构建后运行 `node tests/panel-theme.mjs` 检查注入与弹窗主题。
