export const DATA_VERSION = 2;

export const VIEW_TYPE_DIARY_ANCHOR = "diary-anchor-view";

export type ViewMode = "source" | "preview";

/** Content-based locator. Line/offset hints never act as the sole identity. */
export interface AnchorLocator {
  /** Compact visible text of the anchored block (capped). */
  text: string;
  textTruncated: boolean;
  /** Compact length of the full block when the locator was created. */
  textLength: number;
  contextBefore: string;
  contextAfter: string;
  headingPath: string[];
  /** 0-based source line hint. */
  line: number;
  /** Character offset hint in the raw markdown file. */
  offset: number;
  /** Index hint in the parsed block list. */
  blockIndex: number;
}

export interface ResolvedHint {
  line: number;
  offset: number;
  confidence: number;
  resolvedAt: number;
  stale?: boolean;
}

export interface AnchorRecord {
  id: string;
  name: string;
  /** Short human-readable preview shown in the sidebar. */
  snippet: string;
  createdAt: number;
  updatedAt: number;
  locator: AnchorLocator;
  resolved?: ResolvedHint;
  /** Reserved for sub-paragraph pixel adjustments. */
  scrollOffset?: number;
}

export interface PositionRecord {
  /** Locator of the block at the top of the viewport when the position was captured. */
  top: AnchorLocator;
  /**
   * Logical-line offset inside the block: the viewport top sits
   * `blockDelta` lines below `top.line` (fully visible top => 0).
   */
  blockDelta: number;
  /**
   * Obsidian's own line-based scroll position (0-based document line units,
   * fractional). Used for exact restoration and for `eState.scroll`.
   */
  lineScroll: number;
  /** Pixel scrollTop of the DOM scroller; fallback when line scrolling is unavailable. */
  scroll: number;
  /** Pixel scroll ratio 0..1; last-resort fallback. */
  ratio: number;
  updatedAt: number;
}

export interface FilePositions {
  source?: PositionRecord;
  preview?: PositionRecord;
}

export interface DiaryAnchorData {
  version: number;
  /** Anchors grouped by vault-relative file path. */
  anchors: Record<string, AnchorRecord[]>;
  /** Ordinary reading positions grouped by vault-relative file path. */
  positions: Record<string, FilePositions>;
}

export type LocateStatus = "exact" | "fuzzy" | "unresolved";

/** The three mutually exclusive restore modes, decided only on a genuine file open. */
export type OpenMode = "menu" | "single" | "memory";

export function decideOpenMode(anchorCount: number): OpenMode {
  if (anchorCount >= 2) return "menu";
  if (anchorCount === 1) return "single";
  return "memory";
}

export interface LocateResult {
  status: LocateStatus;
  /** -1 when unresolved. */
  blockIndex: number;
  confidence: number;
}
