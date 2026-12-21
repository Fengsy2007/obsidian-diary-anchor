# 提交到 Obsidian 官方社区目录

> 适用时间：2026 年 12 月。官方已从「向 `obsidianmd/obsidian-releases` 提 PR」改为通过社区目录网页提交，旧教程里的 PR 流程已过时。

## 入口与账号

- 提交入口：<https://community.obsidian.md>
- 需要 **Obsidian 账号**登录，并在个人资料中**绑定 GitHub 账号**（用于验证仓库所有权）。
- 官方开发者文档：
  - <https://docs.obsidian.md/Plugins/Releasing/Submit+your+plugin>
  - <https://docs.obsidian.md/community-directory/developer-policies>
  - <https://docs.obsidian.md/community-directory/submission-requirements-for-plugins>

## 提交表单可直接使用的内容

| 字段 | 值 |
|---|---|
| Repository | `Fengsy2007/obsidian-diary-anchor` |
| Plugin ID | `diary-anchor` |
| Name | `Diary Reading Anchors` |
| Author | `Fengsy2007` |
| Description | `为每篇日记保存多个阅读锚点：无锚点恢复上次阅读位置，一个锚点自动跳转，多个锚点在右侧边栏选择跳转.` |

**显示名必须是纯英文 + 基本拉丁字母。** 官方命名指南明确：名称只能使用基本拉丁字母，除连字符/加号/括号外不允许标点、表情符号或特殊字符；每个插件名称必须唯一，不得包含 `Obsidian` 变体或 `Plugin` 一词。中文显示名（如「日记锚点」「日记阅读锚点」）会被直接拒绝，报「名称不允许出现在目录中」。因此 `manifest.json` 的 `name` 使用英文 `Diary Reading Anchors`，而 `id` 仍为 `diary-anchor`（与插件文件夹名一致，保证 `onExternalSettingsChange` 等方法可被正确调用）。

`id` 与英文名称均已在 `obsidianmd/obsidian-releases/community-plugins.json` 中确认未被占用（含 `Diary` 的仅有 Random Structural Diary，含 `Anchor` 的无），且不含 `obsidian`。描述 49 字符（≤250），以英文句点结尾。

## 提交前检查清单

- [x] 仓库公开，源码在 GitHub：`Fengsy2007/obsidian-diary-anchor`
- [x] 仓库根目录有 `README.md`、`LICENSE`、`manifest.json`
- [x] `manifest.json` 中 `version: 1.1.0`，Release tag 同为 `1.1.0`
- [x] Release `1.1.0` 附带 `main.js`、`manifest.json`、`styles.css`
- [x] `versions.json` 包含 `"1.1.0": "1.7.2"`（与 `minAppVersion` 一致；代码用到 `Workspace.revealLeaf`，@since 1.7.2）

> 审核反馈的处理方式：目录条目一旦 live，自动审核绑定的是当时的 tag（如 `1.0.0` / commit `703d4da`）。修改仓库代码后必须**发布递增版本的新 Release**（如 `1.0.1`），审核器才会重新读取；只推 main 或改动旧 Release 的描述都不会触发复审。
- [x] `isDesktopOnly: false`（支持桌面与移动端；无 Node.js / Electron 依赖、无正则 lookbehind）；无 `fundingUrl`
- [x] 命令 ID 为 `add-diary-anchor` / `open-anchor-sidebar`，未重复包含插件 ID
- [x] 无遥测、无联网请求、无广告、无自动更新、无混淆代码
- [x] MIT 许可证 + `THIRD-PARTY-NOTICES.md` 来源说明
- [x] 只读仓库内 Markdown，不修改日记正文；数据只保存在本仓库 `.obsidian/plugins/diary-anchor/data.json`
- [x] CI 通过（38 个测试，发布自检 17 项）

## 人工审核可能被问到的点

插件为保证「打开日记自动定位」的准确性，包装了 `WorkspaceLeaf.prototype.setViewState` 以拦截纯文件打开，并使用 `currentMode.getScroll()/applyScroll(line)` 获取/设置 Obsidian 的文档行号滚动位置；阅读视图渲染器未就绪时会重试。上述行为均只作用于 Obsidian 工作区视图，不联网、不修改日记正文、不访问仓库外文件，且都有像素滚动与原生 API 兜底。若审核要求调整，可回退为纯公开 API 或移除原型包装，代价是启动恢复精度下降。

## 提交后

1. 自动审核通常几分钟内给出结果；按提示修正仓库内容。
2. 若需要修改版本，更新仓库文件后发布**新版本** Release（递增版本号），不要只改旧 Release 的说明。
3. 审核通过后，插件会出现在 Obsidian「设置 → 第三方插件 → 浏览社区插件」和官网目录。
4. 以后只需发布新 GitHub Release，用户即可在 Obsidian 内直接更新；**不需要重新提交**。官方明确写道：只需提交初始版本（"You only need to submit the initial version of your plugin"）。

### 已发布条目的两种更新（2026-12 官方界面）

**A. 版本更新（让用户装到新版本）**

- 发布递增版本的 GitHub Release 即可，官方会定期自动扫描。当前 `1.1.0` Release 已发布，无需再次提交。
- 想立刻生效：登录 <https://community.obsidian.md> → 侧栏 **Plugins** → **Your entries** → 点开 **Diary Reading Anchors** → 右上角 **「...」→「Check for new releases」**。
- 若某次审核有 error 需修复：改好仓库后发新 Release，再用 **「...」→「Request review」** 强制立即复审。
- 用户侧：Obsidian → 设置 → 第三方插件 → 浏览/已安装插件 → 检查更新，即可装到 1.1.0。

**B. 目录页介绍文字更新（短描述 / 长描述）**

- 目录页顶部的 Short description 和 Overview 里的长描述是**目录自己存的文案**，改 GitHub README 不会自动同步到已发布的条目。
- 修改路径：登录 <https://community.obsidian.md> → **Plugins** → **Your entries** → 选中条目 → **Edit listing** → 修改 **Short description** / **Long description** → **Save**。
- Edit listing 可改：图标、短描述、长描述、分类、付款类型、截图（桌面最多 5 张 1200×800，移动端最多 5 张 900×1600，JPEG/PNG/WebP，单张 ≤5MB）。**不能**在这里改显示名或仓库地址。
- 官方条目页：<https://community.obsidian.md/plugins/diary-anchor>。当前该页仍显示旧介绍（顶部短描述是旧中文，Overview 长描述仍是「仅支持桌面版」的旧 README 快照），需要按上面的路径手动更新。

## 若仍提示「名称不允许出现在目录中」

先按命名指南逐条自查：**必须纯英文 + 基本拉丁字母，无标点（连字符/加号/括号除外）、无中文、无表情、无特殊字符，不含 `Obsidian` 变体或 `Plugin`，且唯一**。确认 `manifest.json` 的 `name` 实际已同步到**提交表单的 Name 字段和 Release 资源**（提交页面读取的是 Release 里的 manifest，不是仓库里的最新代码）。

若确认是唯一性冲突，保持 `id` 不变，依次尝试其他英文名：

1. `Diary Anchor Positions`
2. `Diary Reading Position Anchors`
3. `Diary Note Anchors`

仍冲突时再改 `description` 突出「reading position」而非泛化的「anchor」。每次修改 `manifest.json` 后都要重新执行 `npm run package`，递增版本号并发布新 Release（而不是改动旧 Release 的资源）。
