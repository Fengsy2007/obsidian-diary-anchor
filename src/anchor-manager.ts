import type { AnchorRecord, LocateStatus } from "./types";
import {
  type Block,
  createLocator,
  defaultAnchorName,
  locateBlock,
} from "./locator";
import type { Storage } from "./storage";

export interface AnchorResolution {
  status: LocateStatus;
  block: Block | null;
  blockIndex: number;
  confidence: number;
}

function generateAnchorId(): string {
  const cryptoObj = globalThis.crypto as Crypto | undefined;
  if (cryptoObj && typeof cryptoObj.randomUUID === "function") {
    return cryptoObj.randomUUID();
  }
  return `anchor-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function samePath(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export class AnchorManager {
  constructor(private readonly storage: Storage) {}

  getAnchors(path: string): AnchorRecord[] {
    return this.storage.data.anchors[path] ?? [];
  }

  getAnchor(path: string, id: string): AnchorRecord | undefined {
    return this.getAnchors(path).find((anchor) => anchor.id === id);
  }

  count(path: string): number {
    return this.getAnchors(path).length;
  }

  createAnchor(path: string, blocks: Block[], blockIndex: number, requestedName?: string): AnchorRecord | null {
    const block = blocks[blockIndex];
    if (!block) return null;
    const locator = createLocator(blocks, blockIndex);
    const now = Date.now();
    const autoName = defaultAnchorName(block) || `锚点 ${this.count(path) + 1}`;
    const name = (requestedName ?? "").trim() || autoName;
    const record: AnchorRecord = {
      id: generateAnchorId(),
      name,
      snippet: block.snippet || block.norm.slice(0, 56),
      createdAt: now,
      updatedAt: now,
      locator,
      resolved: {
        line: block.startLine,
        offset: block.start,
        confidence: 1,
        resolvedAt: now,
      },
    };
    const list = this.storage.data.anchors[path];
    if (list) list.push(record);
    else this.storage.data.anchors[path] = [record];
    void this.storage.saveNow();
    return record;
  }

  renameAnchor(path: string, id: string, requestedName: string): boolean {
    const anchor = this.getAnchor(path, id);
    const name = requestedName.trim();
    if (!anchor || !name) return false;
    if (anchor.name === name) return true;
    anchor.name = name;
    anchor.updatedAt = Date.now();
    void this.storage.saveNow();
    return true;
  }

  removeAnchor(path: string, id: string): AnchorRecord | null {
    const list = this.storage.data.anchors[path];
    if (!list) return null;
    const index = list.findIndex((anchor) => anchor.id === id);
    if (index === -1) return null;
    const [removed] = list.splice(index, 1);
    if (list.length === 0) delete this.storage.data.anchors[path];
    void this.storage.saveNow();
    return removed;
  }

  /**
   * Resolves an anchor against the current blocks. On a confident match the
   * stored hints are rebased to the new position so later edits resolve faster.
   * On failure the anchor is marked stale and never guessed to a wrong place.
   */
  resolveAnchor(anchor: AnchorRecord, blocks: Block[]): AnchorResolution {
    const result = locateBlock(anchor.locator, blocks);
    if (result.status === "unresolved" || result.blockIndex < 0) {
      if (!anchor.resolved?.stale) {
        const previous = anchor.resolved;
        anchor.resolved = {
          line: previous?.line ?? anchor.locator.line,
          offset: previous?.offset ?? anchor.locator.offset,
          confidence: 0,
          resolvedAt: Date.now(),
          stale: true,
        };
        this.storage.markDirty(800);
      }
      return { status: "unresolved", block: null, blockIndex: -1, confidence: 0 };
    }

    const block = blocks[result.blockIndex];
    const now = Date.now();
    const previous = anchor.resolved;
    const canRebase = result.status === "exact" || result.confidence >= 0.8;

    let changed = false;
    if (canRebase) {
      const fresh = createLocator(blocks, result.blockIndex);
      const locatorChanged =
        fresh.text !== anchor.locator.text ||
        fresh.textTruncated !== anchor.locator.textTruncated ||
        fresh.textLength !== anchor.locator.textLength ||
        fresh.line !== anchor.locator.line ||
        fresh.offset !== anchor.locator.offset ||
        fresh.blockIndex !== anchor.locator.blockIndex ||
        fresh.contextBefore !== anchor.locator.contextBefore ||
        fresh.contextAfter !== anchor.locator.contextAfter ||
        !samePath(fresh.headingPath, anchor.locator.headingPath);
      if (locatorChanged) {
        anchor.locator = fresh;
        changed = true;
      }
      if (anchor.snippet !== block.snippet) {
        anchor.snippet = block.snippet || anchor.snippet;
        changed = true;
      }
    }

    const hintChanged =
      !previous ||
      previous.stale === true ||
      previous.line !== block.startLine ||
      previous.offset !== block.start ||
      Math.abs(previous.confidence - result.confidence) > 0.001;

    if (hintChanged) {
      anchor.resolved = {
        line: block.startLine,
        offset: block.start,
        confidence: result.confidence,
        resolvedAt: now,
      };
      changed = true;
    }

    if (changed) this.storage.markDirty(800);
    return {
      status: result.status,
      block,
      blockIndex: result.blockIndex,
      confidence: result.confidence,
    };
  }
}
