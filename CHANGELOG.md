# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [1.0.1] - 2026-12-17

### Changed

- Plugin display name is now the English `Diary Reading Anchors` to comply with the community directory naming rules (English name, basic Latin letters only).
- `minAppVersion` raised to 1.7.2 to match the `Workspace.revealLeaf` API used by the code; `versions.json` updated accordingly.

## [1.0.0] - 2026-12-15

### Added

- Three strictly separated open modes: 0 anchors restore the last reading position, 1 anchor jumps automatically, 2+ anchors open the right sidebar without auto-scrolling.
- Manual anchors with names, text/context/heading based relocation, rename, delete and stale detection.
- Native right-sidebar ItemView listing anchors of the current note, with keyboard navigation.
- Always-visible status bar entry (**🔖 锚点 N**) and ribbon bookmark button; clicking again collapses the sidebar.
- Automatic reading-position capture per note and per view mode, with rename/delete/move data migration.
- v1 → v2 data migration for reading positions.
- Unit tests (38 cases across 14 suites), GitHub Actions CI and a release-artifact check script.
- Chinese and short English README, MIT license and third-party notices.

### Fixed

- Reading positions and anchor jumps used Obsidian's **line-based** scroll value as if it were pixels, causing wrong landing positions; all scroll logic now uses `currentMode.getScroll()/applyScroll(line)` with a pixel fallback.
- Reading mode is virtualized and its public `applyScroll` wrapper silently does nothing while a new document is still rendering; the plugin now checks the renderer's boolean result and retries until the view is ready.
- Notes already open at startup bypassed the open interception; a delayed startup decision now applies the same three-mode logic.
- No obvious way to open the anchor list: status bar and improved ribbon/tooltip hints were added.
