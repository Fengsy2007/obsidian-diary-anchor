# 安全与隐私

## 支持范围

当前支持版本：1.0.x。旧版本请升级到最新版后再反馈问题。

## 报告安全问题

如果发现安全漏洞，请通过 GitHub 的「Report a vulnerability」（Security → Advisories → New draft advisory）私下反馈，或直接在仓库中给维护者发私信。请**不要**在公开 issue 中披露漏洞细节。

反馈时请附上：受影响的版本、Obsidian 版本、复现方式、可能的影响。不要贴入日记正文、真实路径或 `data.json` 内容。

## 本项目的数据边界

- 插件完全离线运行，不发起网络请求、不包含遥测或统计代码。
- 所有数据只保存在本地仓库的 `.obsidian/plugins/diary-anchor/data.json`。
- 插件只读日记 Markdown 以解析段落，不会修改日记正文。
- 发布包只包含 `main.js`、`manifest.json`、`styles.css` 及说明文档，不包含任何个人数据。

如果你在Release或源码中发现了不符合上述边界的行为，请按上面的方式反馈。
