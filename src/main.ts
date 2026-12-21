import {
  type Editor,
  MarkdownView,
  type MarkdownFileInfo,
  Menu,
  Notice,
  Platform,
  Plugin,
  TAbstractFile,
  TFile,
  TFolder,
  WorkspaceLeaf,
  setIcon,
  type ViewState,
} from "obsidian";
import { AnchorManager } from "./anchor-manager";
import {
  type Block,
  blockIndexAtLine,
  defaultAnchorName,
  parseBlocks,
} from "./locator";
import { PromptModal } from "./modals";
import {
  clamp,
  PositionManager,
  delay,
  findBlockIndexForPreviewElement,
  getLineScroll,
  getScroller,
  getViewContent,
  getViewMode,
} from "./position-manager";
import { DiaryAnchorView } from "./sidebar-view";
import { Storage } from "./storage";
import {
  VIEW_TYPE_DIARY_ANCHOR,
  decideOpenMode,
  type AnchorRecord,
  type ViewMode,
} from "./types";

type SetViewStateFn = (
  this: WorkspaceLeaf,
  state: ViewState,
  eState?: Record<string, unknown>,
) => Promise<void>;

type OnPaneMenuFn = (
  this: MarkdownView,
  menu: Menu,
  source: string,
) => void;

const OPEN_SUPPRESSION_MS = 2500;
const MAX_READY_RETRIES = 6;

export default class DiaryAnchorPlugin extends Plugin {
  storage!: Storage;
  anchorManager!: AnchorManager;
  positionManager!: PositionManager;

  private lastActiveMarkdownPath: string | null = null;
  private lastActiveLeaf: WorkspaceLeaf | null = null;
  private readonly openTokens = new WeakMap<WorkspaceLeaf, number>();
  private readonly handledTokens = new WeakMap<WorkspaceLeaf, number>();
  private readonly inFlightLeaves = new WeakSet<WorkspaceLeaf>();
  private readonly pendingActivation = new WeakMap<WorkspaceLeaf, { path: string; token: number }>();
  private tokenCounter = 0;

  private statusBarEl: HTMLElement | null = null;
  private statusBarTextEl: HTMLElement | null = null;

  private originalSetViewState: SetViewStateFn | null = null;
  private patchedSetViewState: SetViewStateFn | null = null;
  private originalOnPaneMenu: OnPaneMenuFn | null = null;
  private patchedOnPaneMenu: OnPaneMenuFn | null = null;
  private shuttingDown = false;

  override async onload(): Promise<void> {
    this.storage = new Storage(this);
    await this.storage.load();
    this.anchorManager = new AnchorManager(this.storage);
    this.positionManager = new PositionManager(this);

    this.registerView(VIEW_TYPE_DIARY_ANCHOR, (leaf) => new DiaryAnchorView(leaf, this));
    this.addRibbonIcon("bookmark", "日记锚点：打开 / 收起锚点列表", () => {
      void this.toggleSidebar();
    });

    // Always-visible entry point so the anchor list can be opened without
    // remembering a command or finding the ribbon icon.
    const statusBar = this.addStatusBarItem();
    statusBar.addClass("diary-anchor-status");
    statusBar.setAttribute("aria-label", "打开日记锚点列表");
    const statusIcon = statusBar.createSpan({ cls: "diary-anchor-status-icon" });
    setIcon(statusIcon, "bookmark");
    this.statusBarTextEl = statusBar.createSpan({ cls: "diary-anchor-status-text" });
    this.statusBarEl = statusBar;
    this.registerDomEvent(statusBar, "click", () => {
      void this.toggleSidebar();
    });

    this.addCommand({
      id: "add-diary-anchor",
      name: "添加日记锚点",
      callback: () => {
        void this.addAnchorFromActiveView();
      },
    });
    this.addCommand({
      id: "add-anchor-quick",
      name: "快速添加锚点（免命名）",
      callback: () => {
        void this.addAnchorFromActiveView(true);
      },
    });
    this.addCommand({
      id: "open-anchor-sidebar",
      name: "打开锚点侧栏",
      callback: () => {
        void this.activateSidebar();
      },
    });

    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor, info) => {
        this.onEditorMenu(menu, editor, info);
      }),
    );
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => {
        this.onActiveLeafChange(leaf);
      }),
    );
    this.registerEvent(
      this.app.workspace.on("file-open", (file) => {
        if (file instanceof TFile && file.extension === "md") {
          this.lastActiveMarkdownPath = file.path;
        }
        this.refreshSidebar();
      }),
    );
    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        this.onVaultRename(file, oldPath);
      }),
    );
    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        this.onVaultDelete(file);
      }),
    );

    // Reading-view right click (desktop) / long press (mobile) adds an anchor
    // at the paragraph under the finger. Capture first so our menu replaces the
    // native one only when we can actually map the touch point to a paragraph.
    this.registerDomEvent(
      document,
      "contextmenu",
      (evt: MouseEvent) => this.onPreviewContextMenu(evt),
      { capture: true },
    );

    const scrollHandler = (evt: Event): void => this.positionManager.handleScrollEvent(evt);
    this.registerDomEvent(window, "scroll", scrollHandler, { capture: true, passive: true });
    this.registerEvent(
      this.app.workspace.on("window-open", (workspaceWindow) => {
        try {
          this.registerDomEvent(workspaceWindow.doc, "scroll", scrollHandler, {
            capture: true,
            passive: true,
          });
        } catch (error) {
          console.error("[diary-anchor] Failed to attach scroll listener to popout window", error);
        }
      }),
    );
    this.registerDomEvent(window, "blur", () => {
      void this.positionManager.flushAll();
    });
    this.registerDomEvent(document, "visibilitychange", () => {
      if (document.hidden) void this.positionManager.flushAll();
    });

    this.app.workspace.onLayoutReady(() => this.initializeAfterLayout());
    this.patchSetViewState();
    this.register(() => this.unpatchSetViewState());
    this.patchPaneMenu();
    this.register(() => this.unpatchPaneMenu());
  }

  override onunload(): void {
    void this.shutdown();
  }

  private async shutdown(): Promise<void> {
    if (this.shuttingDown) return;
    this.shuttingDown = true;
    this.unpatchSetViewState();
    this.unpatchPaneMenu();
    try {
      await this.positionManager.flushAll();
    } catch (error) {
      console.error("[diary-anchor] Failed to flush positions on unload", error);
    }
    try {
      await this.storage.shutdown();
    } catch (error) {
      console.error("[diary-anchor] Failed to flush data on unload", error);
    }
  }

  // ---------------------------------------------------------------------------
  // Sidebar / active file tracking
  // ---------------------------------------------------------------------------

  getCurrentDiaryPath(): string | null {
    const active = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (active?.file) return active.file.path;
    return this.lastActiveMarkdownPath;
  }

  refreshSidebar(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_DIARY_ANCHOR)) {
      if (leaf.view instanceof DiaryAnchorView) leaf.view.refresh();
    }
    this.updateStatusBar();
  }

  private updateStatusBar(): void {
    if (!this.statusBarEl || !this.statusBarTextEl) return;
    const path = this.getCurrentDiaryPath();
    const count = path ? this.anchorManager.count(path) : 0;
    this.statusBarTextEl.setText(`锚点 ${count}`);
    this.statusBarEl.toggleClass("is-empty", count === 0);
    this.statusBarEl.setAttribute(
      "aria-label",
      count > 0
        ? `打开 / 收起日记锚点列表（当前日记有 ${count} 个锚点）`
        : "打开 / 收起日记锚点列表",
    );
  }

  /**
   * Button behavior for the status bar item and ribbon icon: show the anchor
   * sidebar when it is hidden, and collapse the right sidebar when the anchor
   * sidebar is already visible.
   */
  async toggleSidebar(): Promise<void> {
    const workspace = this.app.workspace;
    const existing = workspace.getLeavesOfType(VIEW_TYPE_DIARY_ANCHOR);
    const leaf = existing.length > 0 ? existing[0] : null;

    // On mobile the sidebars are drawer-like and Obsidian manages their
    // visibility itself; there is no stable collapse() to toggle. Revealing
    // the leaf is the reliable way to open the anchor list on a phone.
    if (Platform.isMobile) {
      await this.activateSidebar();
      return;
    }

    const split = workspace.rightSplit as unknown as {
      collapsed?: boolean;
      collapse?: () => void;
    } | null;
    if (leaf && split && !split.collapsed && typeof split.collapse === "function") {
      const viewEl = (leaf.view as unknown as { containerEl?: HTMLElement } | null)
        ?.containerEl;
      // Visible when the dock is expanded and this leaf's tab is in front
      // (not hidden behind another right-sidebar tab).
      const visible = !viewEl || viewEl.getClientRects().length > 0;
      if (visible) {
        split.collapse();
        return;
      }
    }
    await this.activateSidebar();
  }

  async activateSidebar(): Promise<void> {
    const workspace = this.app.workspace;
    const existing = workspace.getLeavesOfType(VIEW_TYPE_DIARY_ANCHOR);
    let leaf: WorkspaceLeaf | null = existing.length > 0 ? existing[0] : null;
    if (!leaf) {
      leaf = workspace.getRightLeaf(false) ?? workspace.getRightLeaf(true);
      // Some mobile layouts have no right dock available; use the left one.
      if (!leaf && Platform.isMobile) {
        leaf = workspace.getLeftLeaf(false) ?? workspace.getLeftLeaf(true);
      }
      if (!leaf) return;
      await leaf.setViewState({ type: VIEW_TYPE_DIARY_ANCHOR, active: false });
    }
    await workspace.revealLeaf(leaf);
    this.refreshSidebar();
  }

  private initializeAfterLayout(): void {
    const active = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (active?.file) {
      this.lastActiveMarkdownPath = active.file.path;
      this.lastActiveLeaf = active.leaf;
    } else {
      for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
        if (leaf.view instanceof MarkdownView && leaf.view.file) {
          this.lastActiveMarkdownPath = leaf.view.file.path;
          this.lastActiveLeaf = leaf;
          break;
        }
      }
    }
    this.refreshSidebar();
    // Give an in-flight open interception a moment to finish, then make sure
    // the diary that is already active after startup gets its decision too.
    window.setTimeout(() => this.handleStartupLeaf(), 350);
  }

  /**
   * Applies the one-time open decision to the diary that is already active
   * after startup. Workspace layout restoration may open the file before our
   * setViewState wrapper is active, or before the leaf has a layout, so the
   * normal open interception does not always see it.
   */
  private handleStartupLeaf(): void {
    if (this.shuttingDown) return;
    const leaf = this.app.workspace.activeLeaf;
    if (!leaf) return;
    const view = leaf.view;
    if (!(view instanceof MarkdownView) || !view.file) return;
    if (this.inFlightLeaves.has(leaf) || this.pendingActivation.has(leaf)) return;
    const path = view.file.path;
    const token = this.openTokens.get(leaf) ?? 0;
    if (token !== 0 && this.handledTokens.get(leaf) === token) return;

    const anchors = this.anchorManager.getAnchors(path);
    const mode = decideOpenMode(anchors.length);
    this.lastActiveLeaf = leaf;
    this.lastActiveMarkdownPath = path;
    if (mode === "menu") {
      void this.activateSidebar();
      return;
    }
    const saved = this.storage.data.positions[path]?.[getViewMode(view)];
    if (mode === "memory" && !saved) return;

    this.positionManager.suppressLeaf(leaf, OPEN_SUPPRESSION_MS);
    this.cloakLeaf(leaf);
    void this.handleOpenedLeaf(leaf, path, token);
  }

  private onActiveLeafChange(leaf: WorkspaceLeaf | null): void {
    if (leaf && leaf.view instanceof MarkdownView) {
      const previous = this.lastActiveLeaf;
      if (previous && previous !== leaf) {
        void this.positionManager.flushLeaf(previous);
      }
      this.lastActiveLeaf = leaf;
      if (leaf.view.file) this.lastActiveMarkdownPath = leaf.view.file.path;

      const pending = this.pendingActivation.get(leaf);
      if (pending) {
        this.pendingActivation.delete(leaf);
        if (
          leaf.view.file?.path === pending.path &&
          (this.openTokens.get(leaf) ?? 0) === pending.token &&
          !this.shuttingDown
        ) {
          void this.handleOpenedLeaf(leaf, pending.path, pending.token);
        }
      }
    }
    this.refreshSidebar();
  }

  private onVaultRename(file: TAbstractFile, oldPath: string): void {
    if (file instanceof TFile) {
      this.storage.renameFile(oldPath, file.path);
      if (this.lastActiveMarkdownPath === oldPath) this.lastActiveMarkdownPath = file.path;
    } else if (file instanceof TFolder) {
      this.storage.renameFolder(oldPath, file.path);
      if (this.lastActiveMarkdownPath?.startsWith(`${oldPath}/`)) {
        this.lastActiveMarkdownPath = `${file.path}${this.lastActiveMarkdownPath.slice(oldPath.length)}`;
      }
    }
    this.refreshSidebar();
  }

  private onVaultDelete(file: TAbstractFile): void {
    if (file instanceof TFile) {
      this.storage.removeFile(file.path);
      if (this.lastActiveMarkdownPath === file.path) this.lastActiveMarkdownPath = null;
    } else if (file instanceof TFolder) {
      this.storage.removeFolder(file.path);
      if (this.lastActiveMarkdownPath?.startsWith(`${file.path}/`)) {
        this.lastActiveMarkdownPath = null;
      }
    }
    this.refreshSidebar();
  }

  // ---------------------------------------------------------------------------
  // Anchor commands and CRUD
  // ---------------------------------------------------------------------------

  private onEditorMenu(menu: Menu, editor: Editor, info: MarkdownView | MarkdownFileInfo): void {
    const view = info instanceof MarkdownView ? info : this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view?.file) return;
    menu.addItem((item) => {
      item
        .setTitle("添加日记锚点")
        .setIcon("bookmark-plus")
        .onClick(() => {
          void this.addAnchorFromEditor(view, editor, editor.getCursor().line);
        });
    });
  }

  async addAnchorFromActiveView(quick = false): Promise<void> {
    let view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view || !view.file) {
      // When the anchor sidebar is the active leaf (common on mobile), fall
      // back to the most recently active Markdown leaf so the command still
      // targets the note the user was reading.
      const leaves = this.app.workspace.getLeavesOfType("markdown");
      const last = this.lastActiveLeaf;
      if (last && leaves.includes(last) && last.view instanceof MarkdownView && last.view.file) {
        view = last.view;
      } else {
        const candidate = leaves.find(
          (leaf) => leaf.view instanceof MarkdownView && !!leaf.view.file,
        );
        view = candidate && candidate.view instanceof MarkdownView ? candidate.view : null;
      }
    }
    if (!view || !view.file) {
      new Notice("请先打开一篇 Markdown 日记。");
      return;
    }
    if (view.getMode() === "preview") {
      await this.addAnchorFromReadingView(view, quick);
    } else {
      await this.addAnchorFromEditor(view, view.editor, view.editor.getCursor().line, quick);
    }
  }

  private async addAnchorFromEditor(
    view: MarkdownView,
    editor: Editor,
    line: number,
    quick = false,
  ): Promise<void> {
    const file = view.file;
    if (!file) return;
    let content: string;
    try {
      content = editor.getValue();
    } catch {
      content = await this.app.vault.cachedRead(file);
    }
    const blocks = parseBlocks(content);
    const blockIndex = blockIndexAtLine(blocks, line);
    if (blockIndex < 0 || !blocks[blockIndex]) {
      new Notice("当前位置没有可锚定的段落。");
      return;
    }
    if (quick) this.createAnchorNow(file, blocks, blockIndex);
    else this.promptCreateAnchor(file, blocks, blockIndex);
  }

  private async addAnchorFromReadingView(view: MarkdownView, quick = false): Promise<void> {
    const file = view.file;
    if (!file) return;
    let content: string;
    try {
      content = await this.app.vault.cachedRead(file);
    } catch {
      new Notice("读取日记失败，无法添加锚点。");
      return;
    }
    const blocks = parseBlocks(content);
    if (blocks.length === 0) {
      new Notice("当前日记没有可锚定的段落。");
      return;
    }

    // Preferred: Obsidian's reading view reports the logical line at the top of
    // the viewport, which works with the virtualized renderer as well.
    const lineScroll = getLineScroll(view);
    if (lineScroll !== null) {
      const blockIndex = blockIndexAtLine(blocks, Math.floor(lineScroll));
      if (blockIndex >= 0 && blocks[blockIndex]) {
        if (quick) this.createAnchorNow(file, blocks, blockIndex);
        else this.promptCreateAnchor(file, blocks, blockIndex);
        return;
      }
    }

    // Fallback: map the first visible rendered section by line attribute/text.
    const scroller = getScroller(view, "preview");
    if (!scroller) {
      new Notice("无法定位当前阅读位置。");
      return;
    }
    const scrollerRect = scroller.getBoundingClientRect();
    const sections = Array.from(
      scroller.querySelectorAll<HTMLElement>(".markdown-preview-section > div"),
    ).filter((el) => el.offsetHeight > 0);
    if (sections.length === 0) {
      new Notice("无法定位当前阅读位置。");
      return;
    }
    const topY = scrollerRect.top + 1;
    const section =
      sections.find((el) => {
        const rect = el.getBoundingClientRect();
        return rect.height > 0 && rect.bottom > topY + 1;
      }) ?? sections[sections.length - 1];
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    const ratio = maxScroll > 0 ? clamp(scroller.scrollTop / maxScroll, 0, 1) : 0;
    const blockIndex = findBlockIndexForPreviewElement(section, blocks, ratio);
    if (blockIndex < 0 || !blocks[blockIndex]) {
      new Notice("无法把当前阅读位置对应到正文段落。");
      return;
    }
    if (quick) this.createAnchorNow(file, blocks, blockIndex);
    else this.promptCreateAnchor(file, blocks, blockIndex);
  }

  /**
   * Right-click (desktop) or long-press (mobile) on a rendered paragraph in
   * reading mode: offer to add an anchor at exactly that paragraph.
   */
  private onPreviewContextMenu(evt: MouseEvent): void {
    if (evt.defaultPrevented) return;
    const target = evt.target;
    if (!(target instanceof HTMLElement)) return;
    const preview = target.closest(".markdown-preview-view");
    if (!preview) return;

    const view = this.app.workspace
      .getLeavesOfType("markdown")
      .map((leaf) => leaf.view)
      .find(
        (candidate): candidate is MarkdownView =>
          candidate instanceof MarkdownView && candidate.containerEl.contains(preview),
      );
    if (!view || !view.file || view.getMode() !== "preview") return;

    const section =
      target.closest<HTMLElement>(".markdown-preview-section > div") ??
      target.closest<HTMLElement>(".markdown-preview-section");
    if (!section) return;

    // Suppress the native menu synchronously; it must happen in this event
    // turn, not after the async vault read below.
    evt.preventDefault();
    evt.stopPropagation();

    const file = view.file;
    const scroller = getScroller(view, "preview");
    const maxScroll = scroller ? Math.max(0, scroller.scrollHeight - scroller.clientHeight) : 0;
    const ratio = maxScroll > 0 ? clamp(scroller!.scrollTop / maxScroll, 0, 1) : 0;
    const x = Number.isFinite(evt.clientX) ? evt.clientX : 0;
    const y = Number.isFinite(evt.clientY) ? evt.clientY : 0;

    void (async () => {
      let content: string;
      try {
        content = await this.app.vault.cachedRead(file);
      } catch {
        new Notice("读取日记失败，无法添加锚点。");
        return;
      }
      const blocks = parseBlocks(content);
      let blockIndex = findBlockIndexForPreviewElement(section, blocks, ratio);
      if (blockIndex < 0 || !blocks[blockIndex]) {
        // Fall back to the paragraph at the viewport top so the gesture still
        // produces a usable anchor instead of doing nothing.
        const lineScroll = getLineScroll(view);
        if (lineScroll !== null) blockIndex = blockIndexAtLine(blocks, Math.floor(lineScroll));
      }
      if (blockIndex < 0 || !blocks[blockIndex]) {
        new Notice("无法定位该段落，请点段落文字后再试。");
        return;
      }

      const menu = new Menu();
      menu.addItem((item) => {
        item
          .setTitle("在此添加锚点")
          .setIcon("bookmark-plus")
          .onClick(() => this.createAnchorNow(file, blocks, blockIndex));
      });
      menu.addItem((item) => {
        item
          .setTitle("添加并命名…")
          .setIcon("pencil")
          .onClick(() => this.promptCreateAnchor(file, blocks, blockIndex));
      });
      menu.showAtPosition({ x, y });
    })();
  }

  /** Create an anchor immediately using its auto name, with no naming dialog. */
  private createAnchorNow(file: TFile, blocks: Block[], blockIndex: number): void {
    const block = blocks[blockIndex];
    const autoName = defaultAnchorName(block) || `锚点 ${this.anchorManager.count(file.path) + 1}`;
    const anchor = this.anchorManager.createAnchor(file.path, blocks, blockIndex, autoName);
    if (!anchor) {
      new Notice("创建锚点失败，请重试。");
      return;
    }
    new Notice(`已快速添加锚点“${anchor.name}”。可在锚点列表中重命名。`);
    this.refreshSidebar();
  }

  private promptCreateAnchor(file: TFile, blocks: Block[], blockIndex: number): void {
    const block = blocks[blockIndex];
    const autoName = defaultAnchorName(block) || `锚点 ${this.anchorManager.count(file.path) + 1}`;
    new PromptModal(this.app, {
      title: "添加日记锚点",
      value: autoName,
      placeholder: "锚点名称（留空则使用段落开头文字）",
      confirmText: "创建",
      onSubmit: (value) => {
        const anchor = this.anchorManager.createAnchor(file.path, blocks, blockIndex, value || autoName);
        if (!anchor) {
          new Notice("创建锚点失败，请重试。");
          return;
        }
        const openHint = Platform.isMobile
          ? "点击书签图标可打开锚点列表。"
          : "点击底部状态栏“锚点”或左侧书签图标可打开锚点列表。";
        new Notice(`已添加锚点“${anchor.name}”。${openHint}`);
        this.refreshSidebar();
      },
    }).open();
  }

  renameAnchor(path: string, id: string, name: string): boolean {
    const ok = this.anchorManager.renameAnchor(path, id, name);
    this.refreshSidebar();
    return ok;
  }

  removeAnchor(path: string, id: string): AnchorRecord | null {
    const removed = this.anchorManager.removeAnchor(path, id);
    this.refreshSidebar();
    return removed;
  }

  // ---------------------------------------------------------------------------
  // Anchor jumping
  // ---------------------------------------------------------------------------

  private findLeafShowingPath(path: string): WorkspaceLeaf | null {
    const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (activeView?.file?.path === path) return activeView.leaf;
    const leaves = this.app.workspace.getLeavesOfType("markdown");
    if (
      this.lastActiveLeaf &&
      leaves.includes(this.lastActiveLeaf) &&
      this.lastActiveLeaf.view instanceof MarkdownView &&
      this.lastActiveLeaf.view.file?.path === path
    ) {
      return this.lastActiveLeaf;
    }
    for (const leaf of leaves) {
      if (leaf.view instanceof MarkdownView && leaf.view.file?.path === path) return leaf;
    }
    return null;
  }

  async jumpToAnchor(path: string, anchorId: string): Promise<void> {
    const anchor = this.anchorManager.getAnchor(path, anchorId);
    if (!anchor) {
      new Notice("未找到该锚点。");
      return;
    }
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) {
      new Notice("锚点对应的日记文件已不存在。");
      this.refreshSidebar();
      return;
    }

    let leaf = this.findLeafShowingPath(path);
    if (!leaf) {
      try {
        await this.app.workspace.openLinkText(path, "", false);
      } catch (error) {
        console.error("[diary-anchor] Failed to open diary for anchor", error);
      }
      leaf = this.findLeafShowingPath(path);
    }
    if (!leaf) {
      new Notice("无法打开锚点所在的日记。");
      return;
    }
    this.lastActiveMarkdownPath = path;
    await this.jumpToAnchorInLeaf(leaf, anchor, false);
  }

  /**
   * Resolves and jumps to an anchor in the given leaf. Resolves against the
   * current content every time, rebasing hints on success and marking stale on failure.
   */
  private async jumpToAnchorInLeaf(leaf: WorkspaceLeaf, anchor: AnchorRecord, silent: boolean): Promise<boolean> {
    const view = leaf.view;
    if (!(view instanceof MarkdownView) || !view.file) return false;
    const path = view.file.path;

    this.positionManager.suppressLeaf(leaf, 1500);
    let content: string;
    try {
      content = await getViewContent(this.app, view);
    } catch {
      return false;
    }
    const currentView = leaf.view;
    if (!(currentView instanceof MarkdownView) || currentView.file?.path !== path) return false;

    const blocks = parseBlocks(content);
    const resolution = this.anchorManager.resolveAnchor(anchor, blocks);
    this.refreshSidebar();
    if (resolution.status === "unresolved" || !resolution.block) {
      if (!silent) {
        new Notice(`无法定位锚点“${anchor.name}”：原文内容可能已被大幅修改。`);
      }
      this.positionManager.suppressLeaf(leaf, 150);
      return false;
    }

    const scroller = getScroller(currentView);
    const viewportPos =
      scroller && scroller.clientHeight > 0
        ? clamp(scroller.clientHeight * 0.25, 48, 160)
        : 56;
    const jumped = await this.positionManager.jumpToBlock(
      currentView,
      resolution.block,
      blocks,
      viewportPos,
    );
    if (!jumped && !silent) {
      new Notice(`无法在当前视图中定位锚点“${anchor.name}”。`);
    }
    this.positionManager.suppressLeaf(leaf, 450);
    return jumped;
  }

  // ---------------------------------------------------------------------------
  // Open interception + three-mode decision
  // ---------------------------------------------------------------------------

  private patchSetViewState(): void {
    if (this.originalSetViewState) return;
    const proto = WorkspaceLeaf.prototype as unknown as { setViewState: SetViewStateFn };
    const original = proto.setViewState;
    const plugin = this;
    const patched: SetViewStateFn = function (state, eState) {
      return plugin.handleSetViewState(this, state, eState, original);
    };
    proto.setViewState = patched;
    this.originalSetViewState = original;
    this.patchedSetViewState = patched;
  }

  private unpatchSetViewState(): void {
    const proto = WorkspaceLeaf.prototype as unknown as { setViewState: SetViewStateFn };
    if (this.originalSetViewState && proto.setViewState === this.patchedSetViewState) {
      proto.setViewState = this.originalSetViewState;
    }
    this.originalSetViewState = null;
    this.patchedSetViewState = null;
  }

  // ---------------------------------------------------------------------------
  // Pane ("more options") menu entries
  // ---------------------------------------------------------------------------

  private patchPaneMenu(): void {
    if (this.originalOnPaneMenu) return;
    const proto = MarkdownView.prototype as unknown as { onPaneMenu?: OnPaneMenuFn };
    const original = proto.onPaneMenu;
    if (typeof original !== "function") return;
    const plugin = this;
    const patched: OnPaneMenuFn = function (menu, source) {
      // The header "more options" menu has no public extension event and its
      // entries are prepended so they stay at the top of the mobile sheet.
      if (source === "more-options" && plugin.shouldAddPaneMenuItems(this)) {
        plugin.addAnchorPaneMenuItems(menu);
      }
      original.call(this, menu, source);
    };
    proto.onPaneMenu = patched;
    this.originalOnPaneMenu = original;
    this.patchedOnPaneMenu = patched;
  }

  private unpatchPaneMenu(): void {
    const proto = MarkdownView.prototype as unknown as { onPaneMenu?: OnPaneMenuFn };
    if (this.originalOnPaneMenu && proto.onPaneMenu === this.patchedOnPaneMenu) {
      proto.onPaneMenu = this.originalOnPaneMenu;
    }
    this.originalOnPaneMenu = null;
    this.patchedOnPaneMenu = null;
  }

  private shouldAddPaneMenuItems(view: MarkdownView): boolean {
    return view.file?.extension === "md";
  }

  private addAnchorPaneMenuItems(menu: Menu): void {
    // "pane" is the built-in section for note-level view actions on the
    // "more options" menu, which keeps these entries near the top of the
    // mobile bottom-sheet instead of below the fold.
    menu.addItem((item) => {
      item
        .setTitle("添加锚点")
        .setIcon("bookmark-plus")
        .setSection("pane")
        .onClick(() => {
          void this.addAnchorFromActiveView();
        });
    });
    menu.addItem((item) => {
      item
        .setTitle("打开锚点列表")
        .setIcon("bookmark")
        .setSection("pane")
        .onClick(() => {
          void this.activateSidebar();
        });
    });
  }

  private isTokenCurrent(leaf: WorkspaceLeaf, token: number): boolean {
    return !this.shuttingDown && (this.openTokens.get(leaf) ?? 0) === token;
  }

  private async handleSetViewState(
    leaf: WorkspaceLeaf,
    state: ViewState,
    eState: Record<string, unknown> | undefined,
    original: SetViewStateFn,
  ): Promise<void> {
    if (this.shuttingDown) return original.call(leaf, state, eState);

    const stateObj = state?.state as Record<string, unknown> | undefined;
    const isMarkdown = state?.type === "markdown" && typeof stateObj?.file === "string";
    if (!isMarkdown) return original.call(leaf, state, eState);

    const path = stateObj!.file as string;
    const token = ++this.tokenCounter;
    this.openTokens.set(leaf, token);

    const currentView = leaf.view as unknown as { file?: TFile | null } | null;
    const currentPath = currentView?.file?.path ?? null;
    const sameFile = currentPath === path;

    const params = eState as Record<string, unknown> | undefined;
    const hasTarget = Boolean(
      stateObj?.subpath ||
        params?.subpath ||
        params?.line !== undefined ||
        params?.match ||
        params?.cursor ||
        params?.startLoc ||
        params?.endLoc ||
        params?.scroll !== undefined,
    );

    if (sameFile || hasTarget) {
      this.clearCloak(leaf);
      return original.call(leaf, state, eState);
    }

    // Pure file open: save the outgoing file before the DOM changes.
    if (currentPath && leaf.view instanceof MarkdownView) {
      try {
        await this.positionManager.flushLeaf(leaf);
      } catch (error) {
        console.error("[diary-anchor] Failed to flush before opening a file", error);
      }
    }
    if (!this.isTokenCurrent(leaf, token)) {
      return original.call(leaf, state, eState);
    }

    this.positionManager.suppressLeaf(leaf, OPEN_SUPPRESSION_MS);

    let nextEState = eState;
    let cloaked = false;
    const openMode = decideOpenMode(this.anchorManager.count(path));

    // Mode 2 (no anchors): pre-inject the remembered scroll so the view opens near the target.
    if (openMode === "memory") {
      const requested =
        stateObj?.mode === "preview" ? "preview" : stateObj?.mode === "source" ? "source" : null;
      const currentMode: ViewMode =
        leaf.view instanceof MarkdownView ? getViewMode(leaf.view) : "source";
      const mode: ViewMode = requested ?? currentMode;
      const saved = this.storage.data.positions[path]?.[mode];
      if (saved && Number.isFinite(saved.lineScroll) && saved.lineScroll > 0) {
        nextEState = { ...(params ?? {}), scroll: saved.lineScroll, focus: false };
        delete nextEState.line;
        delete nextEState.cursor;
        this.cloakLeaf(leaf);
        cloaked = true;
      }
    }

    try {
      await original.call(leaf, state, nextEState);
    } catch (error) {
      this.positionManager.clearSuppression(leaf);
      if (cloaked) this.clearCloak(leaf);
      throw error;
    }

    if (this.isTokenCurrent(leaf, token)) {
      void this.handleOpenedLeaf(leaf, path, token);
    } else if (cloaked) {
      this.clearCloak(leaf);
    }
  }

  private async waitForViewReady(
    leaf: WorkspaceLeaf,
    path: string,
    token: number,
    timeoutMs: number,
  ): Promise<boolean> {
    const started = performance.now();
    while (performance.now() - started < timeoutMs) {
      if (!this.isTokenCurrent(leaf, token)) return false;
      const view = leaf.view;
      if (view instanceof MarkdownView && view.file?.path === path) {
        const scroller = getScroller(view, getViewMode(view));
        if (scroller && scroller.clientHeight > 0) return true;
      }
      await delay(30);
    }
    return false;
  }

  private async handleOpenedLeaf(
    leaf: WorkspaceLeaf,
    path: string,
    token: number,
    attempt = 0,
  ): Promise<void> {
    if (attempt > 0 && this.handledTokens.get(leaf) === token) return;
    this.inFlightLeaves.add(leaf);
    try {
      const ready = await this.waitForViewReady(leaf, path, token, attempt === 0 ? 1500 : 600);
      if (!this.isTokenCurrent(leaf, token)) return;
      const view = leaf.view;
      if (!(view instanceof MarkdownView) || view.file?.path !== path) {
        this.clearCloak(leaf);
        return;
      }

      const anchors = this.anchorManager.getAnchors(path).slice();
      const openMode = decideOpenMode(anchors.length);

      // Mode 1: two or more anchors -> never auto-scroll; show the right sidebar menu.
      if (openMode === "menu") {
        this.handledTokens.set(leaf, token);
        this.positionManager.clearSuppression(leaf);
        this.clearCloak(leaf);
        await this.activateSidebar();
        if (this.isTokenCurrent(leaf, token)) this.refreshSidebar();
        return;
      }

      // Not laid out yet (hidden tab, deferred leaf, or window still starting).
      // Retry briefly; if it stays hidden, remember the open and handle it once
      // the leaf becomes active and has a layout.
      if (!ready) {
        if (attempt < MAX_READY_RETRIES) {
          window.setTimeout(() => {
            if (!this.isTokenCurrent(leaf, token)) return;
            void this.handleOpenedLeaf(leaf, path, token, attempt + 1);
          }, 200);
          return;
        }
        this.pendingActivation.set(leaf, { path, token });
        this.positionManager.clearSuppression(leaf);
        this.clearCloak(leaf);
        return;
      }

      this.handledTokens.set(leaf, token);

      // Mode 3: exactly one anchor -> auto-jump to it.
      if (openMode === "single") {
        this.positionManager.suppressLeaf(leaf, OPEN_SUPPRESSION_MS);
        this.clearCloak(leaf);
        const anchor = anchors[0];
        const jumped = await this.jumpToAnchorInLeaf(leaf, anchor, true);
        if (!this.isTokenCurrent(leaf, token)) return;
        if (!jumped) {
          new Notice(`无法定位唯一锚点“${anchor.name}”，已尝试恢复上次阅读位置。`);
          await this.positionManager.restoreSavedPosition(leaf);
        }
        this.refreshSidebar();
        return;
      }

      // Mode 2: no anchors -> restore the ordinary reading position.
      this.positionManager.suppressLeaf(leaf, OPEN_SUPPRESSION_MS);
      const restored = await this.positionManager.restoreSavedPosition(leaf);
      if (!restored) {
        this.positionManager.clearSuppression(leaf);
      }
      this.clearCloak(leaf);
    } catch (error) {
      console.error("[diary-anchor] Failed to handle opened diary", error);
      if (this.isTokenCurrent(leaf, token)) this.clearCloak(leaf);
    } finally {
      this.inFlightLeaves.delete(leaf);
    }
  }

  // ---------------------------------------------------------------------------
  // Cloak helpers (avoid visible jumping while restoring)
  // ---------------------------------------------------------------------------

  private cloakLeaf(leaf: WorkspaceLeaf): void {
    const view = leaf.view as unknown as {
      containerEl?: HTMLElement;
      contentEl?: HTMLElement;
    } | null;
    view?.containerEl?.classList.add("diary-anchor-cloaked");
    view?.contentEl?.classList.add("diary-anchor-hiding");
    window.setTimeout(() => this.clearCloak(leaf), 4000);
  }

  private clearCloak(leaf: WorkspaceLeaf): void {
    const view = leaf.view as unknown as {
      containerEl?: HTMLElement;
      contentEl?: HTMLElement;
    } | null;
    const root = view?.containerEl ?? null;
    root?.classList.remove("diary-anchor-cloaked");
    view?.contentEl?.classList.remove("diary-anchor-hiding");
    root
      ?.querySelectorAll<HTMLElement>(".diary-anchor-cloaked, .diary-anchor-hiding")
      .forEach((el: HTMLElement) => {
        el.classList.remove("diary-anchor-cloaked");
        el.classList.remove("diary-anchor-hiding");
      });
  }
}
