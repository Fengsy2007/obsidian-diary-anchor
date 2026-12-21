# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [1.1.0] - 2026-12-21

### Added

- Mobile support for Android and iOS: `isDesktopOnly` is now `false`. The plugin uses only `loadData`/`saveData` and Web APIs, with no Node.js or Electron dependency, so it runs in the mobile WebView.
- The note's rightmost "⋮" (more options) menu now starts with **添加锚点** and **打开锚点列表** (injected via `MarkdownView.prototype.onPaneMenu` for `source === "more-options"`, section `pane`, restored on unload), so both actions are reachable on phones without the command palette.
- **+ Add anchor** is now pinned at the top of the anchor sidebar and stays visible even when anchors already exist, so adding a second anchor no longer requires the command palette.
- **Quick add anchor** command (`add-anchor-quick`) creates an anchor with its auto name in one step, skipping the naming dialog; rename later from the sidebar pencil button.
- Reading mode: right-click (desktop) or long-press (mobile) on a rendered paragraph now offers **在此添加锚点** / **添加并命名…**, anchoring the exact paragraph under the cursor or finger instead of only the viewport top.

### Changed

- Anchor list rename/delete buttons stay visible on touch screens (no hover) and have finger-sized hit targets; iOS safe-area padding and 16px input font avoid notch overlap and Safari auto-zoom.
- Tapping the status bar / ribbon on mobile now reveals the anchor sidebar directly (mobile sidebars are drawers with no stable `collapse()`), while desktop keeps the open/close toggle.
- Item context menus use coordinate-based positioning so long-press works on touch; empty-state and success messages no longer assume a right-click.
- Manifest description is now English and action-oriented for the community directory.
- The command palette entry falls back to the last active Markdown leaf when the sidebar itself is the active leaf, so anchors can still be created on mobile. The empty anchor list shows a single "+ Add anchor" button (no other hints); the top-of-sidebar button was removed for a cleaner header.
- Adding an anchor works in both editing and reading mode from the "⋮" menu and the command: in editing mode it uses the cursor's paragraph, in reading mode the first paragraph visible at the top of the viewport.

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
