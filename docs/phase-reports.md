# 阶段报告（第二阶段至第六阶段）

> 说明：第一阶段（GitHub 开源项目检索与技术方案分析）的完整报告见 [`phase1-github-research.md`](phase1-github-research.md)。第七阶段的测试与交付结果见 [`test-report.md`](test-report.md)。本文件按需求约定，逐阶段说明「本阶段完成的功能、修改/新增的文件、已知问题、下一阶段计划」。

---

## 第二阶段：核心技术方案与数据结构

### 完成内容

- 确定「打开拦截 + 令牌去重 + 三模式判定」的总体架构：包装 `WorkspaceLeaf.prototype.setViewState` 捕获真正的文件打开；用 `WeakMap<leaf, token>` 使过期的异步任务自动作废；用 `pendingActivation` 处理后台恢复、尚未完成布局的标签页。
- 确定锚点定位器模型（内容稳定、行号仅作提示）：`AnchorLocator { text, textTruncated, textLength, contextBefore, contextAfter, headingPath, line, offset, blockIndex }`。
- 确定分级解析策略：T1 精确匹配 + 上下文/标题/距离消歧 → T2 字符二元组 Dice 相似度模糊匹配（候选阈值 0.55，接受阈值 0.62 且领先第二名 ≥0.06，或 ≥0.84；少于 4 字的块不做模糊匹配） → T3 无法定位（不猜测，标记失效）。
- 确定阅读位置记录：每个文件、每种视图模式（`source` / `preview`）一条 `PositionRecord { top: AnchorLocator, blockDelta, scroll, ratio, updatedAt }`。
- 确定锚点与位置数据的统一 JSON 存储结构及 `sanitizeData` 容错修复规则。

### 新增文件

- `src/types.ts`：`AnchorLocator`、`ResolvedHint`、`AnchorRecord`、`PositionRecord`、`FilePositions`、`DiaryAnchorData`、`LocateStatus`、`OpenMode`、`decideOpenMode()`。
- `src/locator.ts`：块解析 `parseBlocks()`、文本规范化 `normalizeVisibleLine` / `compactText` / `compactLineText`、定位器创建 `createLocator()`、`diceSimilarity()`、`locateBlock()`、`defaultAnchorName()`、`blockIndexAtLine()`。
- `docs/phase1-github-research.md`（第一阶段已产出，本阶段据其结论落地）。

### 已知问题

- 模糊匹配阈值是经验值，需通过真实日记样本检验；已通过单元测试覆盖插入、移动、重复段落、轻微改写、彻底改写等场景。

### 下一阶段

- 实现手动锚点的创建、命名、重命名、删除与存储健壮性。

---

## 第三阶段：手动锚点管理

### 完成内容

- 命令面板命令「添加日记锚点」：编辑模式取光标所在段落；阅读模式取视口顶部第一个可见段落，通过 `data-line` 或文本相似度映射到正文块。
- 编辑区右键菜单「添加日记锚点」。
- 创建弹窗：预填段落开头前 12 字的自动名称，可修改；留空回退自动名称；无法取到名称时用「锚点 N」。
- 锚点与日记文件路径绑定存储；文件/文件夹重命名、移动、删除时同步迁移或清理记录。
- 重命名：空白名称被拒绝并提示；删除：确认弹窗，提示不修改日记正文。
- 每次创建/跳转/重命名都基于当前正文重新解析定位器；精确或高置信度（≥0.8）命中时更新缓存并重设定位器基准，低置信度时标记 `stale`（侧栏显示「已失效」）；`stale` 状态变更做 800ms 合并写入。
- 写盘串行化、1.5 秒防抖、失败保留脏标记重试；卸载时强制落盘。

### 新增/修改的文件

- `src/anchor-manager.ts`（新增）：锚点 CRUD 与 `resolveAnchor()`。
- `src/storage.ts`（新增）：`Storage` 类、`sanitizeData()`、路径迁移方法。
- `src/modals.ts`（新增）：`PromptModal`、`ConfirmModal`。
- `src/main.ts`（新增）：插件入口、命令、右键菜单、事件注册、锚点 CRUD 胶水层。
- `manifest.json`、`versions.json`、`package.json`、`tsconfig.json`、`esbuild.config.mjs`（新增）。
- `tests/locator.test.ts`、`tests/anchor-manager.test.ts`（新增）。

### 已知问题

- 弹窗提交时对中文输入法组合键做了保护（`isComposing`），但真实环境下的输入体验仍需在 Windows 上验证。

### 下一阶段

- 实现三种严格分离的恢复模式及阅读位置记忆。

---

## 第四阶段：三种恢复模式

### 完成内容

- `decideOpenMode(锚点数)`：`≥2 → "menu"`、`1 → "single"`、`0 → "memory"`，模式互斥。
- 打开判定：`handleSetViewState` 仅对「非同一文件、且不是显式跳转（无 `subpath`/`line`/`match`/`cursor`/`startLoc`/`endLoc`/`scroll`）」的 Markdown 打开介入；同文件激活、切换编辑/阅读、标题/块链接、搜索命中均交还 Obsidian。
- 模式一（≥2 个）：不注入滚动、不遮罩，打开右侧栏；在视图就绪后 `activateSidebar()` 并刷新列表。
- 模式二（0 个）：有保存位置且 `scroll > 0` 时在打开前注入 `scroll` 并 `focus:false`，同时用 CSS class 遮罩内容防闪烁（2.2 秒绝对超时兜底）；打开后按「语义定位器 → 同位置精确像素 → 移动后按 `-blockDelta` 跳转 → 比例 → 原始像素」恢复。无记录不跳转。
- 模式三（1 个）：自动跳转唯一锚点；失败时提示并退回 `restoreSavedPosition`；跳转期间抑制滚动采集。
- 滚动采集：捕获阶段监听 `window` 滚动事件，识别 `.cm-scroller`、`.markdown-reading-view`、`.markdown-preview-view`；忽略悬浮预览；按 leaf 做 300ms 防抖 + 1.5 秒写盘防抖；每次滚动停止后计算「视口顶部第一个可见块 + 块内像素偏移 + 滚动比例」。
- 首次打开与关闭/切换生命周期：`active-leaf-change` 切换时立即冲刷上一个标签页；窗口失焦、文档隐藏、`onunload` 时 `flushAll()`。
- 单逻辑避免反复自动跳转：打开令牌 + `isTokenCurrent` 检查，异步恢复完成前若标签页又打开了别的文件则直接放弃；遮罩与抑制在所有路径（含异常）清理。

### 新增/修改的文件

- `src/position-manager.ts`（新增）：滚动监听与采集、`restoreSavedPosition()`、`jumpToBlock()`、阅读/编辑两种模式的落点计算、抑制与计时器管理。
- `src/main.ts`（修改）：`handleSetViewState`、`handleOpenedLeaf`、`waitForViewReady`、`onActiveLeafChange`、`pendingActivation`、遮罩与令牌。
- `styles.css`（新增）：遮罩类与侧栏/弹窗样式。
- `tests/locator.test.ts`（补充 `decideOpenMode` 用例）。

### 已知问题

- 阅读模式落点依赖 `.markdown-preview-section > div` 的 `data-line` 属性，DOM 变更时有文本相似度兜底；真实 Obsidian 版本的 DOM 行为仍需实测。
- `currentMode.getScroll/applyScroll` 为内部接口，已用 `try/catch` 保护并回退到 DOM `scrollTop`。

### 下一阶段

- 实现右侧原生 `ItemView` 锚点菜单并接入三模式。

---

## 第五阶段：右侧锚点菜单（ItemView）

### 完成内容

- 注册原生 `ItemView`（`VIEW_TYPE_DIARY_ANCHOR = "diary-anchor-view"`，图标 `bookmark`），停靠右侧栏。
- 仅展示当前日记的锚点：`plugin.getCurrentDiaryPath()`（优先活动 `MarkdownView`，否则最近活动的 Markdown 文件）；切换文件/标签页/侧栏刷新时自动重绘。
- 条目内容：名称、段落摘要（最多两行截断）、「已失效」徽标；按生效行号（`resolved.line ?? locator.line`）排序，同一行按创建时间排序。
- 点击条目跳转；支持键盘聚焦（Enter/空格）；条目内悬停操作按钮（重命名/删除）与右键菜单（重命名/删除锚点）。
- 删除走确认弹窗（危险按钮、默认焦点在取消），并明确提示不会修改日记正文；删除后返回被删锚点。
- 只有一个锚点时展示说明文字；无当前日记/无锚点/文件不存在有各自的空状态提示。
- 样式使用 Obsidian 主题变量，适配深色/浅色主题。

### 新增/修改的文件

- `src/sidebar-view.ts`（新增）：`DiaryAnchorView`。
- `src/main.ts`（修改）：`registerView`、丝带图标、命令「打开锚点侧栏」、`refreshSidebar()`、`activateSidebar()`、`renameAnchor`、`removeAnchor`、`jumpToAnchor`。
- `styles.css`（修改）：侧栏列表、条目悬停、按钮、空状态样式。

### 已知问题

- 空状态（无当前日记、当前日记无锚点）设计较朴素，仅显示提示文字，无插图或快捷按钮；功能正常。
- 侧栏条目悬停显示操作按钮在触摸屏设备上不可用（桌面端通常使用鼠标/触控板，右键菜单始终可用）。

### 下一阶段

- 完善文件切换、多标签页、异常处理与生命周期细节。

---

## 第六阶段：文件切换、多标签页与异常处理

### 完成内容

- **多标签页**：每个 leaf 独立维护打开令牌与滚动抑制；`active-leaf-change` 时冲刷上一个标签页；同一文件在多个标签页打开时，侧栏点击跳转优先跳当前活动标签页，其次最近活动的同文件标签页，再其次任意同文件标签页。
- **后台/隐藏标签页**：视图在 1.5 秒内未完成布局（无高度）时暂不执行模式二/三，记录 `pendingActivation`，等该标签页首次激活并完成布局后再执行，避免在不可见状态下计算滚动落点；模式一（弹出侧栏）不受影响。
- **避免跳错文件**：打开流程中每次 `await` 之后都重新校验 `leaf.view instanceof MarkdownView`、`file.path` 与令牌；`flushLeaf` / `captureLeafNow` 在读取正文前后校验路径与视图模式未变化。
- **避免重复恢复**：同一 leaf 的同一次打开只触发一次模式判定；`handleScrollEvent` 对恢复中的 leaf 直接忽略；恢复完成后 450ms 内仍抑制写回，避免把恢复过程记成新的位置。
- **避免过度写入**：内存值与已保存记录在滚动像素（≤1px）、定位器偏移、文本、比例（≤0.001）均一致时不写；`markDirty` 在已有定时器时不重复调度；写入串行队列保存最新快照。
- **异常兜底**：
  - `setViewState` 原始实现抛出异常时清理抑制与遮罩后继续抛出，不掩盖错误。
  - `getViewContent`、`getViewScroll`、`applyScroll`、`editor.scrollIntoView` 均带失败回退；缓冲区/数据损坏不会使插件崩溃。
  - 遮罩设有 2.2 秒绝对超时定时器，所有代码路径（含异常与过期令牌）均会移除遮罩类，并用 `querySelectorAll` 兜底清除 leaf 内的残留类。
- **生命周期**：注册滚动监听兼容新弹出的窗口（`window-open`）；页面隐藏或窗口失焦时 `flushAll()`；`onunload` 幂等（先还原原型方法、冲刷所有位置、关闭存储并落盘）。
- **类型健壮**：严格模式与 `noImplicitOverride` 下类型检查零错误。

### 修改的文件

- `src/main.ts`：`pendingActivation`、`onActiveLeafChange` 消费待激活项、`findLeafShowingPath` 优先最近活动标签页、`clearCloak` 健壮化、`handleOpenedLeaf` 在未就绪时延后处理、无保存位置时清除抑制、异常路径清理。
- `src/position-manager.ts`：编辑模式落点 `findCmLineForBlock` 重写——只接受评分 ≥0.8 的候选，按到视口中心的距离消歧，避免 CodeMirror 虚拟滚动下匹配到屏幕外的重复文本行；纯函数（`clamp`、`delay`、`findBlockIndexForPreviewElement` 等）抽到 `src/view-utils.ts` 便于测试。
- `src/view-utils.ts`（新增）：无 `obsidian` 依赖的视图辅助纯函数。
- `tests/position-manager.test.ts`、`tests/storage.test.ts`（新增）。

### 已知问题（截至第六阶段结束时）

- 真实 Obsidian 环境中的端到端交互（滚动落点、遮罩时序、多窗口）尚未手工回归；第六阶段结束时最新改动尚未重新跑类型检查/测试（已在第七阶段补跑并通过）。
- 侧栏点击锚点时，若文件未打开且存在多个同路径标签页，依赖 `findLeafShowingPath` 的选择顺序，属于可接受但非唯一的策略。
- 同一段落内的精细像素位置仅保存在阅读位置记录中；锚点跳转固定落在视口上方约 1/4 处，不保留创建时的段内偏移。

### 下一阶段

- 第七阶段：补充测试、修复、优化，产出最终可安装文件与中文 README，并整理交付说明。

---

## 第七阶段补充：真实 Obsidian 1.15.1 运行反馈修复

### 背景

v1.0.0 安装到真实仓库后，用户实测反馈三个问题：设置了锚点打开日记不自动跳转；不知道从哪里打开锚点列表；没有设置锚点的日记打开时没有回到上次阅读位置。

### 根因（在真实 Obsidian 1.15.1 中通过 CDP 诊断确认）

1. **滚动单位错配**：Obsidian 1.13+ 的 `MarkdownView.currentMode.getScroll()` / `applyScroll()` 的单位是 **0 基文档行号（可带小数）**，不是像素。旧代码把行号当像素用（如把 `37` 当像素滚动到顶部附近），导致恢复与跳转都不在正确位置。
2. **阅读模式虚拟化渲染**：`.markdown-preview-section` 只挂载视口附近若干区块，区块元素没有 `data-line`，旧版按 DOM 区块算像素的方案在阅读模式失效。阅读视图 `applyScroll` 的公开包装方法丢弃了渲染器的布尔返回值，在新文档尚未重新渲染时会静默什么都不做，旧代码却把它当作成功。
3. **启动恢复未拦截**：Obsidian 启动恢复工作区时，标签页在插件加载前已打开，不经过 `setViewState` 包装，因此既没有锚点跳转也没有阅读位置恢复。
4. **入口不明显**：锚点列表只有丝带书签图标与命令两个入口，且创建成功提示没有告诉用户在哪里打开。

### 修复内容

- **行号空间滚动**：`src/position-manager.ts` 新增 `getLineScroll` / `applyLineScroll` / `nudgePixelScroll` / `setPixelScroll`。`applyLineScroll` 在阅读模式直接调用渲染器 `applyScroll(line)` 并按 `true/false` 重试（每 50ms、最多 60 次），编辑模式调用 `currentMode.applyScroll(line)`；成功后按视口高度 25%（48–160px）做像素微调，使段落落在视口上方约 1/4 处。失败时阅读模式回退 `setEphemeralState({line})`，编辑模式回退 `editor.scrollIntoView`。
- **采集与恢复改为行号**：记录 `lineScroll`（视口顶部行号）、`blockDelta`（块内行偏移）、语义定位器 `top`，像素 `scroll` 与比例 `ratio` 仅兜底；恢复时同位置用 `lineScroll`，段落移动/改写用 `block.startLine + blockDelta`。
- **数据迁移**：`DATA_VERSION` 1 → 2；旧版 `scroll`（在 1.13+ 实际为行号）迁移为 `lineScroll`，`blockDelta` 清零、像素与比例清零；`tests/storage.test.ts`、`tests/anchor-manager.test.ts` 更新并新增迁移用例（共 38 个用例）。
- **启动与重试**：`src/main.ts` 新增 `handleStartupLeaf`（布局就绪后 350ms 补判定当前活动日记）、`handledTokens`、`inFlightLeaves`，`handleOpenedLeaf` 等待可滚动布局并最多重试 6 次；遮罩绝对超时 4000ms。
- **锚点列表入口**：窗口底部状态栏新增可点击的「🔖 锚点 N」（`updateStatusBar` 在文件切换、标签页激活、锚点增删改后刷新计数）；丝带按钮提示改为「日记锚点：打开锚点列表」；创建成功提示引导点击状态栏或书签图标；`styles.css` 追加状态栏样式。
- **阅读模式创建锚点**：优先用 `getLineScroll(view)` 映射到 `blockIndexAtLine`，旧 DOM 方案仅作兜底。

### 真实 Obsidian 1.15.1 验证结果

- 启动恢复（唯一锚点，编辑模式）：自动跳到锚点段落，无遮罩残留。
- 从其他文件打开唯一锚点日记：编辑模式（`scrollTop≈15311` / `getScroll≈540.5`）与阅读模式（`scrollTop=15273`，锚点段落位于视口 264–429px）均自动跳转。
- 无锚点恢复：阅读模式 `五月.md` 回到 60.5 行（`scrollTop=1881`）；编辑模式回到约 139 行。
- 2 个锚点：打开后不自动滚动，右侧栏自动展开并列出 2 条锚点。
- 阅读模式在第 100 行创建锚点：弹窗对应第 97–101 行段落，预填「1. 用什么理由来记住我」。
- 真实 v1 `data.json` 加载后自动迁移到 `dataVersion: 2`，锚点数量不变。

### 已知问题

- 阅读模式行号滚动会吸附到最近的已渲染区块边界，落点与目标行可能相差 1–4 行（随后像素微调仍把段落放在视口上方约 1/4）。
- 多标签页、弹出窗口、文件重命名/删除迁移、浅色主题等场景尚未在真实环境中逐项手工点击验证。
- 依赖 `currentMode` 与阅读模式渲染器 `renderer.applyScroll` 等内部接口，未来 Obsidian 版本变更时需适配（已做特性检测与兜底）。

### 追加优化：状态栏 / 丝带按钮改为开/关切换

- 需求：再次点击「日记锚点」按钮时关闭侧边栏，再点一次重新打开。
- 实现：`src/main.ts` 新增 `toggleSidebar()`——右侧栏中存在 `diary-anchor-view`、`workspace.rightSplit.collapsed === false` 且该视图面板可见（`containerEl.getClientRects().length > 0`）时调用 `rightSplit.collapse()` 收起；否则走原来的 `activateSidebar()`（创建/复用 leaf 并 `revealLeaf`，自动展开右侧栏）。状态栏「🔖 锚点 N」与丝带书签图标都绑定到 `toggleSidebar()`；命令「打开锚点侧栏」与模式一自动弹出仍调用 `activateSidebar()`，始终打开不收起。
- 边界：右侧栏展开但前面是其他标签（大纲等）时，点击会先把锚点栏切回前台而不是收起；再点一次才收起。
- 真实 Obsidian 1.15.1 验证（诊断实例 + CDP）：可见 → 点击收起（`collapsed: true`、宽 0）→ 再点展开（宽 200）→ 再点收起；丝带图标行为一致；右侧栏被大纲遮挡时点击先切回锚点栏，再点收起；启动仍自动跳到唯一锚点（`getScroll≈543.2`），真实 `data.json` 也已由用户重启后的插件自动迁移为 `version: 2`（11,129 字节）。
- 产物：`main.js` 82,565 字节，已重新打包 `dist/diary-anchor/` 并同步到真实仓库插件目录；README 同步更新。
