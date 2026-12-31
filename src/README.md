# 双端源码

`modules.json` 是组装顺序。首项 `metadata.txt` 保存用户脚本声明，版本与扩展 manifest 保持一致。JS 片段共享一个严格模式闭包，不是可单独 import 的 ES 模块。CSS 由组装器包装为 GM_addStyle。

- `core/config.js` 管理默认值、迁移与读取；`core/sync.js` 过滤跨页变更并在读取后按批分发。
- `core/lifecycle.js` 提供 runtime.register；每个 id 唯一，按注册顺序初始化，反向销毁。init(signal) 的全局监听优先交给 signal；计时器、观察器在 destroy 中释放。同步钩子错误按功能记录，异步任务仍由功能处理。
- `core/observer.js` 收集 records 与已连接的新增元素 added。功能按需实现 onMutation({ records, added }) 与 onSettingsChange(has)，勿在核心添加业务分支。
- `features/` 中的表格、代码折叠、思考按职责分文件。对话导出、文件夹、代码图片导出保留私有闭包。按需触发的导出不需要常驻监听。
- `ui/` 包含样式、入口、设置与公共控件。各功能先注册，主入口最后启动观察器。

修改后运行 `npm run build`，提交源码和根目录用户脚本，不提交 dist。`npm run check:user` 校验同步，`node tests/lifecycle.mjs` 验证异常隔离与清理，浏览器回归见 tests/README.md。
