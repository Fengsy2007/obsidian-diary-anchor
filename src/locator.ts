import type { AnchorLocator, LocateResult } from "./types";

export interface Block {
  index: number;
  /** Raw character offset of the first character of the block. */
  start: number;
  /** Raw character offset just after the last character of the block (newline excluded). */
  end: number;
  /** 0-based physical line numbers in the raw file. */
  startLine: number;
  endLine: number;
  raw: string;
  /** Visible text with whitespace collapsed. */
  norm: string;
  /** Visible text with all whitespace removed; used for matching. */
  compact: string;
  snippet: string;
  headingPath: string[];
  isHeading: boolean;
  isCode: boolean;
}

interface SourceLine {
  text: string;
  start: number;
  end: number;
}

interface HeadingFrame {
  level: number;
  text: string;
}

const MAX_LOCATOR_TEXT = 480;
const CONTEXT_LENGTH = 28;
const ZERO_WIDTH_RE = /[\u200B-\u200D\u2060\uFEFF]/g;

const FENCE_RE = /^\s{0,3}(`{3,}|~{3,})(.*)$/;
const HEADING_RE = /^\s{0,3}(#{1,6})\s+(.*)$/;
const HR_RE = /^\s{0,3}(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/;

function splitLines(content: string): SourceLine[] {
  const lines: SourceLine[] = [];
  let start = 0;
  for (let i = 0; i <= content.length; i++) {
    if (i === content.length || content.charCodeAt(i) === 10) {
      let end = i;
      if (end > start && content.charCodeAt(end - 1) === 13) end--;
      lines.push({ text: content.slice(start, end), start, end });
      start = i + 1;
    }
  }
  return lines;
}

function cleanInline(input: string): string {
  let s = input;
  s = s.replace(/!?\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_match, target: string, alias?: string) => {
    return alias ?? target;
  });
  s = s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1");
  s = s.replace(/<https?:\/\/[^>]+>/g, "");
  s = s.replace(/<[^>]+>/g, "");
  s = s.replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, "$1");
  s = s.replace(/[*_~`]+/g, "");
  return s;
}

function stripLineMarkers(line: string): string {
  let s = line;
  s = s.replace(/^\s{0,3}(?:>\s?)+/, "");
  s = s.replace(/^\s*\[![^\]]+\][+-]?\s*/, "");
  s = s.replace(/^\s*[-*+]\s+\[[ xX]\]\s+/, "");
  s = s.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "");
  s = s.replace(/^\s{0,3}#{1,6}\s+/, "");
  s = s.replace(/\s+#+\s*$/, "");
  return s;
}

/** Visible, whitespace-normalized form of one markdown line. */
export function normalizeVisibleLine(line: string, isCode = false): string {
  const base = line.replace(/\r$/, "").replace(ZERO_WIDTH_RE, "");
  const visible = isCode ? base : cleanInline(stripLineMarkers(base));
  return visible.replace(/\s+/g, " ").trim();
}

/** Removes all whitespace so that wrapping/reflow does not break matching. */
export function compactText(input: string): string {
  return input.replace(ZERO_WIDTH_RE, "").replace(/\s+/g, "");
}

/** Compact visible text of one raw markdown line. */
export function compactLineText(line: string, isCode = false): string {
  return compactText(normalizeVisibleLine(line, isCode));
}

function makeSnippet(norm: string, maxChars = 72): string {
  const chars = Array.from(norm.trim());
  if (chars.length === 0) return "";
  return chars.length > maxChars ? `${chars.slice(0, maxChars).join("")}…` : chars.join("");
}

function isClosingFence(line: string, char: string, len: number): boolean {
  const match = /^\s{0,3}(`{3,}|~{3,})\s*$/.exec(line);
  return !!match && match[1][0] === char && match[1].length >= len;
}

function pushBlock(
  blocks: Block[],
  raw: string,
  start: number,
  end: number,
  startLine: number,
  endLine: number,
  norm: string,
  compact: string,
  headingPath: string[],
  isHeading: boolean,
  isCode: boolean,
): void {
  if (!compact) return;
  blocks.push({
    index: blocks.length,
    start,
    end,
    startLine,
    endLine,
    raw,
    norm,
    compact,
    snippet: makeSnippet(norm),
    headingPath: headingPath.slice(),
    isHeading,
    isCode,
  });
}

/**
 * Splits markdown into stable, anchorable blocks:
 * paragraphs, headings, and fenced code blocks. Blank lines separate blocks.
 */
export function parseBlocks(content: string): Block[] {
  const lines = splitLines(content);
  const blocks: Block[] = [];
  const headingStack: HeadingFrame[] = [];
  let i = 0;

  // Skip YAML front matter so line numbers remain physical but it is never anchorable.
  if (lines.length > 0 && lines[0].text.replace(/^\uFEFF/, "").trim() === "---") {
    const limit = Math.min(lines.length, 80);
    for (let j = 1; j < limit; j++) {
      const trimmed = lines[j].text.trim();
      if (trimmed === "---" || trimmed === "...") {
        i = j + 1;
        break;
      }
    }
  }

  while (i < lines.length) {
    const line = lines[i];
    if (line.text.trim() === "") {
      i++;
      continue;
    }

    if (HR_RE.test(line.text)) {
      i++;
      continue;
    }

    const fence = FENCE_RE.exec(line.text);
    if (fence) {
      const fenceChar = fence[1][0];
      const fenceLen = fence[1].length;
      let close = lines.length - 1;
      let foundClose = -1;
      for (let j = i + 1; j < lines.length; j++) {
        if (isClosingFence(lines[j].text, fenceChar, fenceLen)) {
          foundClose = j;
          break;
        }
      }
      close = foundClose === -1 ? lines.length - 1 : foundClose;
      const inner = lines
        .slice(i + 1, foundClose === -1 ? lines.length : foundClose)
        .map((l) => normalizeVisibleLine(l.text, true))
        .filter(Boolean);
      const norm = inner.join(" ");
      const compact = compactText(norm);
      const endLine = close;
      if (compact) {
        pushBlock(
          blocks,
          content.slice(line.start, lines[endLine].end),
          line.start,
          lines[endLine].end,
          i,
          endLine,
          norm,
          compact,
          headingStack.map((h) => h.text),
          false,
          true,
        );
      }
      i = close + 1;
      continue;
    }

    const heading = HEADING_RE.exec(line.text);
    if (heading) {
      const level = heading[1].length;
      const headingText = normalizeVisibleLine(heading[2]);
      while (headingStack.length > 0 && headingStack[headingStack.length - 1].level >= level) {
        headingStack.pop();
      }
      headingStack.push({ level, text: headingText });
      const compact = compactText(headingText);
      if (compact) {
        pushBlock(
          blocks,
          line.text,
          line.start,
          line.end,
          i,
          i,
          headingText,
          compact,
          headingStack.map((h) => h.text),
          true,
          false,
        );
      }
      i++;
      continue;
    }

    let j = i;
    while (j + 1 < lines.length) {
      const next = lines[j + 1].text;
      if (next.trim() === "") break;
      if (FENCE_RE.test(next)) break;
      if (HEADING_RE.test(next)) break;
      if (HR_RE.test(next)) break;
      j++;
    }

    const segment = lines.slice(i, j + 1);
    const normParts = segment.map((l) => normalizeVisibleLine(l.text)).filter(Boolean);
    const norm = normParts.join(" ");
    const compact = compactText(norm);
    if (compact) {
      pushBlock(
        blocks,
        content.slice(line.start, lines[j].end),
        line.start,
        lines[j].end,
        i,
        j,
        norm,
        compact,
        headingStack.map((h) => h.text),
        false,
        false,
      );
    }
    i = j + 1;
  }

  return blocks;
}

/** Index of the block containing the line, or the nearest block in a blank gap. */
export function blockIndexAtLine(blocks: Block[], line: number): number {
  if (blocks.length === 0) return -1;
  let lo = 0;
  let hi = blocks.length - 1;
  let firstAfter = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (blocks[mid].endLine >= line) {
      firstAfter = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  if (firstAfter === -1) return blocks.length - 1;
  if (blocks[firstAfter].startLine <= line) return firstAfter;
  return firstAfter > 0 ? firstAfter - 1 : firstAfter;
}

export function defaultAnchorName(block: Block, maxChars = 12): string {
  const chars = Array.from(block.norm.trim());
  if (chars.length === 0) return "";
  return chars.slice(0, maxChars).join("");
}

export function createLocator(blocks: Block[], index: number): AnchorLocator {
  const block = blocks[index];
  const fullLength = block.compact.length;
  const text = fullLength > MAX_LOCATOR_TEXT ? block.compact.slice(0, MAX_LOCATOR_TEXT) : block.compact;
  const prev = index > 0 ? blocks[index - 1] : undefined;
  const next = index < blocks.length - 1 ? blocks[index + 1] : undefined;
  return {
    text,
    textTruncated: fullLength > MAX_LOCATOR_TEXT,
    textLength: fullLength,
    contextBefore: prev ? prev.compact.slice(-CONTEXT_LENGTH) : "",
    contextAfter: next ? next.compact.slice(0, CONTEXT_LENGTH) : "",
    headingPath: block.headingPath.slice(),
    line: block.startLine,
    offset: block.start,
    blockIndex: index,
  };
}

function commonPrefixLength(a: string, b: string): number {
  const max = Math.min(a.length, b.length);
  let n = 0;
  while (n < max && a.charCodeAt(n) === b.charCodeAt(n)) n++;
  return n;
}

function commonSuffixLength(a: string, b: string): number {
  const max = Math.min(a.length, b.length);
  let n = 0;
  while (n < max && a.charCodeAt(a.length - 1 - n) === b.charCodeAt(b.length - 1 - n)) n++;
  return n;
}

function contextScore(locator: AnchorLocator, blocks: Block[], index: number): number {
  const before = index > 0 ? blocks[index - 1].compact : "";
  const after = index < blocks.length - 1 ? blocks[index + 1].compact : "";
  const wantBefore = locator.contextBefore;
  const wantAfter = locator.contextAfter;

  let beforeSim: number;
  if (wantBefore.length === 0 || before.length === 0) {
    beforeSim = wantBefore.length === 0 && before.length === 0 ? 1 : 0;
  } else {
    beforeSim = commonSuffixLength(before, wantBefore) / wantBefore.length;
  }

  let afterSim: number;
  if (wantAfter.length === 0 || after.length === 0) {
    afterSim = wantAfter.length === 0 && after.length === 0 ? 1 : 0;
  } else {
    afterSim = commonPrefixLength(after, wantAfter) / wantAfter.length;
  }

  return (beforeSim + afterSim) / 2;
}

function headingScore(locator: AnchorLocator, block: Block): number {
  const a = locator.headingPath;
  const b = block.headingPath;
  if (a.length === 0 && b.length === 0) return 1;
  if (a.length === 0 || b.length === 0) return 0;
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  if (n === a.length && n === b.length) return 1;
  return (n / Math.max(a.length, b.length)) * 0.7;
}

function distanceScore(locator: AnchorLocator, block: Block): number {
  return 1 / (1 + Math.abs(block.start - locator.offset) / 3000);
}

function scoreExactCandidate(locator: AnchorLocator, blocks: Block[], index: number): number {
  return (
    0.45 * contextScore(locator, blocks, index) +
    0.25 * headingScore(locator, blocks[index]) +
    0.3 * distanceScore(locator, blocks[index])
  );
}

function bigramSet(text: string): Set<string> {
  const set = new Set<string>();
  if (text.length === 1) {
    set.add(text);
    return set;
  }
  for (let i = 0; i < text.length - 1; i++) {
    set.add(text.slice(i, i + 2));
  }
  return set;
}

function diceSets(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  if (a.size === 0 || b.size === 0) return 0;
  const smaller = a.size <= b.size ? a : b;
  const larger = a.size <= b.size ? b : a;
  let overlap = 0;
  for (const gram of smaller) {
    if (larger.has(gram)) overlap++;
  }
  return (2 * overlap) / (a.size + b.size);
}

/** Dice coefficient on character bigrams after compacting whitespace. */
export function diceSimilarity(a: string, b: string): number {
  const left = compactText(a);
  const right = compactText(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  return diceSets(bigramSet(left), bigramSet(right));
}

const UNRESOLVED: LocateResult = { status: "unresolved", blockIndex: -1, confidence: 0 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Tiered locator:
 * 1) exact text match, disambiguated by context/heading/distance;
 * 2) fuzzy similarity with a clear-winner requirement;
 * 3) unresolved (never guess into a wrong position).
 */
export function locateBlock(locator: AnchorLocator, blocks: Block[]): LocateResult {
  if (!locator || typeof locator.text !== "string" || locator.text.length === 0 || blocks.length === 0) {
    return UNRESOLVED;
  }

  const exact: Array<{ index: number; score: number; distance: number }> = [];
  for (let i = 0; i < blocks.length; i++) {
    const compact = blocks[i].compact;
    if (!compact) continue;
    const isMatch = locator.textTruncated ? compact.startsWith(locator.text) : compact === locator.text;
    if (isMatch) {
      exact.push({
        index: i,
        score: scoreExactCandidate(locator, blocks, i),
        distance: Math.abs(blocks[i].start - locator.offset),
      });
    }
  }

  if (exact.length > 0) {
    exact.sort((a, b) => b.score - a.score || a.distance - b.distance);
    const best = exact[0];
    return {
      status: "exact",
      blockIndex: best.index,
      confidence: clamp(0.7 + 0.3 * best.score, 0.7, 1),
    };
  }

  const locatorCompact = locator.text;
  if (Array.from(locatorCompact).length < 4) return UNRESOLVED;

  const locatorGrams = bigramSet(locatorCompact);
  interface FuzzyCandidate {
    index: number;
    similarity: number;
    combined: number;
  }
  let best: FuzzyCandidate | null = null;
  let second: FuzzyCandidate | null = null;

  for (let i = 0; i < blocks.length; i++) {
    const compact = blocks[i].compact;
    if (!compact) continue;

    const baseLength = locator.textTruncated ? locator.textLength : locatorCompact.length;
    const ratio = compact.length / Math.max(1, baseLength);
    if (locator.textTruncated) {
      if (ratio < 0.5) continue;
    } else if (ratio < 0.5 || ratio > 2.4) {
      continue;
    }

    const candidateText = locator.textTruncated ? compact.slice(0, locatorCompact.length + 60) : compact;
    if (Math.abs(candidateText.length - locatorCompact.length) > Math.max(120, locatorCompact.length * 0.9)) {
      continue;
    }

    const similarity = diceSets(locatorGrams, bigramSet(candidateText));
    if (similarity < 0.55) continue;

    const combined =
      similarity * 0.8 +
      contextScore(locator, blocks, i) * 0.1 +
      headingScore(locator, blocks[i]) * 0.05 +
      distanceScore(locator, blocks[i]) * 0.05;

    if (!best || combined > best.combined) {
      second = best;
      best = { index: i, similarity, combined };
    } else if (!second || combined > second.combined) {
      second = { index: i, similarity, combined };
    }
  }

  if (!best) return UNRESOLVED;
  const margin = best.combined - (second ? second.combined : 0);
  if (best.similarity >= 0.62 && (margin >= 0.06 || best.similarity >= 0.84)) {
    return { status: "fuzzy", blockIndex: best.index, confidence: best.similarity };
  }
  return UNRESOLVED;
}
