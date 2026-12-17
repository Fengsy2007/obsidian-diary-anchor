import { ItemView, Menu, Notice, TFile, WorkspaceLeaf, setIcon } from "obsidian";
import type DiaryAnchorPlugin from "./main";
import { ConfirmModal, PromptModal } from "./modals";
import { VIEW_TYPE_DIARY_ANCHOR, type AnchorRecord } from "./types";

function effectiveLine(anchor: AnchorRecord): number {
  return anchor.resolved?.line ?? anchor.locator.line;
}

/**
 * Native-style right sidebar view. It only ever renders anchors of the
 * currently active diary; switching files updates the list in place.
 */
export class DiaryAnchorView extends ItemView {
  private listEl: HTMLElement | null = null;
  private fileEl: HTMLElement | null = null;
  private countEl: HTMLElement | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly plugin: DiaryAnchorPlugin,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_DIARY_ANCHOR;
  }

  getDisplayText(): string {
    return "日记锚点";
  }

  override getIcon(): string {
    return "bookmark";
  }

  override async onOpen(): Promise<void> {
    this.contentEl.empty();
    this.contentEl.addClass("diary-anchor-sidebar");

    const header = this.contentEl.createDiv({ cls: "diary-anchor-header" });
    const titleRow = header.createDiv({ cls: "diary-anchor-title-row" });
    titleRow.createDiv({ cls: "diary-anchor-title", text: "日记锚点" });
    this.countEl = titleRow.createDiv({ cls: "diary-anchor-count" });
    this.fileEl = header.createDiv({ cls: "diary-anchor-file" });

    this.listEl = this.contentEl.createDiv({ cls: "diary-anchor-list" });
    this.render();
  }

  override async onClose(): Promise<void> {
    this.listEl = null;
    this.fileEl = null;
    this.countEl = null;
    this.contentEl.removeClass("diary-anchor-sidebar");
  }

  refresh(): void {
    this.render();
  }

  private render(): void {
    const list = this.listEl;
    if (!list) return;
    list.empty();

    const path = this.plugin.getCurrentDiaryPath();
    const abstractFile = path ? this.app.vault.getAbstractFileByPath(path) : null;
    const file = abstractFile instanceof TFile ? abstractFile : null;

    if (this.fileEl) {
      this.fileEl.setText(file ? file.basename : path ?? "未打开日记");
      this.fileEl.setAttribute("title", path ?? "");
    }

    if (!path) {
      this.renderEmpty(list, false);
      return;
    }

    const anchors = this.plugin.anchorManager.getAnchors(path).slice();
    if (this.countEl) this.countEl.setText(anchors.length > 0 ? String(anchors.length) : "");

    anchors.sort((a, b) => effectiveLine(a) - effectiveLine(b) || a.createdAt - b.createdAt);

    if (anchors.length === 0) {
      this.renderEmpty(list, !!file);
      return;
    }

    if (anchors.length === 1) {
      list.createDiv({
        cls: "diary-anchor-single-hint",
        text: "当前只有一个锚点，打开日记时会自动跳转到它。",
      });
    }

    for (const anchor of anchors) {
      this.renderItem(list, path, anchor);
    }
  }

  private renderEmpty(list: HTMLElement, hasFile: boolean): void {
    const empty = list.createDiv({ cls: "diary-anchor-empty" });
    empty.createDiv({
      cls: "diary-anchor-empty-title",
      text: hasFile ? "当前日记没有锚点" : "未打开日记",
    });
    empty.createDiv({
      cls: "diary-anchor-empty-hint",
      text: hasFile
        ? "在正文中右键选择“添加日记锚点”，或使用命令面板中的“添加日记锚点”。"
        : "打开一篇 Markdown 日记后，这里会显示它的锚点。",
    });
    if (hasFile) {
      empty.createDiv({
        cls: "diary-anchor-empty-note",
        text: "添加两个及以上锚点后，打开日记时会显示此菜单；只添加一个则自动跳转。",
      });
    }
  }

  private renderItem(list: HTMLElement, path: string, anchor: AnchorRecord): void {
    const item = list.createDiv({ cls: "diary-anchor-item" });
    item.setAttribute("role", "button");
    item.setAttribute("tabindex", "0");
    item.setAttribute("aria-label", `跳转到锚点：${anchor.name}`);

    const main = item.createDiv({ cls: "diary-anchor-item-main" });
    const titleRow = main.createDiv({ cls: "diary-anchor-item-title-row" });
    titleRow.createDiv({ cls: "diary-anchor-item-name", text: anchor.name });
    if (anchor.resolved?.stale) {
      titleRow.createDiv({ cls: "diary-anchor-badge", text: "已失效" });
    }
    const snippet = anchor.snippet || anchor.locator.text.slice(0, 56);
    main.createDiv({ cls: "diary-anchor-item-snippet", text: snippet });

    const actions = item.createDiv({ cls: "diary-anchor-item-actions" });
    const renameBtn = actions.createEl("button", {
      cls: "clickable-icon diary-anchor-icon-button",
      attr: { "aria-label": "重命名锚点", title: "重命名" },
    });
    setIcon(renameBtn, "pencil");
    renameBtn.addEventListener("click", (evt) => {
      evt.stopPropagation();
      this.promptRename(path, anchor);
    });

    const deleteBtn = actions.createEl("button", {
      cls: "clickable-icon diary-anchor-icon-button",
      attr: { "aria-label": "删除锚点", title: "删除" },
    });
    setIcon(deleteBtn, "trash-2");
    deleteBtn.addEventListener("click", (evt) => {
      evt.stopPropagation();
      this.confirmDelete(path, anchor);
    });

    item.addEventListener("click", () => {
      void this.plugin.jumpToAnchor(path, anchor.id);
    });
    item.addEventListener("keydown", (evt: KeyboardEvent) => {
      if (evt.key === "Enter" || evt.key === " ") {
        evt.preventDefault();
        void this.plugin.jumpToAnchor(path, anchor.id);
      }
    });
    item.addEventListener("contextmenu", (evt: MouseEvent) => {
      evt.preventDefault();
      evt.stopPropagation();
      this.showItemMenu(evt, path, anchor);
    });
  }

  private showItemMenu(evt: MouseEvent, path: string, anchor: AnchorRecord): void {
    const menu = new Menu();
    menu.addItem((item) => {
      item
        .setTitle("重命名")
        .setIcon("pencil")
        .onClick(() => this.promptRename(path, anchor));
    });
    menu.addSeparator();
    menu.addItem((item) => {
      item
        .setTitle("删除锚点")
        .setIcon("trash-2")
        .onClick(() => this.confirmDelete(path, anchor));
    });
    menu.showAtMouseEvent(evt);
  }

  private promptRename(path: string, anchor: AnchorRecord): void {
    new PromptModal(this.app, {
      title: "重命名锚点",
      value: anchor.name,
      placeholder: "输入锚点名称",
      confirmText: "保存",
      onSubmit: (value) => {
        if (!value) {
          new Notice("锚点名称不能为空，已保留原名称。");
          return;
        }
        const ok = this.plugin.renameAnchor(path, anchor.id, value);
        if (!ok) new Notice("重命名失败：未找到该锚点。");
        this.refresh();
      },
    }).open();
  }

  private confirmDelete(path: string, anchor: AnchorRecord): void {
    new ConfirmModal(this.app, {
      title: "删除锚点",
      message: `确定要删除锚点“${anchor.name}”吗？\n此操作只删除锚点记录，不会修改日记正文。`,
      confirmText: "删除",
      danger: true,
      onConfirm: () => {
        const removed = this.plugin.removeAnchor(path, anchor.id);
        if (removed) new Notice(`已删除锚点“${removed.name}”`);
        this.refresh();
      },
    }).open();
  }
}
