# 验证台

在仓库根目录使用 Node.js 24 和 `npm ci`，测试依赖由锁文件确定，无需设置 `NODE_PATH`。

| 命令 | 覆盖范围 |
| --- | --- |
| `npm test` | 单元与 DOM 回归，不重建产物；源码变更后先执行 `npm run build` |
| `npm run test:unit` | 单文件一致性、生命周期、存储失败与乱序回执、菜单重试、双端冲突识别 |
| `npm run test:dom` | 设置面板、跨页同步、恢复默认、文件夹启停与损坏数据保护、代码折叠、表格增量与资源释放、图片任务隔离、导出边界、对话导出模板与选中快照 |
| `npm run test:perf` | 300 条消息、1000 会话、无效归档和批量刷新；耗时仅供本机对比 |
| `npm run test:browser` | 使用已有构建产物，在临时 Chromium 配置中验证 MV3 与油猴脚本 |
| `npm run verify` | 构建后依次运行上述测试和菜单、面板及导出主题检查 |

浏览器测试需用 `CHROME_PATH` 指定支持加载未打包扩展的 Chromium 可执行文件；不使用个人配置，测试页请求由本地夹具拦截。若未设置该变量，playwright-core 会查找对应版本的本地浏览器。

浏览器覆盖：40 张表局部更新、首屏重排、快捷键、流式折叠、宽屏两侧热区、840px 保持开启、双击关闭、Esc 回退、长表按钮跟随与输入区避让。

## 本地补充审计

已有 `.workbuddy/research/` 的开发环境可在构建后运行 `node .workbuddy/research/run-all-verify.js`。该目录不受版本控制，正式测试不依赖它。
