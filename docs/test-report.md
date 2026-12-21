# 第七阶段：测试、修复与交付报告

## 1. 测试环境

| 项目 | 值 |
|---|---|
| 操作系统 | Windows（Git Bash 环境） |
| Node.js / npm | v22.23.4 / 10.9.9 |
| TypeScript | ^5.9.3（strict + noImplicitOverride，`tsc --noEmit`） |
| 测试框架 | Node 内置 `node:test`，通过 `tsx` 直接运行 TypeScript 测试 |
| 打包 | esbuild ^0.28.2，CommonJS 单文件 |
| Obsidian 依赖 | `obsidian` ^1.16.0（仅类型，运行时由宿主提供） |

## 2. 自动化测试结果（最终一次执行）

```text
npx tsc --noEmit        → 通过，0 错误
npm test                → 38 tests / 14 suites / 38 pass / 0 fail
npm run build           → 通过，main.js 81,694 字节（约 80 KB）
npm run package         → 产出 dist/diary-anchor/（main.js、manifest.json、styles.css、README.md、LICENSE、THIRD-PARTY-NOTICES.md）
```

### 用例清单（38 项，全部通过）

**AnchorManager CRUD（2）**
- 留空名称时自动取段落开头文字命名
- 自定义名称，重命名与删除保持数据一致

**AnchorManager resolution（3）**
- 上方插入内容后重定位并更新基准
- 轻微改写的段落可被跟踪并更新保存的文本
- 段落被大幅改写时标记失效，而不是跳到错误段落

**sanitizeData（2）**
- 修复格式错误的记录并丢弃无效条目
- 非对象输入回退为空数据

**parseBlocks（2）**
- 解析标题、段落、列表、围栏代码块并保留物理行号
- 正确处理 CRLF 与字符偏移

**defaultAnchorName（2）**
- 取可见段落文本前 12 个字符
- 命名前去除列表标记

**locateBlock（7）**
- 未改动的段落精确命中
- 上方插入内容后仍找到原段落
- 重复段落通过前后文与标题消歧
- 轻微改写的段落通过模糊相似度命中
- 段落被重写时不猜测
- 支持被截断存储的长段落
- 极短锚点不使用模糊匹配

**blockIndexAtLine（1）**
- 光标行映射到所在或最近段落

**decideOpenMode（1）**
- 三种恢复模式严格分离（≥2 菜单、1 单锚点、0 阅读位置）

**clamp（1）**
- 将数值限制在闭区间内

**blockIndexForSectionLine（2）**
- 行号位于段落内部时找到对应段落
- 空行吸附到下一个段落，超出末尾时返回最后一个段落

**findBlockIndexForPreviewElement（5）**
- 无段落时返回 -1
- 优先使用 `data-line`，兼容 `data-line-start`
- 行号属性缺失或非法时回退到文本相似度（重复段落由滚动比例消歧）
- 渲染文本被截断或追加内容时仍能匹配
- 拒绝空白或无关文本

**Storage.load（3）**
- 无数据或非法数据时回退为空数据
- 修复损坏数据而不抛出异常
- v1 数据的阅读位置迁移为 v2 行号单位（旧 `scroll` → `lineScroll`，像素/比例清零）

**Storage writing（4）**
- 多次 `markDirty` 防抖合并为一次写入
- 并发冲刷串行化并最终保存最新快照
- 写入失败保留脏数据，下次冲刷成功
- 关闭时强制落盘且之后不再调度新写入

**Storage path maintenance（3）**
- 文件重命名时迁移锚点与阅读位置
- 文件夹重命名只迁移该前缀下的条目
- 删除文件或文件夹时清理对应条目

## 3. 第七阶段发现并修复的问题

| 问题 | 处理 |
|---|---|
| `tsc` 报 `onload/onunload/onOpen/onClose` 缺少 `override`、`TAbstractFile` 不能赋给 `TFile \| TFolder`、`WorkspaceLeaf` 无 `containerEl`、`EditorRange` 结构错误、`path` 可能为 null | 逐项修正，最终严格模式零错误 |
| 列表标记命名测试期望值写错（未计入列表项之间的空格） | 修正测试期望为 `Array.from("记得买牛奶和面包 还有鸡蛋").slice(0, 12).join("")` |
| 后台恢复的标签页在尚未布局时执行恢复会算错滚动位置 | 增加 `pendingActivation`：未就绪时延后到该标签页首次激活再判定；无保存位置时清除滚动抑制 |
| CodeMirror 虚拟滚动下，`findCmLineForBlock` 可能选中屏幕外的重复文本行 | 重写为仅接受评分 ≥0.8 的候选，并按到视口中心的距离消歧 |
| 侧栏未打开日记时，空状态标题仍写「当前日记没有锚点」 | 区分「未打开日记 / 当前日记没有锚点」，无日记时不再显示多余的底部说明 |
| 恢复动作本身触发滚动事件被误记为新的阅读位置 | 恢复前设置滚动抑制，完成后保留 450ms 抑制，并在采集入口再次检查 |
| 把纯函数留在 `position-manager.ts` 中导致依赖 `obsidian` 无法做单元测试 | 抽出 `src/view-utils.ts`（无 obsidian 依赖），`position-manager.ts` 继续重导出，保持调用方不变 |
| 缺少可安装目录的打包流程 | 新增 `scripts/package.mjs`（`npm run package`），校验产物非空并输出到 `dist/diary-anchor/` |

### 真实环境反馈后的修复（Obsidian 1.15.1 实测）

用户反馈「设置了锚点不起作用 / 不知道如何打开锚点列表 / 未设锚点时没有跳转上次阅读位置」后，在真实 Obsidian 1.15.1 中复现并修复：

| 问题 | 根因 | 处理 |
|---|---|---|
| 锚点不生效、阅读位置不恢复 | Obsidian 1.13+ 的 `currentMode.getScroll()/applyScroll()` 单位是**文档行号**，旧代码当成像素使用；且阅读模式为虚拟化渲染（只挂载视口附近区块，区块无 `data-line`），旧 DOM 方案找不到目标 | 全面改用行号空间：新增 `getLineScroll` / `applyLineScroll` / `setPixelScroll` / `nudgePixelScroll`；采集记录改为 `lineScroll + blockDelta + 语义定位器`，像素与比例仅兜底；`DATA_VERSION` 升为 2 并自动迁移 v1 数据 |
| 阅读模式打开带锚点日记时不跳转 | 阅读视图的公开 `applyScroll` 包装丢弃了渲染器的布尔返回值，且渲染器尚未切换到新文档时静默失败 | `applyLineScroll` 在阅读模式下直接调用渲染器 `applyScroll` 并按 `true/false` 重试（每 50ms，最多 60 次），再等待滚动稳定 |
| 启动后已打开的标签页不触发任何恢复 | Obsidian 恢复工作区时标签页在插件加载前已打开，不经过 `setViewState` 包装 | 新增 `handleStartupLeaf`：布局就绪后 350ms 对当前活动日记补做三模式判定；`handleOpenedLeaf` 增加就绪重试（最多 6 次）与 `handledTokens` 去重、`inFlightLeaves` 防重入 |
| 不知道如何打开锚点列表 | 入口只有丝带图标与命令，且提示不明显 | 底部状态栏常驻可点击的「🔖 锚点 N」（带计数、hover 高亮、无障碍标签）；创建成功提示直接告诉用户点状态栏或书签图标 |
| 锚点落点偏低、视口顶部定位不准 | 旧逻辑用 DOM 行计算像素并居中 | 行号滚动到目标行后再按视口高度 25%（48–160px）做像素微调；阅读模式落点约在视口上方 1/4 |

## 4. 交付物清单

| 路径 | 说明 |
|---|---|
| `main.js`（根目录） | 可直接使用的构建产物（与 `dist/diary-anchor/main.js` 一致） |
| `manifest.json` | 插件清单：`id: diary-anchor`，`version: 1.1.0`，`minAppVersion: 1.7.2`，`isDesktopOnly: false`（桌面 + 移动端） |
| `styles.css` | 侧栏、弹窗、遮罩样式（跟随 Obsidian 主题变量） |
| `dist/diary-anchor/` | 打包好的安装文件夹：把整个文件夹复制到 `<仓库>/.obsidian/plugins/diary-anchor/` 即可 |
| `src/` | 全部 TypeScript 源码（9 个模块） |
| `tests/` | 4 个测试文件、38 个用例 |
| `scripts/package.mjs` | 打包脚本 |
| `README.md` | 中文使用说明 + Windows 10/11 安装教程 + 开源复用说明 + 测试结果 |
| `THIRD-PARTY-NOTICES.md`、`LICENSE` | 第三方项目与许可证说明、MIT 许可证 |
| `docs/phase1-github-research.md` | 第一阶段调研报告 |
| `docs/phase-reports.md` | 第二至第六阶段状态报告 |
| `docs/test-report.md` | 本文件 |

## 5. 未完成/未验证事项与风险

1. **真实 Obsidian 运行时验证**：已在 Windows 上的 Obsidian 1.15.1 中用独立诊断实例（真实仓库副本 + 真实 v1 `data.json`，通过 CDP 驱动）验证了：启动恢复唯一锚点（编辑模式）、从其他文件打开唯一锚点日记（编辑模式与阅读模式自动跳转）、无锚点恢复阅读位置（阅读模式 60.5 行 / 编辑模式约 139 行）、2 个锚点打开不滚动并展开右侧栏、阅读模式在第 100 行位置创建锚点对应第 97–101 行段落、状态栏「锚点 N」与侧栏入口、v1 → v2 数据迁移。**尚未逐项手工点击验证**：多标签页并发切换、弹出窗口、重命名/删除锚点与文件迁移、浅色主题视觉、中文输入法弹窗交互，建议按 `README.md` 的手动测试清单抽查。
2. **依赖的内部/半公开接口**：`WorkspaceLeaf.setViewState` 原型包装、`currentMode.getScroll/applyScroll`、阅读模式渲染器 `renderer.applyScroll`（1.15.1 中返回布尔值）。已做特性检测与回退（`getScroll`/`scrollTop` 变化校验、像素 `scrollTop`、`setEphemeralState({line})`、`editor.scrollIntoView`），但 Obsidian 未来版本若调整这些实现，需要同步适配。
3. 阅读模式下按行滚动会吸附到离目标最近的已渲染区块边界，落点与目标行可能相差 1–4 行（像素微调后段落仍位于视口上方约 1/4 处）；编辑模式落点精确到行。
3. **经验阈值**：模糊匹配候选阈值 0.55、接受阈值 0.62 / 领先 0.06 / 高置信 0.84、候选去重 0.45 等为经验值；如真实日记中出现误判或漏判，可在 `src/locator.ts` 与 `src/view-utils.ts` 中调整并补充测试用例。
4. `AnchorRecord.scrollOffset` 字段为第一阶段方案预留，目前仅保存/清洗，不参与跳转落点。
5. 侧栏条目悬停操作按钮在触摸屏上不可用（右键菜单可用）——1.1.0 已在触屏下改为常显并放大点击区域，长按条目亦可呼出菜单。
