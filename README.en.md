# Diary Reading Anchors — Long-form Reading Anchors for Obsidian

[![CI](https://github.com/Fengsy2007/obsidian-diary-anchor/actions/workflows/ci.yml/badge.svg)](https://github.com/Fengsy2007/obsidian-diary-anchor/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A lightweight, offline Obsidian desktop plugin built for **long-form reading**. It keeps named reading anchors in any Markdown note so you always resume exactly where you left off — no more scrolling through long documents to find your place. It never edits your Markdown and never sends your data anywhere.

## Made for long documents

Despite the name, this plugin works with **any Markdown note**, not just diaries. It is especially useful for:

- **Journals & diaries** — continue yesterday's entry at the exact paragraph.
- **Development & research reports** — mark key sections and jump straight back to the implementation or conclusion you were reading.
- **Long-term logs** — project journals, lab notebooks, reading notes and habit trackers that grow over months.
- **Technical docs & manuals**, **novels & papers** — drop multiple anchors and move between them instantly.

> The display name is "Diary Reading Anchors" (formerly "Diary Anchor"); the repo and command IDs keep `diary-anchor` for compatibility. The plugin itself is note-agnostic.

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
