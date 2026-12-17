# 日记锚点（Diary Anchor）— 第一阶段：GitHub 开源项目检索与技术方案分析

> 检索日期：2026-12-15  
> 数据来源：GitHub REST API、各项目 README 与源码（main/master 分支）、Obsidian 官方 sample plugin  
> 说明：Star 数、最近推送时间均为检索当日快照；本阶段未创建任何插件实现代码。

## 0. 结论先行

1. **没有找到一款能直接满足全部核心需求的开源插件**：现有项目要么只做「像素滚动位置记忆」，要么只做「文本书签」，没有项目同时具备 **三种恢复模式优先级 + 内容稳定的段落锚点 + 按当前文件过滤的右侧锚点菜单**。
2. **不建议整体 fork 任何一个现有插件**。最接近的 `simply-scroll-next` 和 `Last Position` 都不含锚点体系；`Text Bookmarks` 有锚点式定位和侧栏，但缺少模糊/上下文匹配、文件生命周期处理和三模式，直接改造成本高于按官方骨架自建。
3. **推荐方案：自主开发为主 + 合法复用局部实现**：
   - 工程骨架：`obsidianmd/obsidian-sample-plugin`（0BSD）。
   - 滚动采集/恢复/遮罩/防抖/重命名清理：重点参考并局部复用 `Quincy-Leo/obsidian-simply-scroll-next`（MIT）。
   - 文本锚点重定位、侧栏 `ItemView`、编辑/阅读模式跳转：重点参考并复用 `Laznology/text-bookmarks`（0BSD）的思路与小体量模块。
   - 重试调度、删除确认弹窗、命令组织：借鉴 `Saktawdi/obsidian-last-position`（MIT）。
4. 整体形态：**零运行时第三方依赖**（仅 esbuild 打包 + `obsidian` 类型），单插件 `data.json` 存储，`manifest.json` + `main.js` + `styles.css` 三文件交付。

---

## 1. 检索方向与结果总览

| 检索方向 | 代表项目 |
|---|---|
| 阅读/滚动位置记忆 | Simply Scroll Next、Remember Cursor Position、Remember Reading Position、Scrolling、Position Restore |
| Scroll Position Restoration | Simply Scroll Next、Last Position、Remember Reading Position |
| 书签 / 段落锚点 / 位置跳转 | Text Bookmarks、Last Position（位置书签）、Obsidian 原生 Bookmarks（闭源，仅文件/标题/块） |
| 光标位置恢复 | Remember Cursor Position、Position Restore、Last Position |
| 右侧边栏菜单 / ItemView | Text Bookmarks（`ItemView` 侧栏）、Position Restore（最近文件侧栏）、Obsidian Sample Plugin（`ItemView` 示例） |

### 候选项目对比表

| 项目 | 许可证 | 语言 | Star | 最近推送 | 核心能力 | 匹配度 | 建议 |
|---|---|---|---:|---|---|---|---|---|
| [dy-sh/obsidian-remember-cursor-position](https://github.com/dy-sh/obsidian-remember-cursor-position) | MIT | TS | 312 | 2026-11-08 | 每文件光标+选区+滚动位置，排除规则、清理、工作区恢复 | 中（仅位置记忆） | 借鉴实现思路，不整包复用 |
| [Saktawdi/obsidian-last-position](https://github.com/Saktawdi/obsidian-last-position) | MIT | TS | 11 | 2026-07-15 | 按标签页滚动位置、命名书签、重试、导入导出、i18n | 中高（位置书签） | 借鉴调度与 UI；不采用 |
| [Quincy-Leo/obsidian-simply-scroll-next](https://github.com/Quincy-Leo/obsidian-simply-scroll-next) | MIT | TS | 1 | 2026-11-06 | 纯滚动恢复、遮罩、焦点抑制、跳转目标优先、自动清理 | 高（位置恢复内核） | **局部复用** |
| [HornatX/simply-scroll](https://github.com/HornatX/simply-scroll)（原版） | MIT | TS | 4 | 2026-06-08 | 同上原版，作者已停止维护 | 中 | 由 next 版替代 |
| [WesternGua/obsidian-remember-reading-position](https://github.com/WesternGua/obsidian-remember-reading-position) | MIT | JS | 0 | 2026-04-28 | 按源码/阅读模式记滚动，语义+像素，遮罩 | 中 | 不采用 |
| [Laznology/text-bookmarks](https://github.com/Laznology/text-bookmarks) | 0BSD | TS | 0 | 2026-10-20 | 选中文本书签、侧栏、最近匹配重定位、阅读模式匹配跳转 | 高（锚点+侧栏） | **重点复用参考** |
| [omeyenburg/obsidian-scrolling](https://github.com/omeyenburg/obsidian-scrolling) | MIT | TS | 30 | 2026-12-05 | 打字机滚动、记忆文件位置、滚动条定制等 | 低（功能过宽） | 不采用 |
| [aisahpA/obsidian-position-restore](https://github.com/aisahpA/obsidian-position-restore) | MIT | TS | 6 | 2026-12-11 | 光标+滚动恢复、前进/后退、最近文件侧栏 | 中 | 不采用 |
| [obsidianmd/obsidian-sample-plugin](https://github.com/obsidianmd/obsidian-sample-plugin) | 0BSD | TS | 4866 | 2026-12-02 | 官方插件骨架、构建配置、ItemView 示例 | 工程基础 | **采用骨架** |

---

## 2. 重点项目分析

### 2.1 Simply Scroll Next（推荐复用位置恢复内核）

- 地址：https://github.com/Quincy-Leo/obsidian-simply-scroll-next
- 许可证：MIT（原版 Simply Scroll © HornatX，next 版 © QuincyLeo）
- 核心功能：按文件路径记录 Markdown 滚动位置（阅读视图与编辑视图），再次打开时恢复；打开期间隐藏内容并抑制焦点；当存在明确跳转目标（标题/块链接、搜索结果、前进后退、同文件导航）时不干预；重命名迁移、删除清理。
- 可复用部分：
  - `window` 捕获阶段 `scroll` 监听 + 白名单滚动容器（`.cm-scroller` / `.markdown-reading-view` / `.markdown-preview-view`）+ 每元素 300ms 防抖。
  - `WorkspaceLeaf.prototype.setViewState` 包装：无跳转目标且非同一文件时，注入 `scroll`、`focus: false`，并删除 `line/cursor`。
  - 打开时 `cloak`（隐藏内容）→ 恢复循环 → 淡入；`ownerDocument.activeElement.blur()` 焦点抑制（兼容 popout 窗口）。
  - 磁盘写入 2s 防抖，切换 leaf / rename / delete / unload 立即落盘；加载后按需清理失效路径。
  - `around()` 可卸载 monkey-patch 工具。
- 不足：
  - 仅记录像素 `scroll` 数值，正文增删后会偏移；README 也说明「约前 10 行内的位置不会被记住」。
  - 依赖 `currentMode.getScroll()/applyScroll()` 等未在官方类型中公开的内部 API（需自行声明类型并做存在性保护）。
  - 无锚点、无侧栏、无三模式；项目 2026-11 才创建，仅 1 Star，成熟度有限（属于对已停维护原版的修复分支）。
- 结论：**作为「模式二：普通阅读位置」的实现蓝本，局部复用其 MIT 代码并保留版权声明**；不整体 fork。

### 2.2 Text Bookmarks（推荐复用锚点重定位与侧栏）

- 地址：https://github.com/Laznology/text-bookmarks
- 许可证：0BSD（极宽松，允许修改/闭源/无署名要求，仍会保留来源说明）
- 核心功能：把任意选中文本存为书签；右侧 `ItemView` 列出标题、文本片段、文件名；支持搜索、分组、重命名、复制、删除；点击后编辑模式用 `resolveRange` + `setSelection` + `scrollIntoView`，阅读模式用 `leaf.setEphemeralState({ match: { content, matches } })` 让 Obsidian 高亮并滚动到文本。
- 可复用部分：
  - `resolve.ts`：`nearestIndex()`（在全文所有出现位置中选离旧字符偏移最近的一个）、`offsetOf()`、`resolveRange()`；带 `resolve.test.ts` 单测。
  - `navigate.ts`：编辑/阅读双模式跳转方式；阅读模式复用 Obsidian 内置 match 高亮滚动，兼容性比自算 DOM 更稳。
  - `view.ts`：`ItemView` 侧栏、列表渲染、右键 `Menu`、模块化结构。
  - `store.ts`：`loadData/saveData` 的极简数据结构；`e2e/` 无头 DOM 测试思路。
- 不足：
  - 锚点存的是整段选区文本 + 旧的 `from/to`（行列）。文本被移动后，只按「离旧偏移最近的完全匹配」定位：**重复段落可能跳错**，且没有上下文/标题/模糊相似度。
  - 没有文件重命名/移动迁移、删除清理（`filePath` 是硬编码的）。
  - 书签是全局列表（侧栏未按当前活动文件过滤），无「无锚点自动恢复」，无「单锚点自动跳转」。
  - 2026-09 才创建、0 Star，尚无 Release，代码体量很小（核心约几百行），适合借鉴不适合直接依赖。
- 结论：**在其解析/侧栏/跳转模式上加固扩展，是最省成本的做法**；因为代码量很小，可以直接在 0BSD 允许范围内移植后重写定位算法。

### 2.3 Last Position（参考调度、重试与 UI 组织）

- 地址：https://github.com/Saktawdi/obsidian-last-position
- 许可证：MIT
- 核心功能：按标签页保存/恢复滚动位置，支持编辑/阅读模式、分栏、同文件多标签；尊重标题/块链接跳转；提供「位置书签」（命名、搜索跳转、删除）；状态栏显示高度；恢复延迟与重试可配；JSON 导入导出；数据表分页与过期清理；中英文。
- 可复用部分：恢复调度/重试思想；命令控制器分层（`commands/`、`core/`、`storage/`、`ui/`）；确认弹窗、书签命名/重命名交互；按标签页跟踪的协调器设计（`leafRegistry`、`positionCoordinator`）。
- 不足：
  - 书签本质是「滚动高度/位置状态」，README 明确说明：**正文大幅变化后书签位置会偏移**；不满足「内容稳定锚点」。
  - 架构对单功能插件偏重（几十个文件），要求 `Obsidian >= 1.8.0`；无锚点侧栏视图；自动清理等非核心功能较多。
- 结论：**不采用，不复制**；仅借鉴「打开后延时 + 有限重试 + 落盘队列」的稳定性经验。

### 2.4 Remember Cursor Position（参考采集/落盘/目标跳过）

- 地址：https://github.com/dy-sh/obsidian-remember-cursor-position
- 许可证：MIT；TypeScript；2021 年创建，312 Star，持续维护。
- 核心功能：以光标为核心，恢复光标、选区、滚动位置；支持编辑/阅读模式；可配置 JSON 存储路径；排除文件/文件夹；从搜索/标题链接打开时跳过恢复；工作区加载恢复；清理旧数据。
- 可复用思路：`document` 捕获阶段监听 `scroll` + `selectionchange`，100ms 节流合并；`pointerdown` 前先 flush 再记录 shown files；hover popover 期间不写位置；`is-flashing`/search match 时让位；定时写盘并做 diff。
- 不足（源码审查）：
  - 以光标/选区为主，`setEphemeralState` 直接写行列，不解决内容变动后的语义定位；无锚点与侧栏。
  - 单体大文件；写盘未 `await`、失败仍更新快照；多处硬编码时间窗口；`scroll === 0` 被真值判断误处理；popover 时直接删除已存位置；部分依赖 `@ts-ignore` 内部字段。
- 结论：**借鉴设计，不整段复用**。

### 2.5 其他项目结论

- **Remember Reading Position**（MIT，0 Star，2026-04-28 单次提交）：README 自述仅在 macOS 测试、Windows 未验证；仓库交付的是编译后的 `main.js`，无 TS 源码。仅可参考「源码/预览分模式记录」和「语义+像素」概念，不采用。
- **Scrolling**（MIT，30 Star，2026-12-05 活跃）：功能过宽（打字机、滚动条外观、触摸板调参），位置记忆只是子功能，不含锚点与侧栏；不采用。
- **Position Restore**（MIT，6 Star，2026-12-11 活跃）：光标/滚动恢复 + 前进后退 + 最近文件，体量大且无锚点；不采用。
- **Obsidian Sample Plugin**（0BSD，4866 Star，官方）：采用其 `manifest.json`、`esbuild.config.mjs`、`tsconfig.json`、`versions.json` 与 `ItemView` 写法作为工程骨架。

### 2.6 代码复用与许可证合规计划

| 来源 | 许可证 | 计划复用形式 | 合规动作 |
|---|---|---|---|
| obsidian-sample-plugin | 0BSD | 工程骨架、构建脚本 | 在 README/源码注释注明来源 |
| simply-scroll-next | MIT | 修改后复用滚动捕获、setViewState 包装、cloak、debounce/清理等代码 | 仓库根目录附 `LICENSE` 与 `THIRD-PARTY-NOTICES.md`，保留原版权与许可声明 |
| text-bookmarks | 0BSD | 修改后复用/重写解析器、侧栏 ItemView、跳转方式 | 保留来源说明即可 |
| last-position | MIT | 仅借鉴架构思想与交互模式，不复制代码 | 在说明文档中列明参考项目 |

---

## 3. 技术方案分析（不含实现代码）

### 3.1 三模式判定：只在「真正的打开」时判定一次

判定入口不是 `layout-change`，而是「某 leaf 真正从其他文件切换到目标文件」的打开事件，并按 `(leaf, filePath, openEpoch)` 去重，确保同一 leaf 的同一次打开只处理一次。

```
打开文件（非显式跳转、该 leaf 之前未显示此文件）
├─ 锚点数 ≥ 2  → 模式一：不自动滚动；显示/刷新右侧锚点菜单；等待点击
├─ 锚点数 = 1  → 模式三：解析唯一锚点 → 成功则跳转；失败则提示并标记失效
└─ 锚点数 = 0  → 模式二：有阅读记录则恢复（语义优先，比例兜底）；无记录不跳转
```

关键约束：

1. **模式互斥**：模式一/三存在手动锚点时，不执行普通阅读位置自动恢复；普通阅读位置仍持续记录，但仅在无锚点时用于自动恢复，或作为模式三锚点失效后的降级方案（第二阶段最终确认）。
2. **模式一绝不自动跳到某个锚点**，只呈现菜单。
3. **同文件激活不触发**：切换标签页焦点、切换编辑/阅读视图、点击已有标签页都不算「打开」，不重新判定、不重复跳转。
4. **显式跳转让位**：`subpath`（标题/块链接）、`line`、`match`（搜索命中）、`cursor`、`startLoc/endLoc`、`eState.scroll`、`.is-flashing`、hover popover 预览等场景，交给 Obsidian 自身定位。
5. **创建/删除锚点不立即触发自动跳转**：模式只在打开时判定；用户正在编辑时删除到只剩一个锚点，不应突然把视图拉走（侧栏只刷新列表）。
6. **启动阶段**：`onLayoutReady` 前不判定；启动后只处理必要的活动 leaf，且由打开令牌防重入，避免初始化时反复跳转。

### 3.2 锚点定位模型（稳定性核心）

不用行号作为唯一定位依据。每个锚点保存一个「定位器」：

| 字段 | 作用 |
|---|---|
| 所属块规范化文本（段落/列表项/引用/标题块，折叠空白） | 主匹配依据 |
| 前缀上下文、后缀上下文（约 20–40 字符） | 区分重复段落 |
| 最近的上级标题文本（多级） | 章节归属校验 |
| 原始行号、原始字符偏移、块序号 | 仅作候选排序的提示，不作唯一依据 |
| 像素微偏移（相对块顶部） | 段落内精确落点（可选） |
| 解析缓存（最近成功行/偏移、置信度、失效时间） | 快速跳转与 UI 标记 |

解析采用分级策略：

1. **T1 原始位置 + 文本完全匹配**：旧位置附近块文本仍一致 → 直接命中。
2. **T2 全文精确匹配 + 上下文消歧**：文本被移动/上方增删内容时，收集所有精确匹配块，按「前缀/后缀相似度 + 标题一致 + 距旧偏移距离」综合评分选最优。
3. **T3 模糊兜底**：段落被轻微改写时，在旧位置邻域（必要时扩展到全文）用字符 n-gram / 编辑距离相似度寻找最佳块，要求相似度超过阈值且**明显优于第二名**，否则视为不确定。
4. **T4 无法定位**：不跳转，侧栏标记「已失效/待重新定位」，提示用户；避免跳到错误位置。可降级到普通阅读位置（模式三）或保持不动（模式一）。

锚点创建来源：

- 编辑模式：当前光标所在块；右键菜单取右键所在行。
- 阅读模式：右键时取被点击块对应 DOM 文本；命令创建时取视口顶部第一个可见块（或选区文本，如当前有选区）。
- 名称：弹窗输入；留空时取块文本前 12 个字符（去除 Markdown 标记，中文按字符安全截断），仍为空则用「锚点 N」。
- 块 → 源码位置：优先用预览块的 `data-line`，否则用块文本在源文件中做精确匹配映射回行/偏移。

### 3.3 模式二：普通阅读位置记忆

每个文件、每种视图模式（`source` / `preview`）分别保存一条记录：

- 视口语义锚点：视口顶部第一个完整可见块的定位器 + 该块内的像素偏移；
- 兜底数据：滚动像素 `scrollTop`、滚动比例 `scrollTop / scrollHeight`、内容行数/字符数指纹、更新时间；
- 恢复顺序：语义锚点 → 比例换算 → 像素值；都没有记录则不跳转（首次打开不跳转）；
- 采集：`window` 捕获阶段监听滚动容器，滚动停止约 300ms 后只更新内存并惰性计算语义锚点；磁盘写入合并到约 1.5–2s；切换文件、窗口失焦/隐藏、重命名/删除、卸载时立即 flush；恢复期间设置抑制标志，避免把恢复中间态写回。
- 避免大量重复写入：内存值与已持久化快照对比，无变化不写；同一时刻只允许一个写入 Promise 在途，后续变更置 dirty 标记再串行落盘。

### 3.4 打开/跳转的显示机制

- **打开前预注入**：参考 simply-scroll-next，对已知位置（模式二有记录、模式三缓存有效）在 `setViewState` 阶段注入滚动/行信息并关闭焦点；仅对「纯文件打开」生效。
- **打开后校正**：内容加载完成后（rAF/短间隔重试，设超时上限），重新解析语义位置并精确落点；若用户已开始操作或已切换文件则立即中止。
- **防闪烁**：需要自动跳转的打开过程短暂隐藏内容（CSS class），落点后淡入；所有路径都设绝对兜底定时器，保证界面不会一直隐藏；用 `isCloaked` 幂等保护。
- **焦点抑制**：只对当前 leaf 的 `ownerDocument.activeElement` 执行 blur，兼容弹出窗口。
- **编辑模式跳转**：`editor.setCursor(line, ch)` + `editor.scrollIntoView(pos, true)`（或居中对齐后再校验），Live Preview 与源码模式共用。
- **阅读模式跳转**：多级策略——(a) 在预览 DOM 中找到目标块元素并按容器坐标滚动；(b) 失败时借用 `setEphemeralState({ match })` 的匹配高亮定位；(c) 仍失败按比例兜底。具体哪一级在 Windows + 当前 Obsidian 版本最稳，留待第四/七阶段实测确定。

### 3.5 右侧锚点菜单

- 基于 `ItemView`，视图类型 `diary-anchor-view`，侧栏右叶（`getRightLeaf(false)`），图标如 `bookmark`。
- 仅显示当前活动文件锚点；监听 `active-leaf-change`、`file-open`、`vault rename/delete`、`metadataCache changed`（仅当涉及当前文件）及插件内部锚点 CRUD 事件刷新。
- 模式一打开时若侧栏未打开则自动展开；锚点 < 2 时不强制弹出。侧栏已打开时切换文件只更新内容：无锚点显示空状态提示，不显示其他文件数据。
- 列表项：名称、文本预览（约 40 字，超出省略）、失效标识（如有）；整项点击立即跳转；悬停显示重命名/删除按钮；右键使用原生 `Menu`（重命名、删除）。
- 删除：`Modal` 二次确认（后续可选 5 秒 Undo Notice，二选一即可）；重命名用输入弹窗，空名回退原名。
- 样式全部走 Obsidian CSS 变量（`--background-primary`、`--text-normal`、`--text-muted`、`--background-modifier-hover`、`--text-accent`、`--text-error` 等），自动适配明暗主题与常见主题。

### 3.6 存储与文件生命周期

- 通过 `loadData()/saveData()` 写入插件目录 `data.json`，顶层包含 `version`、`anchors`（按文件路径分组）、`positions`（按文件路径、按模式分组）三块，锚点与阅读位置物理分离。
- 不使用数据库/服务器；不向 Markdown 正文写入任何标记。
- `vault.on('rename')`（含移动）：把旧路径下的 `anchors` 与 `positions` 迁移到新路径并落盘；内存中的 leaf 跟踪同步更新。
- `vault.on('delete')`：删除对应条目（第四阶段实现；是否保留短暂回收站数据在第二阶段确认，默认按同类插件做法清理）。
- 锚点 CRUD 立即落盘；解析缓存更新延迟落盘，避免每次打开都写盘。
- 不引入第三方运行时依赖；`obsidian`、`@codemirror/*` 作为 external，仅 esbuild 输出单文件 `main.js`。

### 3.7 多标签页与并发守卫

- `WeakMap<WorkspaceLeaf, LeafState>` 记录该 leaf 当前文件、已处理的打开令牌、自动定位进行中标志、上次落点等；程序化跳转期间禁止位置采集。
- 滚动事件通过 `leaf.view.containerEl.contains(scrollTarget)` 反查所属 leaf，不依赖「当前活动文件」猜测；多个分栏同时显示不同文件不会串写。
- 多标签页显示同一文件：位置记录按文件+模式保存（符合「每篇日记独立」的轻量定位），某 leaf 已经显示该文件时绝不触发自动恢复或自动锚点跳转；哪个 leaf 最后滚动就以它为准。
- 所有异步延时（恢复重试、解析、遮罩）在回调前校验：插件仍启用、leaf 仍存在、leaf 当前文件仍是目标文件、视图未被用户接管；不满足则放弃。
- 卸载时取消防抖、移除监听与补丁、flush 数据。

### 3.8 性能与兼容性要点

- 滚动热路径只做捕获与简单赋值，语义块计算与磁盘写入均防抖；不在滚动回调里读文件、扫描全文。
- 解析锚点时才 `vault.cachedRead`（或编辑器 `getValue`），单次遍历构建块索引；精确 `indexOf` 循环，仅 T3 才做模糊比较，避免长文档卡顿。
- Windows 文本使用 CRLF：行号按 `\n` 计数，规范化文本时剥离 `\r`；字符偏移与行列转换需按原始内容处理。
- 兼容弹出的独立窗口（使用 `ownerDocument`、`instanceof TFile` 判断等）。
- 目标 Obsidian 最低版本在第二阶段结合 API（`ItemView`、`getRightLeaf`、`setEphemeralState` 等）确定；以 Windows 桌面版最新稳定版为主要测试环境。

### 3.9 已知风险与待实测项（不隐瞒）

1. `currentMode.getScroll()/applyScroll()` 不在官方类型里，属于社区插件普遍依赖的内部接口，需类型保护 + DOM `scrollTop` 兜底。
2. 阅读模式的「行 → DOM 块」映射依赖预览 DOM 结构（如 `data-line`），不同 Obsidian 版本可能变化；已规划三级降级策略，第七阶段在 Windows 实际验证。
3. Live Preview 下嵌入内容/折叠会改变视觉高度，`scrollIntoView` 落点需要二次校验与微调。
4. 模式三锚点失效后的降级策略（提示后回退普通阅读位置 vs 原地不动）需要在第二阶段最终定稿。
5. 仅按「文件+模式」存一条阅读位置，同一文件在多个标签页各自滚动时无法同时记住各自位置（符合需求文档的轻量定位，但属于已知取舍）。
6. 启动时工作区自动恢复、双击标签、hover 预览、搜索打开等边界场景必须用真实 Obsidian 验证，不能只靠单测。

---

## 4. 下一阶段（第二阶段）计划

1. 确定最终定位器字段、匹配评分权重/阈值与降级规则；
2. 确定 `data.json` 结构、版本迁移与写盘队列策略；
3. 确定打开判定入口（`setViewState` 包装 + 打开令牌）与各事件的处理时序；
4. 确定 Obsidian 最低兼容版本、`manifest.json` 元数据与目录结构（在建议结构基础上增加 `locator.ts`）；
5. 搭建工程骨架与构建脚本，为第三阶段锚点 CRUD 做准备。

---

## 附：参考链接

- Obsidian Sample Plugin：https://github.com/obsidianmd/obsidian-sample-plugin
- Obsidian 插件开发文档：https://docs.obsidian.md
- Simply Scroll Next：https://github.com/Quincy-Leo/obsidian-simply-scroll-next
- Text Bookmarks：https://github.com/Laznology/text-bookmarks
- Last Position：https://github.com/Saktawdi/obsidian-last-position
- Remember Cursor Position：https://github.com/dy-sh/obsidian-remember-cursor-position
- Remember Reading Position：https://github.com/WesternGua/obsidian-remember-reading-position
- Scrolling：https://github.com/omeyenburg/obsidian-scrolling
- Position Restore：https://github.com/aisahpA/obsidian-position-restore
