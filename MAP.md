# DeepSeek 功能增强工具箱 — 代码地图（MAP）

> 依据 [源码清单](src/modules.json) 与生成脚本（@version 5.11.0）整理。开发步骤见 [源码指南](src/README.md)，测试入口见 [验证台](tests/README.md)。

从问题定位源码时，先查 §2 的存储键和 §3 的事件表，再到 §5 查看对应功能。§4 说明启动、变更和销毁，§6 用时序图串起设置与导出。下文相对源码路径以 `src/` 为根。

## 1. 载体与元信息（头部注释）

| 项 | 值 | 说明 |
| --- | --- | --- |
| 运行载体 | 用户脚本 / Chrome MV3 | `src/modules.json` 顺序组装共享闭包，扩展通过 GM 适配层接入 |
| `@match` | `chat.deepseek.com` / `www.deepseek.com` / `deepseek.com` | 仅 DeepSeek Web 注入 |
| `@run-at` | `document-end` | 见第 4 节：`readyState==='loading'` 挂 DOMContentLoaded，否则立即 `init()` |
| `@grant` | `GM_addStyle` / `GM_getValue` / `GM_setValue` / `GM_registerMenuCommand` / `GM_notification` | 无网络、无跨域 GM_xhr |
| 图片依赖 | `html2canvas@1.4.1` | 用户脚本由管理器加载，扩展随内容脚本打包 |
| 扩展注入 | `https://chat.deepseek.com/*` | 只在顶层页面运行，范围小于用户脚本。两端存储隔离，建议只启用一个 |

[组装器](extension/assemble.mjs) 按清单把 JS 放进同一严格模式闭包。单个 CSS 路径独立注入，数组里的片段依次合并为一次注入，全部路径进入监听列表。调整数组顺序会改变层叠。共享主题变量放在 `ui/theme.css` 的标记之间，扩展从组装结果提取弹窗主题。详见 [扩展构建](extension/README.md)。

## 2. 状态与存储

[配置表](src/core/config.js) 在脚本求值时读取并规范化设置，兼容旧版宽度、表格列宽与思考显示值。[设置同步](src/core/sync.js) 负责本页提交、跨页重读和恢复默认。文件夹内容、置顶折叠态、对话导出偏好独立存储，恢复默认保留前两项，由对话模块清理导出偏好。代码图片偏好属于配置表。

| 存储键 | 变量 | 默认 | 用途 / 面板控件 |
| --- | --- | --- | --- |
| `deepseek_fold_threshold` | `foldThreshold` | 20 | 代码块自动折叠阈值（0 禁用） |
| `deepseek_fold_preview_lines` | `previewLines` / `enablePreviewLines` | 0 | 折叠后保留预览行数 |
| `deepseek_table_buttons_enabled` | `tableButtonsEnabled` | true | 是否注入表格导出按钮 |
| `deepseek_table_buttons_always` | `tableButtonsAlways` | false | 导出按钮恒显（`html.ds-export-always`） |
| `deepseek_think_display_mode` | `thinkDisplayMode` | legacy | 兼容折叠 / preview 定高预览 / title 只显示标题 / native 跟随官网 |
| `deepseek_think_preview_height` | `thinkPreviewHeight` | 200 | 预览窗口高度（80–500 px） |
| `deepseek_think_preview_min` | `thinkPreviewMin` | 300 | 触发预览的高度阈值，0 始终预览 |
| `deepseek_export_keep_cites` | `tableKeepCitations` | true | CSV / Markdown 保留引用角标与链接 |
| `deepseek_notify_done` | `notifyOnDone` | false | 后台回复完成提醒 |
| `deepseek_auto_collapse_thinking` | `autoCollapseThinking` | true | AI 思考过程自动折叠总开关 |
| `deepseek_simulate_click_thinking` | `simulateClickThinking` | true | 模拟点击 vs CSS 直接折叠 |
| `deepseek_table_theme_mode` | `tableThemeMode` | 'auto' | 表格配色：auto / dual |
| `deepseek_table_head_align` | `tableHeadAlign` | 'auto' | 表头对齐：auto（跟随内容）/ center |
| `deepseek_table_width_algo` | `tableWidthAlgo` | 'smart' | 列宽算法：smart（水填充）/ equal（均分） |
| `deepseek_table_fill` | `tableFill` | 'fill' | 表格宽度：fill（铺满）/ compact（内容紧凑） |
| `deepseek_table_overflow` | `tableOverflow` | 'scroll' | 列过多时：scroll（横向滚动）/ squeeze（压缩进容器） |
| ~~`deepseek_table_width_mode`~~ | — | — | **旧键，仅一次性迁移**：equal→均分，auto/equal-minwidth/未设置→智能 |
| `deepseek_wide_screen` | `wideScreen` | false | 宽屏模式总开关（`html.ds-wide-screen`） |
| ~~`deepseek_wide_screen_level`~~ | — | — | **旧键，仅一次性迁移**：standard→1000 / wide→1160 / wider→1320，读取后不再使用 |
| `deepseek_wide_screen_width` | `wideScreenWidth` | 1000 | 宽屏宽度（px）：840–1320、步长 20；官方默认 840 即最小值端点 |
| `deepseek_ctrl_enter` | `ctrlEnterEnabled` | false | Ctrl+Enter 发送快捷键 |
| `deepseek_folder_manager_enabled` | `folderManagerEnabled` | false | 对话文件夹总开关（opt-in） |
| `deepseek_folder_manager_data_v2` | `data`（folder/store.js） | `{folders:[],links:{},expanded:{},collapsed:false}` | 文件夹/归属/树展开态/面板折叠态（独立键） |
| `deepseek_pin_group_collapsible` | `pinGroupCollapsible` | false | 原生「置顶」分组**折叠能力**开关（opt-in 子开关，依赖文件夹总开关） |
| `deepseek_pin_group_collapsed` | `pinGroupCollapsed`（folder/pin.js） | false | 原生「置顶」分组**折叠态**（仅能力开关开启时生效/持久化） |
| `deepseek_code_bg_enhance` | `codeBgEnhance` | true | 代码块背景加深总开关（`html.ds-code-bg`） |
| `deepseek_code_bg_level` | `codeBgLevel` | 'light' | 加深强度档位：light / medium / strong（`ds-code-bg-1/2/3`） |
| `deepseek_table_export_rounded` | `tableExportRounded` | true | PNG 导出表格四角圆角（`destination-in` 把四角裁成透明；关则直角矩形） |
| `deepseek_md_export_enabled` | `mdExportEnabled` | true | 对话导出总开关（Markdown / JSON；opt-in 关闭，关闭则菜单命令与面板入口都不可用） |
| `deepseek_md_export_prefs` | 无（JSON 字符串） | `''` | 弹窗「记住我的选择」落库：`{includeReasoning, templateId, remember}`；**唯一**的选项来源，不回落读旧设置键 |
| `deepseek_md_export_append_date` | `mdExportAppendDate` | true | 导出文件名附加 `-YYYY-MM-DD-HH-mm`（避免同名覆盖） |
| `deepseek_code_export_enabled` | `codeExportEnabled` | true | 代码块「导出为图片」按钮总开关（关闭则移除全部导出按钮） |
| `deepseek_code_image_prefs` | `codeImagePrefs` | null | 代码块导图样式记忆（JSON：背景 / 窗口样式 / 代码底色 / 内边距 / 字号 / 行高 / 导出倍率 / 投影 / 行号） |

## 3. 模块与依赖

```mermaid
flowchart TD
    List["src/modules.json"] --> Build["extension/assemble.mjs"]
    Build --> Script["deepseektool.user.js"]
    Build --> Bundle["extension/build.mjs"]
    Bundle --> MV3["dist/content.js"]
    Script --> App["共享业务代码"]
    MV3 --> Shim["预加载存储与 GM 适配"]
    Shim --> App
    App --> UI["菜单、设置、工具栏"]
    UI --> Sync["core/sync.js"]
    Sync --> Runtime["core/lifecycle.js"]
    UI --> Runtime
    Observer["core/observer.js"] --> Runtime
    Composer["core/composer.js"] --> Runtime
    Runtime --> Display["折叠、表格、思考、宽屏"]
    Runtime --> Actions["文件夹、导出、快捷键、提醒"]
    Runtime --> Views["设置刷新、拖柄、悬浮入口"]
```

### 3.1 运行时事件

`runtime.dispatch` 在运行期间按注册顺序调用同名钩子，每次传递一个参数。它不等待异步任务，也不返回处理结果。表中的事件名是源码检索入口。

| 事件与参数 | 发起位置 | 接收方及行为 |
| --- | --- | --- |
| `onMutation({ records, added })` | `core/observer.js` | 折叠、表格、思考、文件夹、拖柄、输入区、提醒分别筛选变更 |
| `onSettingsChange(has)` | `core/sync.js` | 各功能调用 `has(...keys)` 判断是否有任一关注键变更 |
| `onExternalSettingsChange(changed)` | 同上 | `ui/settings/sync.js` 按键集合决定是否重建已打开的面板，跳过仅代码图片偏好等无关变更 |
| `onSettingsReset` | 同上 | 对话导出清理偏好并退出选择 |
| `onPanelVisibilityChange(open)` | `ui/settings/panel.js` | 悬浮按钮同步显隐，输入区在关闭后重新测量 |
| `onComposerResize(host)` | `core/composer.js` | 表格、宽度拖柄、悬浮按钮更新位置，允许容器为空 |
| `onReadingWidthChange(phase)` | `features/widescreen.js` | 表格区分拖动预览和正式提交 |
| `onConversationExport({ restart })` | 菜单、设置面板 | `features/markdown/index.js` 保留或重启选择 |
| `onClearConversationExportPrefs` | 设置面板 | 对话导出清除偏好并提示 |
| `onCodeImageExport(preEl)` | 代码块工具栏 | `features/code-export/index.js` 打开对应代码的图片预览 |

### 3.2 仍然存在的直接依赖

- 清单只定义拼接顺序。配置变量、控件工厂、提示和画布工具共享词法作用域，文件名无法限制访问。顶层初始化依赖的常量要先声明。
- 调用方需要即时结果时保留直接接口。例如回复提醒读取 `composer.locate()`，拖柄和设置滑轨通过 `commitWideWidth` 提交。面板和悬浮入口共用 `openControlPanel`。
- 功能内部仍有跨文件共享状态。例如 `features/code-fold/reset.js` 读取同目录 `index.js` 的按钮映射，`features/table/scheduler.js` 协调布局、跟随与按钮任务。调整这些状态时连同清理路径一起检查。文件夹和两类导出主要由各自的 `index.js` 组装工厂。

## 4. 启动与生命周期

1. 用户脚本由管理器提供 GM 接口。扩展从 `extension/src/content-entry.js` 预加载存储并挂载渲染依赖，再执行同一份业务代码。运行来源由构建环境确定，页面标记用于检测双端冲突。
2. 脚本按清单读取配置、注册功能和菜单。末尾的 `start.js` 在文档仍加载时等待 `DOMContentLoaded`，否则立即调用 `main.js` 的 `init()`。
3. `runtime.start()` 创建一次运行共用的 AbortSignal，按注册顺序调用 `init(signal)`。各功能先处理既有 DOM，最后注册的 `observer` 开始监听页面及存储事件。
4. 主观察器监听 `body` 子树的子节点和文本变化。`records` 保留原始记录，`added` 仅含仍连接的新增元素。移除清理和流式文本更新需要检查原始记录。选择模式、尺寸和可见性可以有各自的局部观察器。
5. 非页面缓存的 `pagehide` 触发 `runtime.stop()`，先中止信号，再逆序调用 `destroy`。进入往返缓存时保留当前状态。运行时按功能记录同步异常和返回的 Promise 拒绝，定时回调中的异常由功能自行处理。


## 5. 模块内部流程

### 5.1 代码块折叠

`features/code-fold/index.js` 负责工具栏、手动操作和流式增长。新增节点补按钮，已有代码块的内容变化按帧检查阈值。重置逻辑见 `reset.js`，外观见 `background.js` 和同名 CSS。

- **定位按钮容器** `findButtonContainer`：优先 `.code-info-button-text` → 兼容 `.ds-text-button` → 哈希容器兜底（选择器全面加固，不依赖哈希）。
- **自动折叠**：`foldThreshold>0 && 行数>阈值`。预览模式（`previewLines>0`）用 `maxHeight` 截断 + `.ds-fold-preview::after " ..."`；否则 `display:none`。
- **展开恢复**：记录 `origDisplay/origMaxHeight/origOverflow`，用户手动展开后不再被后续加载重置（`expandBlock`）。
- **重应用**：改阈值/预览行 → `reapplyFoldToAllCodeBlocks` 清标记重建按钮。

### 5.2 代码块外观（背景加深）

- **驱动方式**：`applyCodeBlockBg(on, level)` 只切 `html` 上的两个类——总开关 `ds-code-bg` + 强度档位 `ds-code-bg-1/2/3`；具体色值由 CSS 变量 `--ds-code-bg` / `--ds-code-bg-line` 承载（轻 `#f3f4f6`/`#e5e8ec`、中 `#eef1f5`/`#dde3e9`、强 `#e9edf2`/`#d8dfe7`）。纯样式模块，**无 MutationObserver 参与、无需重扫 DOM**。
- **作用范围**：`.md-code-block` 与其内 `.md-code-block-banner-wrap` / `.md-code-block-banner` 统一上底色，banner 另加 `1px` 底分隔线（消除官网「白顶条 + 灰代码体」割裂）。
- **主题隔离**：所有规则以 `body:not(.dark)` 限定，深色主题完全交还官网；分隔线仅使块高 +1px，无布局位移。

### 5.3 表格优化与导出

`features/table/scheduler.js` 负责增量任务与宽度失效。`layout.js` 计算列宽，`follow.js` 更新可见区域内的表头与按钮，`buttons.js` 处理操作入口，`clone.js` 和 `export.js` 负责副本与导出。长表跟随还受输入区上沿限制。

- **表格放大**：`table/zoom.js` 创建可独立滚动的只读副本，不搬动原表；Esc 或点遮罩退出。CSV 和 Markdown 按 `tableKeepCitations` 清洗引用，PNG 始终隐藏角标。

- **列宽模型 `planColumnWidths`（水填充）**：先用 `canvas.measureText` **逐节点**测量（文本节点按所在元素的字体、元素节点另加自身 padding/border），得到每列「单行自然宽度」。图片 / 视频 / Canvas / Iframe / SVG 取自身尺寸，`<br>` 与块级元素按最长行，colspan 按跨列均摊；三个必算项：**`letter-spacing`**（表头 0.02em，漏算差 0.07~0.16px 就折行）、**`<code>` 的等宽字体 + `padding:2px 4px`**（用正文字体量整段会低估：实测「单元格内需写成 |」测出 106.6 而真实需 118px）、**1.5px 亚像素余量**。分配三段落盘：**① max-min fair（二分水位 λ，使 Σmin(natural,λ) ≈ budget）** —— 短列拿满自己的内容宽度、长列共享同一水位，各列「压缩程度」一致、折行数接近，整表高度最小；实测 3 列表 nat≈[275,600,439]、预算 810 时，旧的「短列优先补满」给出 `[275,96,439]`（问题列每行折 7 行、整表 72 行高），改为二分水位后 `[270,270,270]`（整表 28 行高，降到 39%）；② 二分残差/需求小于预算时，把过窄列抬到 42px；③ 铺满模式把富余按列**均分**（不再按需求权重摊，避免长表头列吃掉大半宽度）。溢出容差 `1.08`：`Σ min(natural,96)` 超出预算 8% 以上才切横向滚动，否则在预算内均衡分配（实测 580 vs 572 的 8px 差异会导致「890px 紧凑」突跳成「1605px + 滚动条」）。滚动模式总宽再用 `TABLE_SCROLL_MAX_RATIO=1.35` 封顶：列宽先按 `min(240, max(natural,96))` 取宽，若内容总宽超过预算 1.35 倍则等比缩到该上限（不低于 42px），把宽屏开关的临界突变从约 600px 压到约 150px。常量置顶：`TABLE_CELL_FIXED=34`（兜底值；运行时优先读取首行 th/td 的 padding+border）、`TABLE_COL_MIN=42`、`TABLE_COL_COMFORT=96`、`TABLE_COL_MAX=240`、`TABLE_OVERFLOW_TOLERANCE=1.08`、`TABLE_SCROLL_MAX_RATIO=1.35`。
- **落盘与控制 `applyTableStyles`**：列数取**所有行 colspan 总和的最大值**（不是只看首行）——异常行多出一格时，多出的列也参与分配，不会在 `fixed` 布局下拿到 0 宽、内容被 `overflow:hidden` 裁掉。列宽写进 `<colgroup><col>`（**`<col>` 的 width 在 `table-layout:fixed` 下按 border-box 计算，必须写「内容宽 + 单元格固定开销（运行时读取，兜底 34）」**，否则整表被浏览器等比放大）；`table.style.width` 由 JS 内联控制（CSS 的 `width:100%` 只是首帧兜底，**不能加 `!important`**，否则盖掉紧凑/滚动模式的 px）。均分模式写百分比 `<col>`，与旧版「td 百分比」视觉等价。
- **三种取向**：`tableWidthAlgo`（智能/均分）× `tableFill`（铺满/紧凑）× `tableOverflow`（滚动/压缩）。均分下后两者无意义（面板置灰）。
- **横向滚动：官网有两代结构，分别处理**。
  ① **`.markdown-table-wrapper`**（新）：表格过宽时官网自动套一层，`overflow-x:auto` + **原生滚动条**（实测 `sbH=15px`）。它是表格专用容器、纵向不溢出（`scrollHeight === clientHeight`），因此可以直接用 `::-webkit-scrollbar` 美化（只声明 `height`，实测 15 → 10px），宽度约束由官网负责，不改它的 `max-width`。
  ② **`.ds-scroll-area`**（老，无 wrapper 时）：`scrollbar-width:none` 隐藏原生条 + 自绘 `.ds-scroll-area__horizontal-bar`（8px，**溢出时极淡常显**）。**绝不能**在这个容器上写 `::-webkit-scrollbar`（会把原生条唤醒成 15px，与自绘条并存）。
  ⚠ **自绘条显隐**（v5.7.0 → v5.7.2）：它的原始实现是 `background: transparent` 的隐形热区（`display` 只按是否溢出开关），v5.6.0 曾用 `!important` 涂成不透明 → 变成一条常显灰条横贯正文；v5.7.0 改为完全透明、仅 `:hover` / `:focus-within` 显形。v5.7.2 折中：溢出时常显 `rgba(128,128,128,.12)` 提示可滚动，悬停 / 聚焦加深到 `.34`、拖动时紫强调，解决窄屏下「表格被裁却没有任何提示」。
  ⚠ **老宿主带「全出血」padding**（v5.7.0 修）：官网给 `.ds-scroll-area` 设 `padding-left 490.5px + margin-left -490.5px`，让宽表格能滚进左右留白。但 **padding 属于滚动容器的可视区**——滚进去的内容不会被 `overflow` 裁掉，于是表格画在正文左侧留白上（实测滚 300px 时左缘 451px vs 正文 751px）。且 `max-width:100%` 在 `content-box` 下只约束内容盒，padding 仍额外加出去（`752+490.5+54=1297`），等于没收窄。故给 `.ds-table-scroll-host` 把 `padding-left/right` 与 `margin-left` 归零，让裁剪边界回到正文宽（实测 1297 → 752）。
  容器选择用 `table.closest('.markdown-table-wrapper')` 优先，回退 `.ds-scroll-area`；两种类名 `.ds-table-scroll-wrapper` / `.ds-table-scroll-host` 分开，避免把 webkit 规则误加到老容器上。
- **滚动宿主 `setTableScrollHost`**：优先 `.markdown-table-wrapper`（新结构，只加 `ds-table-scroll-wrapper` 类美化原生条），否则 `.ds-scroll-area`（加 `ds-table-scroll-host` 类 + `max-width:100%`）。父节点只有在自身 `overflowX` 为 `auto/scroll` 时才接受，**不再无条件回退到任意父节点**（`.ds-markdown` 的 padding 会被 `.ds-table-scroll-host` 规则归零）。退出时移除类名、还原原 `max-width` 并复位 `scrollLeft`。v5.7.2 起宿主用 `_scrollHostUsers` 做**引用计数**：多个表格共享同一个 `.ds-scroll-area` 时，只有最后一个使用者离开才清理类名 / `maxWidth`；表格被虚拟列表回收（MutationObserver `removedNodes`）时也会释放宿主，避免残留样式污染复用容器。
- **配色**：由 `html.ds-table-auto`（半透明叠加）或 `html.ds-table-dual`（浅/深双规则）类驱动；`overflow-wrap:anywhere`；完成后 `opacity:1` 淡入（消除闪烁）。
- **表头对齐 `applyTableHeadAlign`**：默认 `auto` 不写任何 `text-align`，保留 Markdown 的 `:--:` / `--:` 语义；仅当用户选「水平居中」时挂 `html.ds-table-head-center`，由 CSS `html.ds-table-head-center .ds-markdown th { text-align:center !important }` 接管（只作用于表头，不动单元格；弹窗预览与导出不受影响，PNG 导出在 `collectTableStyles` 里补同一规则保持一致）。
- **增量布局**。首次扫描已有表格，后续由 `collectTableMutation` 收集受影响的表格。即使行数和文本长度相同，替换内容也会重新布局。`_tableFingerprints` 是记录已处理节点的 WeakSet，待处理节点放入 `dirtyTables` 去重。空闲 200 ms 或累计 800 ms 后刷新。移除节点时释放关联状态，放大层副本不进入布局队列。
- **宽度失效**。窗口、容器或阅读宽度变化时，`invalidateTableLayout` 比较消息区宽度签名。签名相同只同步按钮位置，列宽算法、填充或溢出策略切换则强制重算。内容变更独立进入增量队列。
- **导出**：三格式共用 `getCleanTableClone`（深拷贝 + 摘导出按钮/脚本标记 + 清 fixed/宽度/`min-width` 等内联样式）。
  **PNG 传 `{keepColGroup:true}` 保留列宽**，再用 `scaleCloneColumns(clone, srcW, targetW)` 把列宽从页面宽度等比换算到导出宽度（逐列取整、误差补到最后一列，保证 Σcol 精确等于目标宽；上限 `TABLE_EXPORT_MAX_WIDTH=1200`）——导出图的列宽分配与页面一致。CSV/MD 仍移除 `<colgroup>`（只读文本）：
  - 📸 PNG：隔离 iframe（srcdoc + `collectTableStyles` 收集页面样式与兜底配色）→ `html2canvas，目标倍率 3，由 exportScale 按画布尺寸限制` → blob 下载；**纸底**由 `getExportCanvasBg()` 跟随页面深浅（沿祖先链取首个不透明背景色，兜底 深 `#1a1a22`/浅 `#ffffff`）；**文字色/链接/行内代码**由 `collectTableStyles(sourceTable)` 抄取页面表格内 `th`/`td`（color）、`a`（color + `text-decoration-line`）、`code`（color + `background-color`）的实际计算样式写进兜底规则（iframe 无 `.ds-markdown` 祖先、不继承页面 color，不显式取值会在深色纸底上落回黑字 / 默认 #0000EE 蓝链接 / 灰底 code）；**圆角**受开关 `tableExportRounded` 控制 —— `applyRoundedCorners` 用 `destination-in` 把四角裁成透明（半径按 `canvas宽/元素CSS宽` 换算并 clamp，且**须先 `setTransform(1,0,0,1,0,0)` 重置** html2canvas 残留的变换矩阵，否则蒙版错位、裁剪失效）；
  - 📄 CSV：UTF-8 BOM + 引号/逗号/换行转义；
  - 📝 MD：复制到剪贴板；保留 `code`/`**`/`*` 行内语法、`|` 转义、`<br>` 折为空格。
- **显隐**：`.table-internal-buttons` 默认 hover 显示；`html.ds-export-always`（`setTableButtonsAlways`）强制常显。
- **按钮位置 `positionTableButtons`**：按钮组挂在**消息体 `.ds-markdown`** 上（不能放在 `<table>` 内——表格的 `overflow:hidden` 会把「表格之外」的部分裁掉）。`left = min(表格右边缘 − 消息体左边缘, min(消息区宽度, 视口右缘 − 消息体左边缘 − 按钮组宽度))`、`top = 表格底部 − 按钮组高度`：
  「内容紧凑」时贴表格右边缘（仍在消息区内）、「铺满整行」时停在消息区边界（视觉上在消息区外）、表格横向溢出时也不越过边界。v5.7.2 起按**视口留白自适应**：右侧留白足够时保持「消息区外」；留白不足（窄窗口 / 消息区贴边）时把按钮收进视口，避免旧实现「只 min 消息区宽度、没扣按钮组自身 44px」导致右缘被裁。
  ⚠ 只设 `left/top`，**必须同时把 `right/bottom` 清成 auto**，否则 absolute 元素被双向拉伸（实测按钮组高度 112 → 629）。
- **悬停域 `bindTableButtonHover`**：按钮在表格之外，`table:hover` 覆盖不到按钮区，鼠标穿过 12px 间隙时会丢失悬停 → 按钮消失。做法：把「表格 + 按钮组（其 `padding-left:12px` 即桥接区）」合并成一个悬停域，用 `is-visible` 类控制显隐，隐藏延迟 140ms 吸收指针短暂越界。

### 5.4 AI 思考显示

`thinking/preview.js` 按同一标题归并分片，不裁剪回答。定高预览初始追随底部，上滚交还用户控制，回底恢复；只显示标题时隐藏正文。切换模式清理滚动监听和样式。以下为兼容模式：

- **状态判据**：DeepSeek 折叠思考区时会卸载 `.ds-think-content` 正文节点，因此「存在正文节点 = 未折叠」。脚本只处理展开态，折叠后天然幂等，不再依赖 `data-thinking-collapsed` 这类易残留的标记。
- **定位**：`findThinkTitleBar` 从正文向上、`findThinkContent` 从标题栏向上，均在最近的 `.ds-message` 处停止，避免跨消息误取；标题栏选择器为 `div[class*="_5ab5d64"]`，文本匹配 `已思考|正在思考|思考中|Thinking|Thought`。
- **折叠执行** `processAllThinkingSections`：`simulateClickThinking` 开（默认）→ 直接 `titleBar.click()`（实测思考中 / 已完成都能收起，收起状态保持到思考结束）；关 → 仅给正文加 `data-ds-script-collapsed` 并由定向样式 `#ds-think-css-mode` 隐藏（不写 inline）。同一条消息的多个思考分片共享标题栏，按标题栏 `Set` 去重，避免点两次（折叠又展开）。
- **用户展开豁免**：capture 点击监听区分脚本点击（`_scriptClickTarget`）与用户点击。用户在折叠态点击 → 在 `.ds-message` 上写 `data-ds-user-think-expanded="true"`，本次页面生命周期内自动扫描跳过该消息；用户再次点击收起时撤销豁免。CSS 模式下用户点击被拦截并直接显示正文，避免 DeepSeek 把「本已展开、只是视觉隐藏」的思考切到折叠。
- **增量与清理**。由 `features/thinking/index.js` 按模式分流。兼容模式通过 `queueThought` 合并变更，预览与标题模式由 `preview.js` 接收记录。切换模式或销毁时清理旧的监听、标记与样式。
- **已知边界**：原生点击折叠后正文节点被卸载，「导出思考过程」需要在页面上先手动展开该条（导出弹窗已有提示）。关闭总开关不会自动展开已经由原生折叠的区域，但不会再自动折叠，用户点击标题即可展开。另外，向上滚动加载更早消息时官网虚拟列表自身会出现内容弹性跳动（实测关闭折叠后同样存在，幅度未见放大），**目前暂时没有办法解决**；面板已在「自动折叠思考区域」下方标注提示。

### 5.5 对话文件夹管理（folderUnit）

源码位于 `src/features/folder/`。`index.js` 组装各模块，注册生命周期并负责启停。

| 文件 | 职责 |
| --- | --- |
| `store.js` | 读取和校验分组数据，处理增删改、归档、折叠和损坏数据保护 |
| `sidebar.js` | 查找原生会话与置顶组，更新标签、归档可见性和多选状态 |
| `tree.js` | 挂载面板，渲染文件夹树，处理操作与标题提示 |
| `pin.js` | 保存置顶折叠态，绑定点击并还原原生节点 |
| `menu.js` | 注入移动菜单，管理浮层、定时器和事件监听 |
| `theme.js` | 按需注入和移除样式，管理颜色与主题变量 |
| `scheduler.js` | 筛选 DOM 变更，合并刷新，同一批次复用会话链接 |

- **总开关**：控制面板开关 → `saveSetting` → `onSettingsChange` → `folderUnit.on()/off()`；子开关「置顶分组可折叠」的置灰态由面板 `refreshPanelDeps()` 即时重算，**不再关闭并重开面板**（那会把导航打回第一页并打断输入焦点）。
- **子开关**：`pinGroupCollapsible`（存储键 `deepseek_pin_group_collapsible`，默认 false）控制「置顶分组可折叠」能力；设置面板该行在总开关未开时置灰不可点。切换即时生效 → `folderUnit.setPinCollapsible(bool)`：开启则 `bindPinClick()` + `applyPinCollapse()`，关闭则 `resetPinCollapseUi()`。
- **on**：注入主题 CSS 变量（优先读取页面 data-mode）→ **若子开关开启**则绑定「置顶」折叠点击（`bindPinClick`）→ `ensurePanel`（面板插入「置顶」**分组容器**之后、整体随原生会话历史滚动；无置顶分组时兜底插列表最顶并临时补 22px 让开悬浮「多选」按钮）→ `renderFolders` + `refreshTags` + `injectMenus` + 归档隐藏已收会话（`syncArchiveVisibility`，置顶分组内的行豁免）。
- **面板锚点稳态判据（v4.9.2 修正）**：`ensurePanel` 的早退条件是**直接核对锚点**——有「置顶」分组时要求 `panel.previousElementSibling === pg`，无分组时要求 `panel === sc.firstChild`；不满足则走重挂迁移。旧判据「不在 pg 内即稳态」语义过宽，会让早期竞态被兜底挂到最顶的面板**永久卡在错误位置**。重挂逻辑带幂等保护（位置/`paddingTop` 确需变更时才动 DOM），避免无意义 mutation 触发 observer→schedule 自激循环。
- **数据模型**：`{folders, links(sid→fid), expanded, collapsed}`；改动路径 `…→ saveData() → renderFolders()/resyncFolders()`。
- **交互**：面板头点击整体折叠（`collapsed` 隐藏列表与「＋新建」）；树形就地展开；内嵌会话行点击跳官方会话（当前会话高亮，带自绘悬停 tooltip）；每行「移出」。
- **级联浮层**：⋯ 菜单注入「移动到文件夹」→ 悬停开 `#dsFolderPop`（列出文件夹 / ＋新建 / 移出）；**伪悬停门控**——用 `pointermove`/capture click 时间戳（`lastMenuOpenAt`/`lastRealMoveAt`）避免"点 ⋯ 时菜单项正好在指针下"误弹次级菜单；关闭只移除自己浮层，不藏官方 `.ds-floating-container`。
- **「置顶」分组折叠**（受子开关 `pinGroupCollapsible` 控制）：`findPinnedGroup` 定位原生「置顶」分组容器（缓存 `pinnedGroupEl`，`isConnected` 失效即重算；判据 = 容器内含 innerText 为「置顶」的 sticky 头）→ `findPinHeader` 取其中标题 → `applyPinCollapse` 加稳定类 `ds-pin-head` / 折叠类 `dsPinCollapsed`，并隐藏容器内除标题外的兄弟（被藏节点标 `data-ds-pin-hidden`，展开时只还原自己藏过的）；点击走 document 级捕获事件委托（不依赖官网 hash 类名），折叠态每轮 `schedule` 重放（抗 React 重建，仅子开关开启时）；状态存 `deepseek_pin_group_collapsed`，多选态下不响应。箭头经伪元素 `mask` 绘制（基础图形 = 下向 chevron `M3.5 6 8 10.5 12.5 6`），折叠态加 `dsPinCollapsed` 时 `rotate(-90deg)` 转为朝右——与「文件夹」头 `dsHeadCaret` 的图形、旋转角完全一致，语义统一为**展开 = ⌄、折叠 = ›**。
- **多选互斥**：`syncSelectModeLock` 检测列表根内 `.ds-checkbox`（普通态 0 / 原生多选态 >0，为多选专属标记）→ 面板加 `dsSelectModeHidden`（`display:none`）整区隐藏，退出多选自动恢复。
- **off（整体清理）**：`resetPinCollapseUi`（**无条件**解绑折叠点击 + 还原被折叠隐藏的原生节点与注入类名）、还原被归档隐藏的原生会话行、移除面板/标签/注入菜单项/临时样式/CSS 变量/自绘 tooltip；数据保留，再次开启可恢复。
- **路由**：调度器在会话切换、重新挂载或树数据变化时重绘。仅菜单变化时保留原树节点。

### 5.6 发送快捷键（Ctrl+Enter）

输入法组字期间不拦截 Enter，避免确认候选词时误发。

`document` capture `keydown`（`ctrlEnterEnabled` && 目标为 `TEXTAREA` && Enter）：

- `Ctrl/Cmd+Enter` 先拦截，再派发无修饰键的 Enter。通过 `forwarded` 引用识别自身派发的事件。
- 纯 `Enter`（无修饰、非 Shift）→ `stopPropagation`（改为换行、不再发送）；
- `Shift+Enter` → 不拦截（保持原生换行）。

### 5.6.1 后台回复完成提醒

`reply-reminder.js` 观察生成状态变化，默认关闭。回复完成时仅在后台标签页发固定文案，不传标题或正文。脚本调用 `GM_notification`，扩展从工具栏菜单按需申请 `notifications` 权限，由 `extension/notifications.js` 发送。

### 5.7 对话导出（`mdExportUnit` 子闭包，v5.0.0 新增 / v5.2.0 增 JSON）

源码位于 `src/features/markdown/`，由 `index.js` 组装各模块并注册生命周期。

| 文件 | 职责 |
| --- | --- |
| `common.js` | 页面选择器、导出标记、样式类名和 DOM 工具 |
| `content.js`、`converter.js` | 识别消息、规范化快照内容、按规则转换为 Markdown |
| `records.js` | 稳定键、消息快照、顺序、虚拟列表扫描和代码视图切换 |
| `templates.js`、`preview.js` | 模板清单、正文装饰和卡片预览 |
| `selection.js`、`dialog.js` | 勾选与会话守卫、格式选择、模板确认和偏好保存 |
| `formats.js` | 构建 Markdown 与 JSON、生成文件名、触发下载 |

自包含闭包，**不引入任何第三方 Markdown 库**。总链路：**勾选 → 弹窗选格式 →（Markdown：内容模板）→ 转换 → 下载**。
两种产物共用同一条提取与转换管线：Markdown 拼成一份文档，JSON 装成「一条消息一条记录」的结构。

菜单和面板均通过 `onConversationExport` 进入。菜单保留当前勾选，面板先检查开关并关闭遮罩，再请求重新选择。清除偏好走独立事件，恢复默认另外退出选择。

#### 5.7.1 稳定键与来源快照（长对话能导全的根基）

DeepSeek 用虚拟列表渲染，**只渲染可视窗口内的消息，滚过去即被 React 卸载**。因此：

- **稳定键** `stableKeyOf(el)`：优先 `closest('[data-virtual-list-item-key]')` 的属性值 → `vk:<n>`；回退 `ix:<DOM 序号>`。
- **来源快照** `sourceCache: Map<key, {key, role, src}>`，`src` 存**原始素材**
  （assistant → `{reasoningHTML, answerHTML}`；user → `{questionHTML}`），**与导出选项解耦**——
  「导出思考过程」等开关在导出时才生效，不污染快照。
- `rememberMessages()` 每次都重取**当前可见**消息（保证流式内容最新），已滚过的保留旧快照。

#### 5.7.2 全对话扫描 `scanAll()`

1. `findScrollContainer()`：**从 `.ds-virtual-list-items` 沿祖先链向上**找第一个
   `overflowY ∈ {auto, scroll}` 且 `scrollHeight > clientHeight + 4` 的元素；找不到回退 `document.scrollingElement`。
   ⚠ 不可全页扫 `.ds-scroll-area` 取首个可滚动者——实测该类元素 30+ 个，首个命中的装饰容器
   `.ds-scroll-area__gutters` **不含任何消息**，会导致扫描静默失败。
2. 记下原 `scrollTop`；`orderList` 清空重建；显示右上角提示条（`.ds-md-notice`）；
3. 从 0 起以 `step = max(240, ⌊0.45 × clientHeight⌋)` 逐步下滚，每步 `captureAt()`：
   设 `scrollTop` → `waitWindowStable()`（连续两次「窗口签名」一致，上限 24 次 rAF）→
   必要时 `ensureCodeView()`（图表 Tab 切回代码视图）→ `rememberMessages()`；
4. 到底后再冲 3 次底部；把缓存里未入顺序表的键补到末尾；
5. `finally`：恢复原 `scrollTop` → 再等稳定 → 刷新可见消息 → 隐藏提示条。

触发时机：点「全选 / 全选提问 / 全选AI回答」时 `ensureScanned()`；点「导出选中」前再兜一次。
非虚拟化对话（无 `.ds-virtual-list-items`）直接标记完成，不做滚动。

#### 5.7.3 勾选态

- 控制条 `.ds-md-controls`：**通栏贴底 + 毛玻璃**（`backdrop-filter: saturate(180%) blur(4px)` + `border-top`），
  按钮为「全选 / 全选提问 / 全选AI回答 / 导出选中 (n) / 取消」；提示文字绝对定位在「取消」**右侧**
  （未选中红字、有选中灰字）。
- 选择状态存 `selectedKeys: Set<string>`（**键**，不是元素引用）→ 滚出视野不丢选中。
- 复选框 `.ds-md-checkbox`（20×20 / 2px 边框 / 圆角 8）注入到 `.ds-message`；挂载前若
  `getComputedStyle(el).position === 'static'` 先补 `relative`（否则 absolute 复选框会飞到页面左上角）。
- 高亮目标：用户消息 → `resolveUserRoot()`（`.ds-collapsible-text`）；AI 消息 → `.ds-message` 自身。
- 扫描期间 `body.ds-md-selection-scanning` 隐藏全部复选框，控制条按钮禁用。
- `Esc` 退出（捕获阶段；模态框打开时让位给模态框）。

#### 5.7.4 格式卡与弹窗两步

- 第 1 步「选择导出内容」：两张格式卡（Markdown / JSON，`data-format` 区分）+「导出思考过程」（自绘 44×24 胶囊，默认开）；
- **Markdown** → 第 2 步「选择内容模板」：模板卡两列网格，上半为 **132px 缩微预览**（底部 28px 渐隐），
  下半为名称 + 描述；页面切换时分别加 `step-slide-in` / `step-slide-back` 动画。
- **JSON** → 无模板层，点格式卡即 `finishJson()` 就地导出（不进步 2、不写偏好）。
- 模板清单由选中内容决定：`hasUser && !hasAi` → 问题清单类，否则问答类；两者都前置「原样输出」。
- 「记住我的选择」仅在**第 2 步**出现；勾选后落库到 `deepseek_md_export_prefs`，下次**预填**（不跳过步骤）。
  JSON 路径**不落库**：该开关在步 1 是隐藏的，此时写入等于让用户看不见的控件改写记忆。

#### 5.7.5 内容模板装饰

9 套装饰器，产出的仍是**语义 DOM**（`h1/p/blockquote/strong`），直接喂给转换引擎：

| 模板 | 用户消息侧 | AI 消息侧 |
|---|---|---|
| `plain` | 不动 | 不动 |
| `conversation` | 折叠为单段 + `**提问：**` | `**回答：**` |
| `structured` | `# n、<摘要≤15字>`；超长补「问题详情：」(灰) | `**回答（Answer）：**` + 标题降级 |
| `knowledgeDoc` | `# n. <摘要≤60字>` | 标题降级 |
| `rolePlay` | 折叠 + `**我说：**` | `**DeepSeek说：**` |
| `qStructured` | `# n、摘要` + 问题详情 | — |
| `qOutline` | `## n. 摘要` | — |
| `qCards` | `# Qn：` + `> 问题` | — |
| `qPlainText` | `n. 全文` | — |

要点：① 取问题文本分两个函数——`fullText()` **保留换行**（供 `<br>` 分节），`oneLine()` 压空白
（供摘要与长度判断）；② 标题降级**仅当答案体内存在 `<h1>`** 时才把所有 h1–h5 各降一级。

#### 5.7.6 转换引擎（13 条规则，顺序敏感）

`code-block → inline-code → math → table → heading → hr → blockquote → list → paragraph → link → image → strong → emphasis`

- **代码块**：围栏自适应 `max(3, 内容最长反引号串 + 1)`，语言写在开围栏同一行；
- **行内代码**：前后含空格时补空格包裹（CommonMark 规定）；
- **公式**：`KaTeX` 的 `annotation[encoding="application/x-tex"]` → `data-ds-md-tex` → 行内 `$…$` / 块级 `$$\n…\n$$`；
- **表格**：表头取首个含 `th` 的行，按最大列数补空对齐，单元格内 `|` 转义、换行折为空格；
- **列表**：每层缩进 2 空格，续行缩进 = 缩进 + marker 长度 + 1；`li` 首行若是嵌套标记则本层 marker 独占一行；
- **文本节点**：**含换行且 trim 后为空则丢弃**（否则 HTML 排版换行会污染输出）；
- **剪枝**：`wrapFromSource()` 只保留「思考体 + 答案体」，其余装饰层一律丢弃——比逐个枚举待删选择器稳健得多。

`normalizeContent()` 六步（各步独立 try/catch）：表格壳脱壳 → 数学 → 代码块 → 列表 → 纯文本 div→`<p>` → 噪音清理
（引用角标按**样式特征** `position:absolute` / `opacity:0` 判定，须先于删 svg 执行）。

#### 5.7.7 下载与文件名

`buildFilename(ext)` 两种格式共用（`ext` = `md` / `json`）：
兜底名 `DeepSeek对话` → 追加 `-YYYY-MM-DD-HH-mm`（`mdExportAppendDate`，默认开）→
`\s+`→`_`、`[<>:"/\\|?*]`→`_` → 截断 50 字（时间戳先占位，标题让出空间）。Blob 类型由 `download(text, filename, mime)` 传入：
Markdown `text/markdown;charset=utf-8`、JSON `application/json;charset=utf-8`（**均不写 BOM**）。

#### 5.7.8 JSON 导出（v5.2.0）

`buildJson({ includeReasoning, selectedKeys })` → `{ ok, text, count, pending, reasoningFound }`。

```json
{ "schema": "deepseektool.export.v1", "contentFormat": "markdown",
  "title": "…", "url": "…", "exportedAt": "<ISO 时间>", "messageCount": 2,
  "messages": [ { "index": 0, "role": "user", "content": "…" },
                { "index": 1, "role": "assistant", "content": "…", "reasoning": "…" } ] }
```

- `content`：`wrapFromSource(role, src, { includeReasoning: false })` → `toMarkdown()`，与 Markdown 导出的正文同源；
- `reasoning`：仅当 `role === 'assistant'`、开关打开且转换后非空时写入（`reasoningMarkdown(src)` 复用
  `normalizeContent` + 转换器，但**不包 `blockquote`**，故不带 `>` 前缀）；空串不写键；
- 序列化 `JSON.stringify(payload, null, 2) + '\n'`；`index` 为输出顺序号（跳过的空消息不占号）；
- `reasoningFound` 以「真的取到 reasoning 文本」计（Markdown 侧以 `src.reasoningHTML` 是否存在计，更宽松）。

### 5.8 代码块导出为图片（`codeImageUnit` 子闭包，v5.1.0 新增）

源码位于 `src/features/code-export/`，由 `index.js` 组装。保持原有依赖与权限，所有清洗操作只作用于副本。

| 文件 | 职责 |
| --- | --- |
| `source.js` | 提取语言、克隆代码、移除折叠样式和工具栏 |
| `theme.js` | 背景预设、主题色板、页面高亮色采集与样式生成 |
| `preferences.js` | 合并默认值和历史偏好，通过配置入口保存 |
| `render.js` | 构建预览和 PNG 共用的卡片，在离屏 iframe 内渲染画布 |
| `preview.js` | 更新 Shadow DOM、缩放预览、取消延迟任务 |
| `controls.js`、`dialog.js` | 创建选项、管理弹窗与导出按钮状态 |
| `output.js` | PNG 编码、文件命名、下载与复制 |
总链路：**克隆代码块 → 清洗 → 离屏自建样式重排 → `html2canvas` 渲染 → Blob**（沿用表格导出的「克隆 + 隔离」铁律）。

**按钮生命周期**
- `createCodeExportButton(preEl)` 在点击时分发 `onCodeImageExport`，由 `code-image` 钩子接收原始 `preEl`。
- `applyCodeExportButtons(on)`：开关切换时遍历全部 `pre` 按需增删导出按钮（**只动导出按钮，不碰折叠按钮**）；
- `addFoldButtonToCodeBlock` 内两类按钮**各自判重**（旧写法只判折叠按钮即 `return`，会漏掉导出按钮）；`deduplicateButtons` 与 `reapplyFoldToAllCodeBlocks` 均对 `['.ds-fold-btn', '.ds-code-export-btn']` **成对处理**——只删折叠按钮会让导出按钮残留、且 `append` 到末尾造成两按钮顺序错乱；
- **按钮次序约定「导出 → 折叠」**（导出是主动作）：增量路径**先建导出、后建折叠**；`ensureButtonOrder()` 做幂等归一（顺序已正确时不产生任何 DOM 变更），并由 `processAllExistingCodeBlocks()` 对已处理节点复跑，兜住脚本热更新后残留的旧顺序。

**克隆清洗 `cloneCodeBlockPre(block)`**
`cloneNode(true)` → 移除整条 `.md-code-block-banner-wrap`（语言标签 + 官方按钮 + 自绘按钮）、`.ds-fold-btn` / `.ds-code-export-btn` / `.table-internal-buttons`，剔除装饰 `<svg>`，清 `data-fold-processed` 与折叠态（`style.maxHeight/overflow/display` + `.ds-fold-preview` + `dataset.orig*`）→ **折叠态代码块也能拿到全文**。以上全部只在副本上操作。

**渲染 `renderToCanvas(preEl, opts)`**
- 组装 DOM：`.ds-shot-root`（背景 = `bgCssOf(opts.bg)` + padding）＞ `.ds-shot-card`（`theme.bg` + 可选投影）＞ 可选 `.ds-shot-bar`（macOS 三点）＞ `.ds-shot-body` ＞ 清洗后的 `<pre>`；
- `.ds-shot-card` 需要保留 `position:relative`，以便 html2canvas 在卡片背景之后绘制窗口按钮，避免三色圆点被背景覆盖。
- `buildShot` 返回样式和卡片节点。离屏 iframe 加载完成后直接挂载节点，避免长代码重复解析。加载超时为 2 秒。
- `exportScale` 按画布尺寸限制倍率，`backgroundColor:null` 保留透明背景。渲染结束或失败时在 `finally` 中移除 iframe。

**配色 `resolveTheme(opts)`**
官网高亮是 Prism `token` **class**（无内联色）→ 染色规则由 `buildShotCss(opts, theme, liveColors)` 生成（`.ds-shot-root .token.<type>{color:…!important}`），**色源两路**：
- `harvestTokenColors(root)`：在**原 DOM** 上按 `.token` 类名读计算色 → 「导出底色 == 页面底色」时优先采用（完全还原官网观感，并自动覆盖官网后续新增的 token 类型）。⚠️ **必须早于 `cloneCodeBlockPre`**：克隆体已脱离文档，`getComputedStyle` 一律取不到值。
- `THEME_LIGHT` / `THEME_DARK` 自建色板（Prism 常见类型：comment / keyword / string / attr-name / attr-value / tag / selector / atrule / function / operator / number / constant / property / punctuation …）→ 底色与页面**不一致**时兜底，防明暗串味。

显式设置 `opts.theme` 时采用指定配色，否则根据 `body.dark` 选择。预览与导出都通过 `buildShot` 从原始代码采集颜色。

**行号（CSS counter）**
启用时追加 `.ds-shot-root pre{counter-reset:…}` / `pre > span{counter-increment:…}` / `span::before{content:counter(…)}`——Prism 按行分包，导出强制 `white-space:pre`（**不折行**，卡片按最长行自适应宽度），逻辑行 = 视觉行 1:1，行号天然对齐。（注：官网 `pre` 的计算样式实为 `white-space:pre-wrap`，仅因实测最宽行 829px < 内容宽 858px 才未折行。）

**输出**
- `canvasToBlob` → `downloadBlob(blob, makeFilename(lang))`，文件名 `code-<lang|snippet>-YYYYMMDD-HHmmss.png`；
- `canCopyImage()`（`navigator.clipboard.write` + `ClipboardItem`）预检，不满足则「复制图片」按钮禁用；满足则 `copyBlob`。

**弹窗 `openDialog(preEl)`**
- 8 组控件：背景色板（8 套）/ 窗口样式（macOS 三点 · 无框）/ 代码底色（浅 · 深）/ 内边距 / 字号 / 行高（滑杆）/ 导出倍率（1x·2x·3x）/ 其他（投影 + 行号开关）；
- 预览与最终图片共用 `render.js` 的 `buildShot`。预览放在 Shadow DOM，控件变化由 `preview.refresh()` 延迟 30 ms 合并，再渲染和保存偏好。
- 导出期间禁用操作按钮。关闭弹窗时销毁预览和键盘监听，异步任务返回时检查弹窗身份，避免旧任务关闭新窗口。

### 5.9 统一控制面板（`openControlPanel` + 控件工厂）

`ui/settings/panel.js` 每次打开时根据同一份 `sections` 创建导航和内容。`ui/settings/controls.js` 提供控件，`ui/settings/sync.js` 负责外部变更后的刷新。
分区内容统一包进 `.ds-p-card`。设置项一律由控件工厂产出行式 `.ds-setting-item`：
`createSettingRow`（外壳）/ `createNumberSetting` / `createToggleSetting` / `createSelectSetting`。

**依赖置灰（v5.6.1 重做）**：`createSettingRow` 的第 4 个参数接受
**布尔**（构建时定值）或**函数**（依父开关动态求值）。函数形态登记进 `_panelDepWatchers`，
任何控件变更后由 `refreshPanelDeps()` → `applyDepState(el, off)` 统一重算类名、`aria-disabled`
与控件本体的 `disabled`。**不再**用「关面板 + 延时重开」刷新置灰态（那会打回第一页导航、丢输入焦点）。
面板重建时先清空 `_panelDepWatchers`，否则会持有已移除节点。

**下拉展开方向**：`.ds-p-scroll` 是 `overflow-y:auto`，会整块裁掉向下展开的下拉。
展开时测 `dropdown.offsetHeight` 与滚动区可视底部，下方不足而上方便够 → 加 `drop-up`
（`top:auto; bottom:calc(100% + 6px)`）向上展开。

面板与扩展菜单共享 `--dst-*` 主题变量，对话导出另用 `--ds-md-*`。`tests/panel-theme.mjs` 检查两种配色、变量引用和样式组装。

#### 5.9.1 页面内设置入口（`ensureSettingsFab` / `positionSettingsFab`，v5.8.0）

- **创建**：`init()` 调用 `ensureSettingsFab()`，在 `body` 末尾挂一个 38×38 的 `button#ds-settings-fab.ds-settings-fab`（内联齿轮 SVG，`aria-label="设置"`、`data-tooltip="设置"`）。已存在则跳过，幂等。
- **位置**：CSS 默认 `right: calc(48px + env(safe-area-inset-right, 0px))` / `bottom: calc(25px + env(safe-area-inset-bottom, 0px))`，与常见「设置」FAB 动作同位。
- **避让**。输入框筛选、缓存与容器尺寸监听属于 `core/composer.js`。窗口、可视视口或容器改变尺寸，输入框替换或面板关闭时，按帧合并测量。按钮与输入区相交时移到其上方。
- **显隐**。`ui/launcher.js` 响应面板显隐和输入区尺寸事件。回复提醒直接读取输入区定位结果，即使不加载悬浮按钮也可查找发送状态。

### 5.10 宽屏宽度滑轨（`applyWideScreen` + `WIDE_WIDTH_*`，v5.9.0；三档时代的实现见 v5.7.0）

- **机制**：官网用 `--message-list-max-width` 控制消息列表最大宽度（实测默认 **840px**），
  `.ds-virtual-list-items` 靠 `padding-left/right: calc((100% - var(--message-list-max-width)) / 2)` 居中留白。
  脚本只在 `html.ds-wide-screen` 下把该变量覆盖成 `var(--ds-wide-max-width, 1000px)`，
  具体数值由 `applyWideScreen` 按滑轨设定写进 `html` 的内联 `--ds-wide-max-width`（840–1320px）。
  **不写死像素**，拖动滑轨无需刷新页面。
- **作用域（v5.7.2 明确）**：选择器优先 `[class*="ds-virtual-list-items"]:has(.ds-markdown)`，保留旧的内联 style 子串条件兜底；
  只覆盖**消息列表**。输入区 / 新对话页仍继承 `:root` 的 840px —— 这是设置面板「消息区加宽，宽度可调」的定义边界，不是遗漏。
- **滑轨与拖柄**。`ui/width-handles.js` 支持双侧拖动、Esc 取消与双击关闭。宽度范围 840–1320 px，步长 20，默认 1000。拖到 840 仍保持宽屏开启。
- **生效边界（重要）**：数值是**绝对上限**而非相对增量，
  净增 = `min(可用宽, 设定值) − min(可用宽, 840)`。
  可用宽 ≤ 840 时默认态已无留白可收，滑轨封顶 —— 实测 1102 视口（可用 753）时宽屏净增约 0（测量显示 1px，属取整/滚动条误差），
  1252 视口（可用 991）时 +151。窄窗口下「宽屏无效」是设计使然，不是缺陷。
- **重排**。拖柄预览分发 `preview`，滑轨用 `previewWideWidth(value, false)` 更新样式。两者都不持久化中间值。提交走 `commitWideWidth`，取消则恢复最新配置。`_wideLayoutPx` 标记待重排，实际需要重排时分发 `commit`，由表格模块处理。
- **透视**。`createRangeSetting` 在按住滑轨时给 wrap 加 `.ds-peek-target`、overlay 加 `.ds-peek`，
  遮罩去底色与 `backdrop-filter`，面板/侧栏/主体去背景边框阴影，`.ds-panel` 及 `*` 设 `visibility:hidden` 保留布局
  （不重排，避免指针脱手），目标滑轨及 `*` 强制 `visible`，再用 `box-shadow: 0 0 0 8px` 光晕做不占布局的底。
  复原由 `stopPeek`（清 timer + 摘监听）负责，触发点：`pointerup`（延 90ms，早于 change 且覆盖「按下未拖动无 change」）、
  `pointercancel`、`window blur`、`keyup`、`change`、Esc（立即停）。键盘（Arrow/Home/End/PageUp/PageDown）同样进透视。
- **面板依赖**：「宽屏宽度」滑轨依赖「启用宽屏布局」，关开关即置灰（`refreshPanelDeps` 即时重算，选择器含 `input[type="range"]`）；
  「恢复默认设置」把宽度写回 1000。实机面板：导航「宽屏模式」、副标题「消息区加宽，宽度可调」，
  开关「启用宽屏布局」+ 滑轨「宽屏宽度」（右侧 px 读数），关闭开关后滑轨 `disabled`、`.ds-markdown` 752 且表格进入滚动。

## 6. 典型运行序列

```mermaid
sequenceDiagram
    participant UI as 面板或拖柄
    participant S as core/sync.js
    participant G as GM 存储接口
    participant R as runtime
    participant F as 功能模块
    UI->>S: saveSetting 或 saveSettings
    loop 按输入顺序逐项处理
        S->>G: 写入规范化值
        alt 同步返回
            S->>S: 更新内存并记录键
        else 同步抛错
            S->>R: 通知已保存项并请求面板刷新
            S->>UI: 存储错误事件，停止后续写入
        end
    end
    opt 整批成功且有提交项
        S->>R: onSettingsChange
        R->>F: 按关注键应用
        opt 恢复默认
            S->>R: onSettingsReset
        end
    end
    opt 扩展收到其他标签的变更
        G->>S: ds-storage-changed
        S->>S: 重读相关键
        S->>R: onSettingsChange 和 onExternalSettingsChange
    end
```

同步失败不会回滚此前已写入的键。扩展的同步返回只表示本页缓存已更新。异步持久化失败时，`extension/src/gm-shim.js` 处理错误和存储重读，详见 [扩展说明](extension/README.md)。

### 6.1 对话导出（`mdExportUnit`，v5.0.0 / JSON 于 v5.2.0）

```mermaid
sequenceDiagram
    participant U as 用户
    participant E as mdExportUnit
    participant P as DeepSeek 页面（虚拟列表）
    participant C as sourceCache（内存）

    U->>E: onConversationExport，菜单保留勾选，面板重新选择
    E->>P: 注入复选框 + 控制条，body 加 ds-md-selection-active
    Note over E,C: 仅开始新选择时清空上一轮记录与勾选
    E->>C: rememberMessages() 快照当前可见消息（键 = vk:<虚拟列表项键>）

    U->>E: 点「全选」→ ensureScanned()
    alt 对话被虚拟化且尚未扫描
        E->>P: 显示右上角提示条
        loop 从顶部按 step 逐步滚到底
            E->>P: 设 scrollTop → 等窗口签名稳定
            E->>P: 图表 Tab 存在则切回代码视图（click + 6×30ms 轮询）
            E->>C: rememberMessages() 就地快照本窗口消息
        end
        E->>P: 恢复原 scrollTop、隐藏提示条
    end
    E->>U: 更新「导出选中 (n)」（n 为键数量，含窗口外）

    U->>E: 点「导出选中」→ 弹窗第 1 步
    E->>U: 「选择导出内容」（Markdown / JSON 两张格式卡 + 导出思考过程）
    alt 选 Markdown
        U->>E: 点 Markdown 卡 → 第 2 步「选择内容模板」
        E->>C: extractPreview() 取最多 2 组问答渲染 132px 缩微预览
        U->>E: 点模板卡 → finish()
    else 选 JSON（无模板层）
        U->>E: 点 JSON 卡 → finishJson()
    end
    E->>E: 快照 selectedKeys → 关弹窗 → 退出勾选态（必须先快照，stopSelection 会清空）
    alt Markdown
        E->>E: buildMarkdown()：逐键取源 → 模板装饰 → 13 条规则转换 → --- 连接
        E->>P: Blob(text/markdown) → <a download> → 文件名按 FilenameGenerator 规则
    else JSON
        E->>E: buildJson()：逐键取源 → 转换 → { index, role, content, reasoning? } 组装
        E->>P: Blob(application/json) → <a download> → 文件名按 FilenameGenerator 规则
    end
    E->>U: toast 回显生效选项（含思考过程 / 模板 / 窗口外提示）
```

### 6.2 代码块导出为图片（`codeImageUnit`，v5.1.0）

```mermaid
sequenceDiagram
    participant U as 用户
    participant N as 主闭包（导出按钮）
    participant C as codeImageUnit
    participant I as 离屏 iframe

    U->>N: 点击代码块右上角「导出」
    N->>C: runtime.dispatch → onCodeImageExport(preEl)
    C->>C: closeDialog → extractLang → opts = DEFAULT_OPTS ⊕ loadPrefs()
    C->>U: 弹出样式窗 + Shadow DOM 预览（首次自动跟随页面明暗）
    U->>C: 调任一控件 → 改 opts
    C->>C: 30ms 防抖 refresh → renderPreview + savePrefs
    U->>C: 点「下载 PNG」或「复制图片」
    C->>C: buildShot 采集高亮色、克隆清洗并组装卡片
    C->>I: 加载空白 iframe
    I->>C: iframe.onload
    C->>I: 挂载自建 CSS 和卡片，调用 html2canvas
    C->>U: canvasToBlob → downloadBlob(makeFilename) / copyBlob
    C->>C: closeDialog
```
