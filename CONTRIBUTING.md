# 参与贡献

谢谢你的关注。这个项目很小，任何清晰的 bug 报告、文档修正或代码改进都有帮助。

## 报告 bug

用 GitHub Issues 提交，并尽量包含：

- Obsidian 版本、操作系统（桌面版 / Android / iOS）；
- 编辑模式（实时预览 / 源码 / 阅读）与涉及的日记段落类型；
- 复现步骤、期望行为、实际行为；
- 相关的控制台错误（开发者工具 → Console）。

**请不要在公开 issue 中粘贴日记正文、真实文件路径、`data.json` 或你的仓库截图。** 涉及隐私的问题请按 [SECURITY.md](SECURITY.md) 的方式私下反馈。

## 开发环境

要求 Node.js 18+：

```bash
git clone https://github.com/Fengsy2007/obsidian-diary-anchor.git
cd obsidian-diary-anchor
npm install
npm run typecheck
npm test
npm run build
npm run package
npm run check:release
```

`npm run dev` 可在修改 `src/` 时自动重新构建根目录的 `main.js`。

## 提交代码

1. 先开 issue 讨论较大的改动，避免重复工作。
2. 保持改动聚焦；不要引入运行时依赖（插件刻意保持轻量、离线）。
3. 不要提交 `node_modules/`、`main.js`、`dist/`、任何 `data.json` 或个人仓库文件；这些已被 `.gitignore` 覆盖或应手动避免。
4. 修改逻辑时补充/更新 `tests/` 中的纯逻辑测试；修改行为时同步更新 `README.md`。
5. 确保 `npm run typecheck`、`npm test`、`npm run build`、`npm run check:release` 全部通过后再发 PR，并说明验证过的 Obsidian 版本与视图模式。

## 发布版本

1. 更新 `CHANGELOG.md`、`package.json`、`manifest.json` 和 `versions.json` 中的版本信息（保持一致）。
2. 运行 `npm run package` 和 `npm run check:release`。
3. 创建同名 tag 和 GitHub Release，把 `main.js`、`manifest.json`、`styles.css` 作为 Release 资源上传（文件名必须完全一致）。
