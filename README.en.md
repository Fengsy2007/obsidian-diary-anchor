# Diary Anchor 🔖

Read long documents without starting over each time.

A lightweight Obsidian plugin for managing reading positions and named anchors in long Markdown notes.

[![CI](https://github.com/Fengsy2007/obsidian-diary-anchor/actions/workflows/ci.yml/badge.svg)](https://github.com/Fengsy2007/obsidian-diary-anchor/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**Good for:**

- Journals and personal records
- Reading notes and study material
- Long articles and research documents
- Novel drafts and project documents

Lightweight, local, and focused on the reading experience.

> The community-directory display name is **Diary Reading Anchors** (formerly "Diary Anchor"); the repo and command IDs keep `diary-anchor` for compatibility. See [README.md](README.md) for the full Chinese manual.
>
> Desktop Obsidian 1.7.2+ required. All data stays in `<vault>/.obsidian/plugins/diary-anchor/data.json` — no network, no accounts, no telemetry, and your Markdown is never modified.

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

Desktop Obsidian 1.7.2+ is required (tested on 1.15.1, Windows). Mobile is not supported.

## Find the anchor list

Click the **🔖 锚点 N** item in the bottom status bar or the bookmark ribbon icon to show / hide the right sidebar. You can also run the command **打开锚点侧栏**.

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
