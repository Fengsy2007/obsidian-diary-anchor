import { App, MarkdownView, WorkspaceLeaf } from "obsidian";
import type DiaryAnchorPlugin from "./main";
import {
  type Block,
  blockIndexAtLine,
  compactLineText,
  compactText,
  createLocator,
  locateBlock,
  parseBlocks,
} from "./locator";
import type { PositionRecord, ViewMode } from "./types";
import { clamp, delay, findBlockIndexForPreviewElement } from "./view-utils";

export { clamp, delay, findBlockIndexForPreviewElement } from "./view-utils";

const SCROLL_DEBOUNCE_MS = 300;
const SAVE_DELAY_MS = 1500;
const DEFAULT_VIEWPORT_POS = 56;

export function getViewMode(view: MarkdownView): ViewMode {
  return view.getMode() === "preview" ? "preview" : "source";
}

export function getScroller(view: MarkdownView, mode: ViewMode = getViewMode(view)): HTMLElement | null {
  if (mode === "preview") {
    return (
      view.containerEl.querySelector<HTMLElement>(".markdown-preview-view") ??
      view.containerEl.querySelector<HTMLElement>(".markdown-reading-view")
    );
  }
  return view.containerEl.querySelector<HTMLElement>(".cm-scroller");
}

interface InternalMode {
  getScroll?: () => number | null;
  applyScroll?: (scroll: number) => unknown;
  /** Reading view only: the renderer whose applyScroll reports success/failure. */
  renderer?: { applyScroll?: (scroll: number) => unknown };
}

function getInternalMode(view: MarkdownView): InternalMode {
  return view.currentMode as unknown as InternalMode;
}

/**
 * Obsidian's logical (line-based) scroll position: a 0-based document line
 * number that may be fractional. Both the editor and the reading view expose
 * it through `currentMode.getScroll()` / `currentMode.applyScroll(line)`.
 * Returns null while the view is not ready or when unavailable.
 */
export function getLineScroll(view: MarkdownView): number | null {
  const internal = getInternalMode(view);
  if (typeof internal.getScroll !== "function") return null;
  try {
    const value = internal.getScroll();
    if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, value);
  } catch {
    // fall through
  }
  return null;
}

async function waitForScrollSettle(scroller: HTMLElement, timeoutMs = 600): Promise<void> {
  const started = performance.now();
  let last = scroller.scrollTop;
  let stable = 0;
  while (performance.now() - started < timeoutMs) {
    await delay(30);
    const now = scroller.scrollTop;
    if (Math.abs(now - last) < 0.5) {
      stable++;
      if (stable >= 2) return;
    } else {
      stable = 0;
      last = now;
    }
  }
}

/**
 * Scrolls so that the given 0-based document line sits at the top of the
 * viewport. Uses the view's own line-based applyScroll, which also drives the
 * virtualized reading view in current Obsidian versions. Retries while the
 * reading view is still rendering; returns false when line scrolling is not
 * available (the caller then falls back to pixel scrolling).
 */
export async function applyLineScroll(view: MarkdownView, mode: ViewMode, line: number): Promise<boolean> {
  const internal = getInternalMode(view);
  if (typeof internal.applyScroll !== "function") return false;
  const scroller = getScroller(view, mode);
  if (!scroller) return false;
  const target = Math.max(0, Number.isFinite(line) ? line : 0);
  // The reading view's public applyScroll wrapper drops the renderer's boolean
  // result, and silently does nothing while the renderer still holds the
  // previous document. Call the renderer directly when available so we can
  // tell "not rendered yet" (false) apart from "applied" (true).
  const renderer = mode === "preview" ? internal.renderer : undefined;
  const useRenderer = Boolean(renderer && typeof renderer.applyScroll === "function");
  for (let attempt = 0; attempt < 60; attempt++) {
    const beforeLine = getLineScroll(view);
    const beforeTop = scroller.scrollTop;
    let result: unknown;
    try {
      result = useRenderer
        ? renderer!.applyScroll!(target)
        : internal.applyScroll(target);
    } catch {
      return false;
    }
    if (result === false) {
      // Not ready yet (text not parsed, sections not measured, or previous
      // document still rendered); wait and try again.
      await delay(50);
      continue;
    }
    if (useRenderer || mode === "source") {
      // renderer.applyScroll() === true confirms the scroll was written; the
      // editor's applyScroll has no return value but is reliable once the
      // view is laid out.
      await waitForScrollSettle(scroller);
      return true;
    }
    // Reading view without access to renderer internals: verify that the
    // scroll actually moved (or reached the requested line) before accepting.
    await delay(30);
    const afterLine = getLineScroll(view);
    const afterTop = scroller.scrollTop;
    if (
      (afterLine !== null && Math.abs(afterLine - target) <= 6) ||
      Math.abs(afterTop - beforeTop) >= 0.5 ||
      (beforeLine !== null && afterLine !== null && Math.abs(afterLine - beforeLine) > 0.25)
    ) {
      await waitForScrollSettle(scroller);
      return true;
    }
    await delay(40);
  }
  return false;
}

/** Shifts the current pixel scroll by `deltaPx` (positive scrolls down). */
export function nudgePixelScroll(view: MarkdownView, mode: ViewMode, deltaPx: number): void {
  const scroller = getScroller(view, mode);
  if (!scroller) return;
  const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
  const next = clamp(scroller.scrollTop + deltaPx, 0, maxScroll);
  if (Math.abs(next - scroller.scrollTop) >= 0.5) scroller.scrollTop = next;
}

/** Sets the pixel scroll directly (fallback when line scrolling is unavailable). */
export function setPixelScroll(view: MarkdownView, mode: ViewMode, value: number): void {
  const scroller = getScroller(view, mode);
  if (!scroller) return;
  const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
  const next = clamp(value, 0, maxScroll);
  if (Number.isFinite(next)) scroller.scrollTop = next;
}

export async function getViewContent(app: App, view: MarkdownView): Promise<string> {
  const file = view.file;
  if (getViewMode(view) === "source" && view.editor) {
    try {
      return view.editor.getValue();
    } catch {
      // some views do not expose an editor; fall through
    }
  }
  if (file) {
    try {
      return await app.vault.cachedRead(file);
    } catch {
      // fall through
    }
  }
  try {
    return view.getViewData() ?? view.editor?.getValue() ?? "";
  } catch {
    return "";
  }
}

function waitForScrollableLayout(view: MarkdownView, mode: ViewMode, timeoutMs = 700): Promise<void> {
  return new Promise((resolve) => {
    const started = Date.now();
    const tick = (): void => {
      const scroller = getScroller(view, mode);
      if (scroller && scroller.clientHeight > 0) {
        resolve();
        return;
      }
      if (Date.now() - started >= timeoutMs) {
        resolve();
        return;
      }
      window.setTimeout(tick, 30);
    };
    tick();
  });
}

/**
 * Captures ordinary reading positions and jumps to blocks in edit/reading views.
 * Positions are stored per file and per view mode; scroll writes are rare and debounced.
 */
export class PositionManager {
  private readonly timers = new Map<WorkspaceLeaf, number>();
  private readonly timerPaths = new Map<WorkspaceLeaf, string>();
  private readonly captureChains = new WeakMap<WorkspaceLeaf, Promise<void>>();
  private readonly suppressUntil = new WeakMap<WorkspaceLeaf, number>();

  constructor(private readonly plugin: DiaryAnchorPlugin) {}

  suppressLeaf(leaf: WorkspaceLeaf, durationMs: number): void {
    this.suppressUntil.set(leaf, Date.now() + Math.max(0, durationMs));
  }

  clearSuppression(leaf: WorkspaceLeaf): void {
    this.suppressUntil.delete(leaf);
  }

  isSuppressed(leaf: WorkspaceLeaf): boolean {
    return (this.suppressUntil.get(leaf) ?? 0) > Date.now();
  }

  handleScrollEvent(evt: Event): void {
    const target = evt.target as Element | null;
    if (!target || typeof target.classList?.contains !== "function") return;
    const isScroller =
      target.classList.contains("cm-scroller") ||
      target.classList.contains("markdown-reading-view") ||
      target.classList.contains("markdown-preview-view");
    if (!isScroller) return;

    const leaf = this.findLeafForElement(target);
    if (!leaf) return;
    const view = leaf.view;
    if (!(view instanceof MarkdownView) || !view.file) return;
    if (this.isSuppressed(leaf) || this.isPopoverLeaf(leaf)) return;
    this.scheduleCapture(leaf, view.file.path);
  }

  private findLeafForElement(element: Element): WorkspaceLeaf | null {
    for (const leaf of this.plugin.app.workspace.getLeavesOfType("markdown")) {
      if (leaf.view instanceof MarkdownView && leaf.view.containerEl.contains(element)) {
        return leaf;
      }
    }
    return null;
  }

  private isPopoverLeaf(leaf: WorkspaceLeaf): boolean {
    const root = leaf.view?.containerEl;
    return !!root?.closest(".popover, .hover-popover, .suggestion-container");
  }

  private scheduleCapture(leaf: WorkspaceLeaf, path: string): void {
    const existing = this.timers.get(leaf);
    if (existing !== undefined) window.clearTimeout(existing);
    const timer = window.setTimeout(() => {
      if (this.timers.get(leaf) !== timer) return;
      this.timers.delete(leaf);
      this.timerPaths.delete(leaf);
      const view = leaf.view;
      if (!(view instanceof MarkdownView) || view.file?.path !== path) return;
      if (this.isSuppressed(leaf)) return;
      void this.queueCapture(leaf);
    }, SCROLL_DEBOUNCE_MS);
    this.timers.set(leaf, timer);
    this.timerPaths.set(leaf, path);
  }

  private queueCapture(leaf: WorkspaceLeaf): Promise<void> {
    const previous = this.captureChains.get(leaf) ?? Promise.resolve();
    const next = previous
      .catch(() => undefined)
      .then(() => this.captureLeafNow(leaf));
    this.captureChains.set(
      leaf,
      next.catch(() => undefined),
    );
    return next;
  }

  private async captureLeafNow(leaf: WorkspaceLeaf): Promise<void> {
    if (this.isSuppressed(leaf)) return;
    const view = leaf.view;
    if (!(view instanceof MarkdownView) || !view.file) return;
    const path = view.file.path;
    const mode = getViewMode(view);

    let content: string;
    try {
      content = await getViewContent(this.plugin.app, view);
    } catch {
      return;
    }

    if (this.isSuppressed(leaf)) return;
    const currentView = leaf.view;
    if (
      !(currentView instanceof MarkdownView) ||
      currentView.file?.path !== path ||
      getViewMode(currentView) !== mode
    ) {
      return;
    }

    const scroller = getScroller(currentView, mode);
    if (!scroller || scroller.clientHeight <= 0) return;
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    const scroll = clamp(scroller.scrollTop, 0, maxScroll || Number.MAX_SAFE_INTEGER);
    const ratio = maxScroll > 0 ? clamp(scroll / maxScroll, 0, 1) : 0;
    const blocks = parseBlocks(content);
    if (blocks.length === 0) return;

    let index = -1;
    let blockDelta = 0;
    let lineScroll: number | null = getLineScroll(currentView);
    if (lineScroll !== null) {
      // Obsidian reports the logical line at the top of the viewport; the block
      // containing that line is the position's semantic anchor.
      index = blockIndexAtLine(blocks, Math.floor(lineScroll));
      if (index < 0 || index >= blocks.length) return;
      blockDelta = Math.max(0, lineScroll - blocks[index].startLine);
    } else {
      // Older build without line-based scroll: fall back to DOM inspection.
      const detected =
        mode === "preview"
          ? this.detectPreviewTop(scroller, blocks, scroll, ratio)
          : this.detectSourceTop(scroller, blocks, content, scroll, ratio);
      if (!detected || detected.index < 0 || detected.index >= blocks.length) return;
      index = detected.index;
      blockDelta = 0;
      lineScroll = blocks[index].startLine;
    }

    const record: PositionRecord = {
      top: createLocator(blocks, index),
      blockDelta,
      lineScroll,
      scroll,
      ratio,
      updatedAt: Date.now(),
    };

    const positions = this.plugin.storage.data.positions;
    const existing = positions[path]?.[mode];
    if (
      existing &&
      Math.abs(existing.scroll - record.scroll) <= 1 &&
      Math.abs(existing.lineScroll - record.lineScroll) <= 0.05 &&
      existing.top.offset === record.top.offset &&
      existing.top.text === record.top.text &&
      Math.abs(existing.ratio - record.ratio) <= 0.001
    ) {
      return;
    }

    let entry = positions[path];
    if (!entry) {
      entry = {};
      positions[path] = entry;
    }
    entry[mode] = record;
    this.plugin.storage.markDirty(SAVE_DELAY_MS);
  }

  private detectPreviewTop(
    scroller: HTMLElement,
    blocks: Block[],
    scroll: number,
    ratio: number,
  ): { index: number; delta: number } | null {
    const scrollerRect = scroller.getBoundingClientRect();
    const hintIndex = clamp(Math.floor(ratio * blocks.length), 0, blocks.length - 1);
    if (scrollerRect.height <= 0) {
      return { index: hintIndex, delta: 0 };
    }

    const sections = Array.from(
      scroller.querySelectorAll<HTMLElement>(".markdown-preview-section > div"),
    ).filter((el) => el.offsetHeight > 0);
    if (sections.length === 0) {
      return { index: hintIndex, delta: 0 };
    }

    const topY = scrollerRect.top + 1;
    let section = sections.find((el) => {
      const rect = el.getBoundingClientRect();
      return rect.height > 0 && rect.bottom > topY + 1;
    });
    if (!section) section = sections[sections.length - 1];

    const rect = section.getBoundingClientRect();
    const index = findBlockIndexForPreviewElement(section, blocks, ratio);
    if (index < 0) {
      return { index: hintIndex, delta: 0 };
    }
    const delta = clamp(scrollerRect.top - rect.top, 0, Math.max(0, rect.height));
    void scroll;
    return { index, delta };
  }

  private detectSourceTop(
    scroller: HTMLElement,
    blocks: Block[],
    content: string,
    scroll: number,
    ratio: number,
  ): { index: number; delta: number } | null {
    const totalLines = Math.max(1, content.split(/\r\n|\r|\n/).length);
    const hintLine = Math.round(ratio * Math.max(0, totalLines - 1));
    const fallbackIndex = blockIndexAtLine(blocks, hintLine);
    const scrollerRect = scroller.getBoundingClientRect();
    if (scrollerRect.height <= 0) {
      return { index: fallbackIndex, delta: 0 };
    }

    const lines = Array.from(scroller.querySelectorAll<HTMLElement>(".cm-line")).filter(
      (el) => el.offsetHeight > 0,
    );
    if (lines.length === 0) {
      return { index: fallbackIndex, delta: 0 };
    }
    const topY = scrollerRect.top + 2;
    const lineEl = lines.find((el) => {
      const rect = el.getBoundingClientRect();
      return rect.height > 0 && rect.bottom > topY;
    });
    if (!lineEl) {
      return { index: fallbackIndex, delta: 0 };
    }

    const rect = lineEl.getBoundingClientRect();
    const textContent = lineEl.textContent ?? "";
    const targets = [compactText(textContent), compactLineText(textContent)].filter(
      (value) => value.length >= 2,
    );
    let bestIndex = -1;
    let bestDistance = Number.POSITIVE_INFINITY;
    if (targets.length > 0) {
      for (let i = 0; i < blocks.length; i++) {
        const compact = blocks[i].compact;
        if (!compact) continue;
        let matched = false;
        for (const target of targets) {
          if (compact.includes(target)) {
            matched = true;
            break;
          }
          if (compact.length >= 2 && target.includes(compact)) {
            matched = true;
            break;
          }
        }
        if (!matched) continue;
        const distance = Math.abs(blocks[i].startLine - hintLine);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestIndex = i;
        }
      }
    }
    const index = bestIndex >= 0 ? bestIndex : fallbackIndex;
    if (index < 0) return null;
    const delta = clamp(scrollerRect.top + 2 - rect.top, 0, Math.max(0, rect.height));
    void scroll;
    return { index, delta };
  }

  /** Captures the leaf immediately (used before switching files, on blur, and on unload). */
  async flushLeaf(leaf: WorkspaceLeaf): Promise<void> {
    const timer = this.timers.get(leaf);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      this.timers.delete(leaf);
      this.timerPaths.delete(leaf);
    }
    if (this.isSuppressed(leaf)) return;
    const view = leaf.view;
    if (!(view instanceof MarkdownView) || !view.file) return;
    try {
      await this.queueCapture(leaf);
    } catch (error) {
      console.error("[diary-anchor] Failed to capture reading position", error);
    }
  }

  async flushAll(): Promise<void> {
    const leaves = this.plugin.app.workspace.getLeavesOfType("markdown");
    await Promise.all(
      leaves.map((leaf) =>
        this.flushLeaf(leaf).catch((error) => {
          console.error("[diary-anchor] Failed to flush leaf", error);
        }),
      ),
    );
  }

  /**
   * Restores the saved ordinary position for the active view.
   *
   * Order:
   * 1. Same paragraph still at the same place -> restore the exact line scroll.
   * 2. Paragraph moved or lightly edited -> scroll to `block.startLine + blockDelta`
   *    in Obsidian's line space (preserves the offset inside the paragraph).
   * 3. Pixel scroll fallback (same place) -> scroll ratio -> raw pixel scroll.
   */
  async restoreSavedPosition(leaf: WorkspaceLeaf): Promise<boolean> {
    const view = leaf.view;
    if (!(view instanceof MarkdownView) || !view.file) return false;
    const path = view.file.path;
    const mode = getViewMode(view);
    const saved = this.plugin.storage.data.positions[path]?.[mode];
    if (!saved) return false;

    this.suppressLeaf(leaf, 3000);
    await waitForScrollableLayout(view, mode);

    let content: string;
    try {
      content = await getViewContent(this.plugin.app, view);
    } catch {
      return false;
    }
    const currentView = leaf.view;
    if (
      !(currentView instanceof MarkdownView) ||
      currentView.file?.path !== path ||
      getViewMode(currentView) !== mode ||
      this.timers.get(leaf) !== undefined // never fight an active user scroll
    ) {
      return false;
    }

    const scroller = getScroller(currentView, mode);
    const maxScroll = scroller ? Math.max(0, scroller.scrollHeight - scroller.clientHeight) : 0;
    const blocks = parseBlocks(content);
    const result = locateBlock(saved.top, blocks);

    if (result.status !== "unresolved" && result.blockIndex >= 0 && result.blockIndex < blocks.length) {
      const block = blocks[result.blockIndex];
      const samePlace =
        result.status === "exact" &&
        block.startLine === saved.top.line &&
        block.start === saved.top.offset;

      let targetLine: number | null = null;
      if (samePlace && Number.isFinite(saved.lineScroll)) {
        targetLine = saved.lineScroll;
      } else if (!samePlace) {
        const span = Math.max(0, block.endLine - block.startLine);
        const delta = clamp(saved.blockDelta, 0, span + 1);
        targetLine = block.startLine + delta;
      }

      if (targetLine !== null && (await applyLineScroll(currentView, mode, targetLine))) {
        this.suppressLeaf(leaf, 700);
        return true;
      }
      if (samePlace && scroller) {
        setPixelScroll(currentView, mode, saved.scroll);
        this.suppressLeaf(leaf, 700);
        return true;
      }
    }

    if (scroller) {
      const target = saved.ratio > 0 ? saved.ratio * maxScroll : saved.scroll;
      setPixelScroll(currentView, mode, target);
      this.suppressLeaf(leaf, 700);
      return true;
    }
    return false;
  }

  /**
   * Jumps so that the block top sits `viewportPos` pixels below the viewport
   * top. Works in both edit mode and the (virtualized) reading view by using
   * Obsidian's line-based scrolling and then nudging the pixel offset.
   */
  async jumpToBlock(
    view: MarkdownView,
    block: Block,
    blocks: Block[],
    viewportPos = DEFAULT_VIEWPORT_POS,
  ): Promise<boolean> {
    void blocks;
    const mode = getViewMode(view);
    const scroller = getScroller(view, mode);
    if (!scroller) return false;

    if (await applyLineScroll(view, mode, block.startLine)) {
      if (viewportPos !== 0) nudgePixelScroll(view, mode, -viewportPos);
      return true;
    }

    // Fallback for views without line-based scrolling.
    if (mode === "preview") {
      try {
        view.setEphemeralState({ line: block.startLine });
        return true;
      } catch {
        return false;
      }
    }
    try {
      view.editor.scrollIntoView(
        { from: { line: block.startLine, ch: 0 }, to: { line: block.startLine, ch: 0 } },
        true,
      );
      return true;
    } catch {
      return false;
    }
  }
}
