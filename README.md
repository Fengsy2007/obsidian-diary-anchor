# 日记阅读锚点（Diary Reading Anchors）— Obsidian 长文本阅读定位助手

[![CI](https://github.com/Fengsy2007/obsidian-diary-anchor/actions/workflows/ci.yml/badge.svg)](https://github.com/Fengsy2007/obsidian-diary-anchor/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![GitHub release](https://img.shields.io/github/v/release/Fengsy2007/obsidian-diary-anchor)](https://github.com/Fengsy2007/obsidian-diary-anchor/releases)

> **English:** A lightweight Obsidian desktop plugin built for **long-form reading** — journals, development and research reports, long-term logs, technical docs and more. It keeps named reading anchors in any Markdown note so you always resume exactly where you left off. See [README.en.md](README.en.md).

一个轻量的 Obsidian 桌面端插件，专为**长文本阅读**设计：为每一篇笔记保存多个「阅读锚点」，重新打开时按锚点数量自动选择最合适的定位方式——**0 个锚点恢复上次阅读位置，1 个锚点自动跳转，2 个及以上锚点在右侧栏手动选择**。长文不必每次从头翻找，接着上次的位置或你标记的段落继续读。

**适用场景**（任何"篇幅长、分多次读、想准确回到某处"的 Markdown 笔记）：

- **日记 / 随笔**：接着上次的段落继续写、继续读。
- **代码开发报告 / 技术研究报告**：在关键章节做标记，下次直接跳回正在看的实现或结论。
- **长期记录**：项目日志、实验记录、读书笔记、健康或习惯追踪，长期累积后仍能快速回到上次位置。
- **技术文档 / 手册**、**长篇小说 / 论文**：多处标注，随点随跳。

> 说明：插件显示名为 `Diary Reading Anchors`（早期叫「日记锚点」），仓库与命令 ID 沿用 `diary-anchor` 以保持兼容；它并不限于日记，适用于仓库中的**任意 Markdown 笔记**。

- 完全本地、离线运行，不需要数据库、服务器、账号或联网；不发送任何遥测数据。
- 只读写插件自己的 `data.json`，**从不修改笔记的 Markdown 正文**。
- 仅支持 Windows / macOS / Linux 桌面版 Obsidian（`isDesktopOnly: true`），不面向移动端。
- 仓库地址：<https://github.com/Fengsy2007/obsidian-diary-anchor>；安装文件请从 [Releases](https://github.com/Fengsy2007/obsidian-diary-anchor/releases) 下载。

---

## 一、功能一览

| 功能 | 入口 |
|---|---|
| 在光标所在段落创建锚点 | 命令面板「添加日记锚点」；编辑区右键菜单「添加日记锚点」 |
| 在阅读模式当前位置创建锚点 | 命令面板「添加日记锚点」（取视口顶部第一个可见段落） |
| 自定义锚点名称 | 创建时弹窗预填段落开头文字，可修改；留空则用自动名称 |
| 查看当前笔记的锚点 | **底部状态栏「🔖 锚点 N」**（点击打开，再点收起）、左侧丝带书签图标（同样可开/关），或命令「打开锚点侧栏」 |
| 跳转到锚点 | 点击侧栏中的锚点条目（也可聚焦后按 Enter / 空格） |
| 重命名锚点 | 侧栏条目悬停后的铅笔按钮，或右键 →「重命名」 |
| 删除锚点 | 侧栏条目悬停后的垃圾桶按钮，或右键 →「删除锚点」（带确认弹窗） |
| 自动记忆阅读位置 | 无需操作，滚动停止后自动记录；切换文件、窗口失焦、关闭 Obsidian 时立即保存 |

### 三种恢复模式（严格互斥）

「打开笔记」指在该标签页中真正切换到一个文件（例如从文件列表点击、快速切换、重新打开）。切换标签页焦点、切换编辑/阅读视图、点击已打开的标签页、通过标题/块链接或搜索结果跳转，都**不算**打开，不会触发自动滚动。

| 当前笔记的锚点数 | 打开时的行为 |
|---|---|
| **2 个及以上**（模式一） | **不自动滚动**；自动打开并刷新右侧锚点菜单，列出这篇笔记的全部锚点，等你自己点选 |
| **恰好 1 个**（模式三） | 自动跳转到该锚点；若锚点因原文大幅修改而无法定位，会提示并退回上次阅读位置 |
| **0 个**（模式二） | 自动恢复上次阅读位置；第一次打开（没有记录）时不跳转；恢复时优先按语义段落定位，找不到再按滚动行号/比例/像素兜底 |

补充说明：

- 手动锚点优先于普通阅读位置：只要有锚点（1 个或以上），就不会执行模式二的自动恢复。
- 即使有锚点，普通阅读位置仍然在后台记录（但你每次滚动都会被新的定位覆盖），它只在「0 个锚点」或「唯一锚点失效」时作为降级方案使用。
- 在编辑模式中新增/删除锚点不会立刻把视图拉走，模式判定只发生在打开笔记的那一刻；侧栏列表会即时刷新。

---

## 二、Windows 10 / 11 安装教程

### 1. 获取安装文件（GitHub Releases）

普通使用者请从本仓库的 [Releases 页面](https://github.com/Fengsy2007/obsidian-diary-anchor/releases) 下载最新版附带的三个文件：

```text
main.js
manifest.json
styles.css
```

把这三个文件放进同一个新建文件夹，文件夹命名为 `diary-anchor`。也可以下载附带的压缩包后解压，效果相同。

> 源码仓库不包含编译产物（`main.js` 和 `dist/` 在 `.gitignore` 中），所以直接下载仓库 ZIP 是装不了插件的，必须从 Releases 下载安装文件。如果你是开发者，克隆仓库后执行 `npm install && npm run package` 会在 `dist\diary-anchor\` 生成同样的文件。

### 2. 找到你的 Obsidian 仓库（Vault）文件夹

任选一种方式：

- 打开 Obsidian，左下角点击当前仓库名称 →「管理仓库」→ 在仓库列表右侧点「…」→「打开仓库文件夹」；或
- 直接在资源管理器中打开你平时存放日记的文件夹（如果打开 Obsidian 时选的是本地文件夹，那就是它）。

> `.obsidian` 是隐藏文件夹。在资源管理器中点「查看 → 显示 → 隐藏的项目」即可看到。首次使用第三方插件前如果没有 `.obsidian` 文件夹，请先完成第 4 步启用一次插件设置，它会自动生成。

### 3. 复制插件文件夹

1. 打开 `<你的仓库>\.obsidian\`，如果不存在 `plugins` 文件夹就新建一个。
2. 把整个 `diary-anchor` 文件夹复制进去，最终路径应为：

```
<你的仓库>\.obsidian\plugins\diary-anchor\main.js
<你的仓库>\.obsidian\plugins\diary-anchor\manifest.json
<你的仓库>\.obsidian\plugins\diary-anchor\styles.css
```

⚠️ 常见错误：复制后变成 `plugins\diary-anchor\diary-anchor\main.js`（多套了一层文件夹）。`manifest.json` 必须直接位于 `plugins\diary-anchor\` 下。

Obsidian 运行中的话，复制完请完全退出并重新打开。

### 4. 在 Obsidian 中启用

1. 打开 Obsidian → 左下角齿轮「设置」→ 左侧「第三方插件」。
2. 如果看到「安全模式 / 受限模式」，点击关闭（仅当你信任本插件时）。
3. 在「已安装插件」列表里找到 **日记锚点**，打开右侧开关。
4. 左侧功能栏（丝带）出现书签图标，窗口底部状态栏出现 **「锚点 N」**（N 为当前日记的锚点数，0 时也显示），表示插件已加载。

如果列表里没有显示：点插件页右上角的刷新图标，或重启 Obsidian；仍不显示请检查第 3 步的路径和 `manifest.json` 是否完好。

> 如果之前已经启用过本插件且已打开 Obsidian，覆盖文件后需要**完全退出并重新打开 Obsidian**（或在「第三方插件」里关闭再打开本插件开关），新版代码才会生效。

### 5. 更新与卸载

- **更新**：退出 Obsidian，用新的 `main.js`、`manifest.json`、`styles.css` 覆盖旧文件，重新打开 Obsidian。
- **卸载**：设置 → 第三方插件 → 关闭开关 → 删除 `.obsidian\plugins\diary-anchor\` 文件夹即可。如需清理数据，同时删除其中的 `data.json`。

---

## 三、使用说明

### 添加锚点

1. 在**编辑模式**（实时预览或源码）把光标放到想记住的段落中，然后：
   - 按 `Ctrl+P` 打开命令面板，输入并执行 **「添加日记锚点」**；或
   - 在编辑区右键 → **「添加日记锚点」**。
2. 在**阅读模式**下执行命令面板的 **「添加日记锚点」**，插件会取当前视口顶部第一个可见段落作为锚点位置。
3. 弹窗中会预填「段落开头前 12 个字符」（去掉 Markdown 标记）作为名称，你可以改成更容易辨认的名字，点「创建」；名称留空或只输入空格时，使用预填的自动名称（过短或为空时退回「锚点 N」）。
4. 成功后底部会提示「已添加锚点"xxx"。点击底部状态栏"锚点"或左侧书签图标可打开锚点列表。」

锚点会记住该段落的**可见文本、前后文、所属标题路径**以及当时的行号/字偏移；之后即使你在文档上方插入、删除段落，或者把段落整体移动到别处，它仍然可以重新找到这段内容。

### 右侧锚点侧栏

- 打开方式（任选其一）：
  - 点击窗口**底部状态栏**的 **「锚点 N」**（书签图标 + 当前日记锚点数，始终可见，鼠标悬停会高亮）：锚点侧栏可见时点击会收起右侧栏，再次点击会重新打开；
  - 点击左侧丝带栏的书签图标（提示文字为「日记锚点：打开 / 收起锚点列表」）：与状态栏相同，点击一次打开、再点一次收起；
  - 命令面板执行 **「打开锚点侧栏」**：始终打开（不收起）。
  侧栏会停靠在右侧栏并自动展开。
- 侧栏只显示**当前日记**的锚点，切换文件或切换标签页时自动刷新；鼠标悬停在条目上会显示重命名/删除按钮。
- 每个条目显示：锚点名称、段落摘要（最多 2 行）、异常时的「已失效」标记；按下时按文档先后顺序排列。
- 点击条目立即跳转；条目支持键盘聚焦（Tab），按 Enter 或空格跳转。
- 右键条目：重命名 / 删除锚点；删除会弹出确认框，并提示不会修改日记正文。
- 当当前日记只有一个锚点时，侧栏会显示提示「当前只有一个锚点，打开日记时会自动跳转到它。」

### 跳转行为

- 跳转时目标段落会落在视口上方约 1/4 处（不小于 48px、不大于 160px），上下留出阅读上下文。
- 每次跳转都会用当前正文重新核对锚点文本：完全匹配时更新锚点内部缓存的行号/偏移；轻微改写时会模糊匹配并把锚点更新到新位置；若相似度不足则**不猜测位置**，提示「无法定位锚点…」，并在侧栏标记「已失效」。
- 在侧栏点击一个当前没有打开的日记的锚点时，会先打开该日记再跳转。

---

## 四、数据存储与备份

- 位置：`<你的仓库>\.obsidian\plugins\diary-anchor\data.json`（首次有数据需要保存时自动创建）。
- 内容：每篇日记的锚点列表（名称、摘要、定位器、最近解析缓存）以及每种视图模式（`source` 编辑 / `preview` 阅读）的最近阅读位置。
- 数据结构版本：当前 `dataVersion` 为 **2**。阅读位置以 Obsidian 的「文档行号」为主单位保存（`lineScroll` 为视口顶部的 0 基行号，可带小数；`blockDelta` 为视口顶部在所在段落起始行下方的行偏移；`top` 为语义定位器）；像素滚动 `scroll` 与滚动比例 `ratio` 仅作为兜底。
- 自动迁移：旧版（`version: 1`）的 `data.json` 在插件加载时自动升级为版本 2，锚点数据原样保留。旧版记录的 `scroll` 在 Obsidian 1.13+ 中实际上已经是行号，迁移时直接作为 `lineScroll` 使用，`blockDelta`、像素字段与比例清零，不会因为单位错配而跳错位置。
- 写入策略：滚动时只在内存中更新并做 300ms 防抖，磁盘写入约 1.5 秒合并一次；恢复滚动期间不会把中间状态写回；写入串行化，失败会保留脏标记等待下次重试。
- 文件或文件夹在 Obsidian 内**重命名/移动/删除**时，插件会自动迁移或清理对应记录（避免改错其他文件的数据）。
- 备份：直接复制 `data.json` 即可。若要手工编辑，请确保 Obsidian 已关闭；损坏或格式不合法的条目在加载时会被自动丢弃而不是导致插件报错。

---

## 五、工作原理（简述）

1. **打开拦截**：插件包装 `WorkspaceLeaf.prototype.setViewState`，只在「该标签页正在切换到另一个 Markdown 文件且不是显式跳转（无 `subpath` / `line` / `match` / `cursor` / `scroll` 等）」时介入，为每次打开分配令牌，旧令牌的异步任务自动作废。打开完成后等待视图真正具备可滚动布局（最多重试 6 次 × 200ms）；若标签页在后台或尚未布局，则记住这次打开，等它第一次被激活并完成布局后再判定。
2. **启动补判定**：Obsidian 启动恢复工作区时，标签页可能在插件加载前就已经打开，不经过 `setViewState`。因此 `onLayoutReady` 后会延时 350ms 对当前活动日记补做一次完全相同的三模式判定（`handleStartupLeaf`），保证「重启 Obsidian 后打开带锚点的日记自动跳转 / 无锚点自动回到上次位置」同样生效。
3. **模式判定**：`decideOpenMode(锚点数)` 严格映射到「菜单 / 单锚点 / 阅读位置」三种模式。
4. **模式二**：打开前往临时状态里预注入记录的 `lineScroll`（仅当 > 0）并暂时隐藏内容避免闪烁；打开后等待布局稳定，解析语义定位器：文本仍在原处则用 `lineScroll` 精确恢复；内容被移动或轻微改写则跳到 `block.startLine + blockDelta`；行号滚动不可用时才用记录的像素值或滚动比例兜底。整个过程带滚动抑制，避免把恢复动作误记为新的阅读位置。
5. **模式一**：不注入滚动、不遮罩，仅打开右侧锚点栏。
6. **模式三**：复用与侧栏点击相同的锚点解析 + 跳转流程，只是失败时额外尝试恢复阅读位置。
7. **行号滚动（核心）**：Obsidian 1.13+ 的 `MarkdownView.currentMode.getScroll()` / `applyScroll(line)` 使用的单位是**文档行号（0 基，可带小数）**，而不是像素；编辑模式（实时预览/源码共用）与阅读模式都提供这两个方法。插件所有滚动记录与跳转都以行号空间为准，不再直接把 `scrollTop` 像素值与行号混用。
   - **阅读模式是虚拟化渲染**：`.markdown-preview-section` 只挂载视口附近的几个区块，且区块元素没有 `data-line`，因此不能再用「查 DOM 区块 → 算像素」。阅读模式的 `applyScroll(line)` 在渲染器仍持有旧文档或区块尚未测量时会**静默失败**，而且它的公开包装方法不返回结果；插件改为直接调用其渲染器的 `applyScroll(line)`（返回 `true/false`），失败时每 50ms 重试，最多 60 次，直到渲染完成并滚动成功。
8. **滚动采集**：以捕获阶段监听滚动事件（并支持弹出窗口），仅处理编辑器 `.cm-scroller` 与阅读视图 `.markdown-preview-view`；忽略悬浮预览。停止滚动 300ms 后读取 `currentMode.getScroll()` 得到行号，用 `blockIndexAtLine` 找到视口顶部所在段落，记录「段落定位器 + 段内行偏移 `blockDelta` + 行号 `lineScroll`」，同时记录像素 `scrollTop` 与比例 `ratio` 备用；`getScroll` 不可用时才退回旧版 DOM 可见区块检测。
9. **跳转落点**：
   - 先用 `applyLineScroll` 把目标段落起始行滚动到视口顶部（编辑模式调用 `currentMode.applyScroll`，阅读模式调用渲染器 `applyScroll` 并按返回值重试）；成功后按视口高度 25%（限制在 48–160px）向上做一次像素微调，让段落落在视口上方约 1/4 处、上下保留上下文。
   - 行号滚动失败时的兜底：阅读模式用 `setEphemeralState({ line })`，编辑模式用 `editor.scrollIntoView`。
10. **入口可见性**：窗口底部状态栏常驻「🔖 锚点 N」项（N 为当前日记锚点数），点击打开/收起右侧锚点栏（侧栏已可见时点击收起，隐藏时再次点击打开）；文件切换、标签页激活、锚点增删改后都会刷新计数与侧栏内容，解决「不知道从哪里打开锚点列表」的问题。

---

## 六、开发与构建

环境要求：Node.js 18+（开发时使用 v22）、npm；无需全局安装 TypeScript。

```bash
npm install          # 安装开发依赖
npm run dev          # 监听模式，改动 src/ 后自动重新打包 main.js
npm run build        # 类型检查 + 生产构建（产出根目录 main.js）
npm run typecheck    # 仅类型检查（tsc --noEmit）
npm test             # 单元测试（node:test + tsx）
npm run package      # 构建并收集到 dist/diary-anchor/（安装目录）
```

目录结构：

```
diary-anchor/
├─ manifest.json            # 插件元信息（id: diary-anchor）
├─ versions.json
├─ package.json
├─ tsconfig.json
├─ esbuild.config.mjs       # 打包 src/main.ts -> main.js（CJS，外部化 obsidian 等）
├─ styles.css               # 侧栏、弹窗、遮罩样式（跟随 Obsidian 明暗主题变量）
├─ src/
│  ├─ main.ts               # 插件入口：命令/右键菜单/打开拦截/三模式调度/跳转/遮罩
│  ├─ types.ts              # 数据结构、模式判定 decideOpenMode
│  ├─ locator.ts            # 纯函数：块解析、规范化、定位器、分级匹配（无 obsidian 依赖）
│  ├─ view-utils.ts         # 纯函数：clamp/delay、阅读视图区块->段落映射
│  ├─ anchor-manager.ts     # 锚点 CRUD、重定位与失效标记
│  ├─ position-manager.ts   # 滚动采集、阅读位置恢复、跳转落点
│  ├─ sidebar-view.ts       # 右侧锚点菜单（原生 ItemView）
│  ├─ storage.ts            # data.json 读写、串行化与防抖、重命名/删除迁移
│  └─ modals.ts             # 命名输入弹窗、删除确认弹窗
├─ tests/                   # 单元测试（locator / anchor-manager / view-utils / storage）
├─ scripts/package.mjs      # 打包脚本
├─ docs/                    # 阶段报告与测试记录
├─ LICENSE
├─ THIRD-PARTY-NOTICES.md
└─ README.md
```

> 源码按 `src/` 拆分，运行时只依赖 Obsidian 自带模块（`obsidian`、`electron`、CodeMirror 等由宿主提供），最终 `main.js` 为单文件 CJS。

---

## 七、GitHub 开源项目复用说明

第一阶段对同类插件做了检索与比较（完整报告见 [`docs/phase1-github-research.md`](docs/phase1-github-research.md)）。结论是：**以官方示例插件为骨架，参考 MIT / 0BSD 项目的成熟做法，自己重写核心代码**，而不是整包 fork 或引入第三方运行时库。详细版权与许可说明见 [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md)。

| 来源 | 许可证 | 本插件中的体现 |
|---|---|---|
| obsidianmd/obsidian-sample-plugin | 0BSD | 工程骨架：`manifest.json`、`versions.json`、`esbuild.config.mjs`、`tsconfig.json`、`ItemView` 注册方式 |
| Quincy-Leo/obsidian-simply-scroll-next（及原版 HornatX/simply-scroll） | MIT | 模式二的核心思路：包装 `setViewState` 在打开前预注入滚动、CSS 遮罩防闪烁、滚动防抖与恢复期间抑制写回、重命名/删除时迁移数据 |
| Laznology/text-bookmarks | 0BSD | 文本锚点 + 侧栏列表 + 相似度重定位 + 编辑/阅读双模式跳转的思路 |
| Saktawdi/obsidian-last-position | MIT | 重试调度、删除确认弹窗 |
| dy-sh/obsidian-remember-cursor-position | MIT | 按文件记录位置的数据组织方式 |
| WesternGua/obsidian-remember-reading-position | MIT | 源码/阅读分模式记录滚动 + 语义与像素兜底概念 |
| aisahpA/obsidian-position-restore | MIT | 位置恢复交互参考 |

不采用的项目及原因（例如只交付编译产物、无 TypeScript 源码、功能范围过宽等）已记录在第一阶段报告中。

---

## 八、测试结果

### 自动化检查（本机已执行）

| 项目 | 命令 | 结果 |
|---|---|---|
| 类型检查（TypeScript strict、`noImplicitOverride`） | `npm run typecheck` | 通过，0 错误 |
| 单元测试 | `npm test` | **38 通过 / 0 失败**（14 个套件） |
| 生产构建 | `npm run build` | 通过，`main.js` 约 80 KB（81,694 字节），无运行时依赖 |
| 打包 | `npm run package` | 产出 `dist/diary-anchor/`：`main.js`、`manifest.json`、`styles.css` 及说明文档 |

单元测试覆盖范围（均为纯逻辑，不依赖 Obsidian 运行时）：

- `tests/locator.test.ts`：块解析（标题/段落/列表/代码块/跳过 Front matter/CRLF 行号）、默认命名、定位器分级匹配（原文未动、上方插入、重复段落消歧、轻微改写、完全改写判定失效、长段落截断、极短文本不做模糊匹配）、行号到段落索引、三模式判定。
- `tests/anchor-manager.test.ts`：创建（自动/自定义名称）、重命名（空白被拒绝）、删除、解析后重定位与缓存更新、失效标记、`sanitizeData` 修复能力。
- `tests/position-manager.test.ts`：`clamp`、行号到区块映射、阅读模式 DOM 区块到段落的映射（`data-line`/`data-line-start` 优先、文本相似度兜底、重复段落由滚动比例消歧、截断/扩写文本匹配、无关文本拒绝）。
- `tests/storage.test.ts`：加载与数据修复、**v1 → v2 阅读位置迁移**（旧 `scroll` 行号值转入 `lineScroll`，像素/比例清零）、防抖合并写入、并发写入串行化并保存最新快照、写入失败保留脏数据并可在下次冲刷成功、关闭时强制落盘且不再调度新写入、重命名/删除文件与文件夹时的数据迁移。

### 真实 Obsidian 运行时测试（Windows，Obsidian 1.15.1）

已在真实 Obsidian 1.15.1（Windows 桌面版）中，用独立诊断数据目录加载你的真实仓库副本 + v1 版 `data.json`，通过 Chrome DevTools Protocol 驱动界面完成了以下端到端验证：

| 场景 | 结果 |
|---|---|
| **启动恢复（唯一锚点，编辑模式）** | 重启后自动打开带 1 个锚点的 `Poetry/11.絮语/8. 12月.md`，自动跳到锚点段落（视口顶部约在 531 行，锚点行 549 位于视口上方约 1/4 处），无遮罩残留 |
| **从其他文件重新打开（唯一锚点，编辑模式）** | `scrollTop` 从 0 跳到 15,311，`getScroll≈540.5`，锚点段落可见 |
| **从其他文件重新打开（唯一锚点，阅读模式）** | 渲染完成后自动跳到 15,273px（`getScroll≈538.9`），锚点段落位于视口 264–429px 区间，清晰可见、无长时间遮罩 |
| **模式二 · 无锚点恢复（阅读模式）** | 把 `五月.md` 停在 60.5 行后切走再切回，立即回到 `scrollTop=1881 / getScroll=60.5`，并保持稳定 |
| **模式二 · 无锚点恢复（编辑模式）** | 从带锚点的日记切回 `五月.md`，自动回到上次保存的编辑位置（约 139 行） |
| **模式一 · 2 个锚点** | 打开后不自动滚动（仍在顶部），右侧栏自动展开显示 2 条锚点（标题、摘要、计数正确，宽 215px） |
| **阅读模式创建锚点** | 在 `五月.md` 阅读模式滚动到第 100 行执行「添加日记锚点」，弹窗正确对应第 97–101 行的段，预填「1. 用什么理由来记住我」 |
| **侧栏入口与状态栏** | 状态栏显示「锚点 N」且可点击打开侧栏；右侧 `diary-anchor-view` 正常停靠；丝带提示为「日记锚点：打开 / 收起锚点列表」 |
| **v1 → v2 数据迁移** | 真实 v1 `data.json` 加载后 `dataVersion=2`、锚点数量不变，位置记录迁移为行号单位 |

仍建议你在日常使用中顺手确认以下场景（本次未逐项点击）：

1. **安装**：复制 `dist/diary-anchor` 到 `.obsidian/plugins/diary-anchor/`，启用后左侧出现书签图标、底部状态栏出现「锚点 N」，设置中插件版本显示 1.0.1。
2. **创建**：编辑模式命令/右键各创建 1 个锚点；阅读模式命令创建 1 个；弹窗改名与留空自动命名；在空行/纯分隔线处创建应提示无可用段落。
3. **模式二**：准备一篇 0 锚点的长日记，编辑模式滚到中部再打开另一篇，随后重新打开它 → 回到原位置；切换为阅读模式重复一次（两种模式分别记录）。第一次打开从未读过的日记 → 不跳转。在文档顶部插入几段后重新打开 → 仍停在原来那段附近。完全改写那一段 → 退回按比例/像素恢复。
4. **模式三**：只留 1 个锚点 → 关闭并重新打开日记自动跳到锚点，不自动弹出侧栏；把锚点段落完全改写 → 提示唯一锚点失效并恢复上次阅读位置，侧栏该条显示「已失效」。
5. **模式一**：创建 2 个及以上锚点 → 重新打开日记不自动滚动，右侧自动显示锚点栏并列出全部锚点；逐条点击跳转；重命名、删除（含取消）均正常；侧栏只显示当前日记锚点，切换标签页/文件时自动更新。
6. **编辑稳定性**：在锚点上方插入/删除大量内容、把锚点段落拖动到别处 → 点击侧栏仍能跳到该段落；轻微改写字词 → 仍可跳到并更新缓存。
7. **多标签与生命周期**：同一篇日记开两个标签页，在两个标签页中分别滚动、切换、关闭、重新打开；快速连续切换多篇日记；启动 Obsidian 恢复多个标签页时，不应出现反复跳动或滚动到错误文件的位置；重启后数据不丢失。
8. **弹窗与窗口**：弹出窗口（新窗口打开日记）中滚动位置也能记录与恢复；滚动时窗口失焦、隐藏或退出 Obsidian，重新打开后位置正确。
9. **文件操作**：在 Obsidian 中重命名日记/移动文件夹 → 锚点与阅读位置跟随；删除日记 → 数据清理；撤销删除（如可用）后再次打开不应错乱。
10. **主题与外观**：在深色、浅色主题下检查侧栏、悬停按钮、弹窗样式和文字可读性；确认没有内容长期停留在隐藏状态（遮罩兜底）。

如果某项不通过，请记录 Obsidian 版本、主题、编辑/阅读模式与复现步骤后再定位修复。

### 已知限制

- 仅支持桌面版；移动端未适配。
- 阅读模式跳转依赖 Obsidian 内部的 `currentMode.getScroll/applyScroll(line)` 及阅读渲染器的 `applyScroll(line)`（这些接口不属于公开稳定 API，已做特性检测与异常保护）：若未来版本移除渲染器入口，插件会退回「调用公开 `applyScroll` 并用 `getScroll`/`scrollTop` 是否变化来校验」的路径，精确度可能下降。
- 阅读模式按行号滚动后会吸附到离目标最近的已渲染区块边界（因此落点与目标行可能相差 1–4 行），随后再由像素微调把段落放在视口上方约 1/4 处；编辑模式（实时预览/源码）落点精确到行。
- 阅读位置记录的是「视口顶部所在段落」的位置：在同一段落内滚动时，恢复后可能落在该段落内的近似行（会保留段内行偏移 `blockDelta`），而不是完全相同的像素。
- 锚点定位基于规范化后的文本：如果段落被改得与原文相似度低于 0.62（且不满足明显优于第二候选），会被判为失效而不跳转，这是为了避免跳错位置。
- 同一篇日记在多个标签页同时打开时，在侧栏点击锚点会跳转到当前活动（或最近活动）的那个标签页；后台标签页的位置各自在激活/关闭时保存。
- 字数极少的块（规范化后少于 4 个字符）不做模糊匹配，改写后只能靠完全匹配定位。
- 暂不支持锚点排序调整、锚点导入导出（不在需求范围内）。
- 诊断验证时如果 Obsidian 窗口处于最小化/不可见状态，Chromium 会暂停阅读视图的渲染调度（属于 Obsidian/Electron 本身行为），正常前台使用时不受影响。

---

## 九、许可证

本插件源码以 MIT 许可证发布，详见 [`LICENSE`](LICENSE)。所参考的第三方项目及其许可证见 [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md)。

## 十、参与贡献与版本记录

- 发现 bug、提需求或提交代码前请先看 [`CONTRIBUTING.md`](CONTRIBUTING.md)；安全问题请按 [`SECURITY.md`](SECURITY.md) 私下反馈，不要在公开 issue 里贴你的日记内容或插件数据。
- 版本变更记录见 [`CHANGELOG.md`](CHANGELOG.md)；下载安装文件请到 [GitHub Releases](https://github.com/Fengsy2007/obsidian-diary-anchor/releases)。
- 提交 Obsidian 官方社区目录所需的账号、字段与检查清单见 [`docs/obsidian-submission.md`](docs/obsidian-submission.md)。
