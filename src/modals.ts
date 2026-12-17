import { App, Modal } from "obsidian";

export interface PromptModalOptions {
  title: string;
  value?: string;
  placeholder?: string;
  confirmText?: string;
  onSubmit: (value: string) => void | Promise<void>;
}

/** Single-input prompt, used for creating (name) and renaming anchors. */
export class PromptModal extends Modal {
  private submitted = false;

  constructor(
    app: App,
    private readonly options: PromptModalOptions,
  ) {
    super(app);
  }

  override onOpen(): void {
    this.titleEl.setText(this.options.title);
    this.contentEl.empty();
    this.contentEl.addClass("diary-anchor-modal");

    const input = this.contentEl.createEl("input", {
      type: "text",
      cls: "diary-anchor-prompt-input",
      attr: {
        placeholder: this.options.placeholder ?? "",
        "aria-label": this.options.title,
      },
    });
    input.value = this.options.value ?? "";
    input.addEventListener("keydown", (evt: KeyboardEvent) => {
      if (evt.key === "Enter" && !evt.isComposing) {
        evt.preventDefault();
        this.submit(input.value);
      } else if (evt.key === "Escape") {
        evt.preventDefault();
        this.close();
      }
    });

    const buttons = this.contentEl.createDiv({ cls: "diary-anchor-modal-buttons" });
    const cancel = buttons.createEl("button", { text: "取消" });
    cancel.addEventListener("click", () => this.close());
    const confirm = buttons.createEl("button", {
      text: this.options.confirmText ?? "确定",
      cls: "mod-cta",
    });
    confirm.addEventListener("click", () => this.submit(input.value));

    window.setTimeout(() => {
      input.focus();
      input.select();
    }, 0);
  }

  override onClose(): void {
    this.contentEl.empty();
  }

  private submit(rawValue: string): void {
    if (this.submitted) return;
    this.submitted = true;
    const value = rawValue.trim();
    this.close();
    void this.options.onSubmit(value);
  }
}

export interface ConfirmModalOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
}

/** Explicit second confirmation for destructive actions. */
export class ConfirmModal extends Modal {
  constructor(
    app: App,
    private readonly options: ConfirmModalOptions,
  ) {
    super(app);
  }

  override onOpen(): void {
    this.titleEl.setText(this.options.title);
    this.contentEl.empty();
    this.contentEl.addClass("diary-anchor-modal");
    this.contentEl.createEl("p", {
      cls: "diary-anchor-confirm-message",
      text: this.options.message,
    });

    const buttons = this.contentEl.createDiv({ cls: "diary-anchor-modal-buttons" });
    const cancel = buttons.createEl("button", { text: this.options.cancelText ?? "取消" });
    cancel.addEventListener("click", () => this.close());
    const confirm = buttons.createEl("button", {
      text: this.options.confirmText ?? "确定",
      cls: this.options.danger ? "mod-warning" : "mod-cta",
    });
    confirm.addEventListener("click", () => {
      this.close();
      void this.options.onConfirm();
    });

    window.setTimeout(() => cancel.focus(), 0);
  }

  override onClose(): void {
    this.contentEl.empty();
  }
}
