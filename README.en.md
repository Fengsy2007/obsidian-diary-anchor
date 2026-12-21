# Diary Reading Anchors 🔖

Read long documents without starting over each time.

A lightweight Obsidian plugin that saves multiple named anchors and reading positions in long Markdown notes, then picks the right behavior automatically when you reopen a note — on desktop and mobile (Android / iOS) alike.

[![CI](https://github.com/Fengsy2007/obsidian-diary-anchor/actions/workflows/ci.yml/badge.svg)](https://github.com/Fengsy2007/obsidian-diary-anchor/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![GitHub release](https://img.shields.io/github/v/release/Fengsy2007/obsidian-diary-anchor)](https://github.com/Fengsy2007/obsidian-diary-anchor/releases)

**Core behavior (exactly one, chosen by the note's anchor count):**

| Anchors | When you reopen the note |
|---|---|
| 0 | Restore the last reading position |
| 1 | Jump straight to that anchor |
| 2 or more | No auto-scroll; the anchor sidebar opens so you can choose |

**Good for:** journals and personal records, reading notes and study material, long articles and research documents, novel drafts and project documents — any long text you want to resume later.

Fully local and offline: it only reads/writes its own `data.json`, never touches your Markdown, and needs no account or network.

> The repo and command IDs keep `diary-anchor` for compatibility; the community-directory display name is **Diary Reading Anchors** (formerly "Diary Anchor"). Full Chinese manual: [README.md](README.md).
>
> Obsidian 1.7.2+ on desktop (Windows / macOS / Linux) and mobile (Android / iOS). Install from [GitHub Releases](https://github.com/Fengsy2007/obsidian-diary-anchor/releases).

## What it does

When a note is opened in a tab, the plugin picks exactly one behavior based on the number of anchors saved for that note:

| Anchors | Behavior |
|---|---|
| 2 or more | No auto-scroll; the anchor sidebar opens so you can pick one |
| Exactly 1 | Jump to that anchor automatically |
| 0 | Restore the last reading position, if one was saved |

Anchors are matched by normalized paragraph text, surrounding context and heading path, so they survive edits and moved paragraphs. Reading positions are stored per note and per view mode (source / reading) using Obsidian's line-based scroll value, with a pixel fallback.

## Install

1. Download `main.js`, `manifest.json` and `styles.css` from [GitHub Releases](https://github.com/Fengsy2007/obsidian-diary-anchor/releases).
2. Put the three files into `<your vault>/.obsidian/plugins/diary-anchor/`.
3. Restart Obsidian and enable **Diary Reading Anchors** under Settings → Community plugins.

Obsidian 1.7.2+ on desktop or mobile (Android / iOS). Tested on 1.15.1 (Windows) and on an Android emulator; on phones the sidebar is a drawer and rename/delete buttons stay visible because there is no hover.

## Add anchors and open the list

- **Add an anchor**: tap the **⋮ (more options)** menu at the top right of a note → **添加锚点** (works in both editing and reading mode; in reading mode it uses the first visible paragraph at the top of the viewport), or run the command **添加日记锚点**. On an empty anchor list you can also tap **+ 添加锚点**; on desktop right-click in the editor works too.
- **Open the anchor list**: tap **⋮ → 打开锚点列表**, the **🔖 锚点 N** item in the bottom status bar, or the bookmark ribbon icon. You can also run the command **打开锚点侧栏**.

## Privacy

All data stays in `<vault>/.obsidian/plugins/diary-anchor/data.json` on your machine. No network requests, no accounts, no telemetry, no database.

## Development

```bash
npm install
npm run typecheck
npm test
npm run build
npm run package     # writes dist/diary-anchor/
npm run check:release
```

See [README.md](README.md) for the full Chinese manual, [CONTRIBUTING.md](CONTRIBUTING.md) for contributions and [CHANGELOG.md](CHANGELOG.md) for release notes. Licensed under [MIT](LICENSE).
