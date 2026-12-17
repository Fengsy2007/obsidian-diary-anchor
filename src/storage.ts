import type { Plugin } from "obsidian";
import {
  DATA_VERSION,
  type AnchorLocator,
  type AnchorRecord,
  type DiaryAnchorData,
  type FilePositions,
  type PositionRecord,
  type ResolvedHint,
} from "./types";

export function createEmptyData(): DiaryAnchorData {
  return { version: DATA_VERSION, anchors: {}, positions: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function toNonNegativeInt(value: unknown): number {
  return Math.max(0, Math.floor(toNumber(value, 0)));
}

function toStringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function sanitizeLocator(raw: unknown): AnchorLocator | null {
  if (!isRecord(raw)) return null;
  const text = toStringValue(raw.text);
  if (!text) return null;
  return {
    text,
    textTruncated: raw.textTruncated === true,
    textLength: Math.max(text.length, toNonNegativeInt(raw.textLength)),
    contextBefore: toStringValue(raw.contextBefore),
    contextAfter: toStringValue(raw.contextAfter),
    headingPath: Array.isArray(raw.headingPath)
      ? raw.headingPath.filter((item): item is string => typeof item === "string")
      : [],
    line: toNonNegativeInt(raw.line),
    offset: toNonNegativeInt(raw.offset),
    blockIndex: toNonNegativeInt(raw.blockIndex),
  };
}

function sanitizeResolved(raw: unknown): ResolvedHint | undefined {
  if (!isRecord(raw)) return undefined;
  const hint: ResolvedHint = {
    line: toNonNegativeInt(raw.line),
    offset: toNonNegativeInt(raw.offset),
    confidence: Math.min(1, Math.max(0, toNumber(raw.confidence, 0))),
    resolvedAt: toNumber(raw.resolvedAt, 0),
  };
  if (raw.stale === true) hint.stale = true;
  return hint;
}

function sanitizeAnchor(raw: unknown, seenIds: Set<string>, fallbackName: string): AnchorRecord | null {
  if (!isRecord(raw)) return null;
  const locator = sanitizeLocator(raw.locator);
  if (!locator) return null;
  let id = toStringValue(raw.id);
  if (!id || seenIds.has(id)) {
    id = `anchor-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }
  seenIds.add(id);
  const createdAt = toNumber(raw.createdAt, Date.now());
  const record: AnchorRecord = {
    id,
    name: toStringValue(raw.name).trim() || fallbackName,
    snippet: toStringValue(raw.snippet) || locator.text.slice(0, 56),
    createdAt,
    updatedAt: toNumber(raw.updatedAt, createdAt),
    locator,
  };
  const resolved = sanitizeResolved(raw.resolved);
  if (resolved) record.resolved = resolved;
  const scrollOffset = toNumber(raw.scrollOffset, NaN);
  if (Number.isFinite(scrollOffset)) record.scrollOffset = Math.max(0, scrollOffset);
  return record;
}

function sanitizeAnchors(raw: unknown): Record<string, AnchorRecord[]> {
  const result: Record<string, AnchorRecord[]> = {};
  if (!isRecord(raw)) return result;
  for (const [path, list] of Object.entries(raw)) {
    if (!path || !Array.isArray(list)) continue;
    const seen = new Set<string>();
    const anchors: AnchorRecord[] = [];
    for (const item of list) {
      const anchor = sanitizeAnchor(item, seen, `锚点 ${anchors.length + 1}`);
      if (anchor) anchors.push(anchor);
    }
    if (anchors.length > 0) result[path] = anchors;
  }
  return result;
}

function sanitizePosition(raw: unknown): PositionRecord | undefined {
  if (!isRecord(raw)) return undefined;
  const top = sanitizeLocator(raw.top);
  if (!top) return undefined;
  const pixelScroll = Math.max(0, toNumber(raw.scroll, 0));
  const lineScrollRaw = toNumber(raw.lineScroll, NaN);
  const legacy = !Number.isFinite(lineScrollRaw);
  // Version 1 records had no `lineScroll`: on Obsidian 1.13+ their `scroll`
  // field already held the editor's line-based scroll. Keep it as the line
  // position and reset pixel hints; the next scroll re-captures everything.
  const lineScroll = legacy ? pixelScroll : Math.max(0, lineScrollRaw);
  return {
    top,
    blockDelta: legacy ? 0 : Math.max(0, toNumber(raw.blockDelta, 0)),
    lineScroll,
    scroll: legacy ? 0 : pixelScroll,
    ratio: legacy ? 0 : Math.min(1, Math.max(0, toNumber(raw.ratio, 0))),
    updatedAt: toNumber(raw.updatedAt, 0),
  };
}

function sanitizePositions(raw: unknown): Record<string, FilePositions> {
  const result: Record<string, FilePositions> = {};
  if (!isRecord(raw)) return result;
  for (const [path, value] of Object.entries(raw)) {
    if (!path || !isRecord(value)) continue;
    const source = sanitizePosition(value.source);
    const preview = sanitizePosition(value.preview);
    if (!source && !preview) continue;
    const entry: FilePositions = {};
    if (source) entry.source = source;
    if (preview) entry.preview = preview;
    result[path] = entry;
  }
  return result;
}

export function sanitizeData(raw: unknown): DiaryAnchorData {
  if (!isRecord(raw)) return createEmptyData();
  return {
    version: DATA_VERSION,
    anchors: sanitizeAnchors(raw.anchors),
    positions: sanitizePositions(raw.positions),
  };
}

/**
 * Owns data.json. All writes are serialized, debounced, and flushed on lifecycle events.
 */
export class Storage {
  data: DiaryAnchorData = createEmptyData();

  private saveTimer: number | null = null;
  private flushing: Promise<void> | null = null;
  private dirty = false;
  private lastSaveFailed = false;
  private unloaded = false;

  constructor(private readonly plugin: Plugin) {}

  async load(): Promise<void> {
    let raw: unknown = null;
    try {
      raw = await this.plugin.loadData();
    } catch (error) {
      console.error("[diary-anchor] Failed to read data.json; starting with empty data", error);
    }
    this.data = sanitizeData(raw);
  }

  markDirty(delayMs = 1500): void {
    this.dirty = true;
    if (this.unloaded) return;
    if (this.saveTimer !== null) return;
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      void this.flush();
    }, Math.max(0, delayMs));
  }

  async saveNow(): Promise<void> {
    this.dirty = true;
    await this.flush();
  }

  async flush(): Promise<void> {
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }

    if (this.flushing) {
      await this.flushing;
      if (this.dirty && !this.lastSaveFailed) {
        await this.flush();
      }
      return;
    }
    if (!this.dirty) return;

    this.dirty = false;
    this.lastSaveFailed = false;
    const snapshot = JSON.parse(JSON.stringify(this.data)) as DiaryAnchorData;

    const run = (async (): Promise<void> => {
      try {
        await this.plugin.saveData(snapshot);
      } catch (error) {
        this.dirty = true;
        this.lastSaveFailed = true;
        console.error("[diary-anchor] Failed to save data.json", error);
      }
    })();

    this.flushing = run.finally(() => {
      this.flushing = null;
    });
    await this.flushing;

    if (this.dirty && !this.lastSaveFailed && !this.unloaded) {
      this.markDirty(250);
    }
  }

  /** Cancel timers and perform a final flush. No further debounced writes are scheduled. */
  async shutdown(): Promise<void> {
    this.unloaded = true;
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.dirty = true;
    await this.flush();
  }

  renameFile(oldPath: string, newPath: string): void {
    if (!oldPath || !newPath || oldPath === newPath) return;
    let changed = false;
    if (this.data.anchors[oldPath]) {
      this.data.anchors[newPath] = this.data.anchors[oldPath];
      delete this.data.anchors[oldPath];
      changed = true;
    }
    if (this.data.positions[oldPath]) {
      this.data.positions[newPath] = this.data.positions[oldPath];
      delete this.data.positions[oldPath];
      changed = true;
    }
    if (changed) void this.saveNow();
  }

  renameFolder(oldPrefix: string, newPrefix: string): void {
    if (!oldPrefix || !newPrefix || oldPrefix === newPrefix) return;
    const prefix = `${oldPrefix}/`;
    const nextPrefix = `${newPrefix}/`;
    let changed = false;
    for (const key of Object.keys(this.data.anchors)) {
      if (key.startsWith(prefix)) {
        this.data.anchors[nextPrefix + key.slice(prefix.length)] = this.data.anchors[key];
        delete this.data.anchors[key];
        changed = true;
      }
    }
    for (const key of Object.keys(this.data.positions)) {
      if (key.startsWith(prefix)) {
        this.data.positions[nextPrefix + key.slice(prefix.length)] = this.data.positions[key];
        delete this.data.positions[key];
        changed = true;
      }
    }
    if (changed) void this.saveNow();
  }

  removeFile(path: string): void {
    let changed = false;
    if (this.data.anchors[path]) {
      delete this.data.anchors[path];
      changed = true;
    }
    if (this.data.positions[path]) {
      delete this.data.positions[path];
      changed = true;
    }
    if (changed) void this.saveNow();
  }

  removeFolder(folderPath: string): void {
    const prefix = `${folderPath}/`;
    let changed = false;
    for (const key of Object.keys(this.data.anchors)) {
      if (key.startsWith(prefix)) {
        delete this.data.anchors[key];
        changed = true;
      }
    }
    for (const key of Object.keys(this.data.positions)) {
      if (key.startsWith(prefix)) {
        delete this.data.positions[key];
        changed = true;
      }
    }
    if (changed) void this.saveNow();
  }
}
