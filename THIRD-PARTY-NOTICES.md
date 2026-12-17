# 第三方开源项目说明（THIRD-PARTY NOTICES）

「日记锚点（Diary Anchor）」的工程骨架与部分设计思路参考了以下开源项目。
本插件源码为重新编写的 TypeScript 实现；没有整包拷贝任何第三方代码。
如后续维护中引入或移植了具体代码片段，请在此处补充对应版权声明。

## 工程骨架

| 项目 | 许可证 | 用途 |
|---|---|---|
| [obsidianmd/obsidian-sample-plugin](https://github.com/obsidianmd/obsidian-sample-plugin) | 0BSD | `manifest.json`、`versions.json`、`esbuild.config.mjs`、`tsconfig.json` 的结构与 `ItemView` 注册方式 |
| [Obsidian API 类型定义 `obsidian`](https://www.npmjs.com/package/obsidian) | MIT | 仅作为开发依赖（类型），不随插件打包 |

`obsidian-sample-plugin` 的 0BSD 许可证允许无限制使用、修改与再分发，不要求署名；此处仍保留来源说明。

## 设计思路参考

| 项目 | 许可证 | 参考内容 |
|---|---|---|
| [Quincy-Leo/obsidian-simply-scroll-next](https://github.com/Quincy-Leo/obsidian-simply-scroll-next)（原版 [HornatX/simply-scroll](https://github.com/HornatX/simply-scroll)） | MIT | 通过包装 `WorkspaceLeaf.setViewState` 在打开前预注入滚动位置、打开时用 CSS class 遮罩防闪烁、滚动采集防抖、滚动期间抑制写回、重命名/删除时迁移数据 |
| [Laznology/text-bookmarks](https://github.com/Laznology/text-bookmarks) | 0BSD | 基于文本的锚点模型、用文本相似度重新定位被编辑过的段落、侧边栏 `ItemView` 列表与编辑/阅读两种模式的跳转思路 |
| [Saktawdi/obsidian-last-position](https://github.com/Saktawdi/obsidian-last-position) | MIT | 跳转失败后的重试调度、删除锚点的确认弹窗、按标签页记录位置 |
| [dy-sh/obsidian-remember-cursor-position](https://github.com/dy-sh/obsidian-remember-cursor-position) | MIT | 按文件记录位置、排除列表与数据清理的思路 |
| [WesternGua/obsidian-remember-reading-position](https://github.com/WesternGua/obsidian-remember-reading-position) | MIT | 按「源码 / 阅读」模式分别记录滚动位置，语义位置加像素兜底的概念 |
| [aisahpA/obsidian-position-restore](https://github.com/aisahpA/obsidian-position-restore) | MIT | 位置恢复的交互参考（未直接采用其功能范围） |

## 各参考项目许可证说明

本项目的许可证为 MIT，详见根目录下的 `LICENSE` 文件。

本文件列出的第三方项目分为工程结构参考与设计思路参考两类。列出某个项目，仅表示其对本项目的开发过程提供过参考，不代表本项目包含该项目的源代码。

- **MIT**：允许使用、复制、修改、合并、发布、分发、再许可及销售软件及其副本。在分发包含该软件或其重要部分的副本时，须附带原版权声明和许可声明。本项目仅参考相关项目的设计思路，未直接复制其源代码。如未来引入或移植其代码，将在本文件中注明来源，并附带相应的完整许可证文本及版权声明。
- **0BSD**：允许自由使用、修改和分发，不要求署名。本项目仍保留来源说明，以尊重原作者的工作。

### 开源与独立实现声明

本项目以独立编写的 TypeScript 源码为主体，没有整包复制或直接 Fork 上述第三方插件。

部分工程配置、API 使用方式及功能设计参考了上述公开项目。具体参考范围已在前文逐项列出。

如果未来维护过程中引入第三方源代码、代码片段或其他受许可证约束的内容，将及时更新本文件，明确标注对应来源、版权信息及适用许可证。

## 运行时依赖

发布包 `dist/diary-anchor/` 中的 `main.js` 仅依赖 Obsidian 桌面端提供的内置模块（`obsidian`、`electron`、CodeMirror 等），不包含任何 npm 运行时依赖，不需要联网。
