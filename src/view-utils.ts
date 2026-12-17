import { type Block, compactText, diceSimilarity } from "./locator";

/**
 * Pure view helpers shared by the position manager and tests.
 * This module intentionally has no dependency on the `obsidian` runtime package.
 */

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, Math.max(0, ms));
  });
}

/** Minimal structural type of a reading-view section element (keeps this module testable). */
export interface PreviewElementLike {
  getAttribute(name: string): string | null;
  readonly textContent: string | null;
}

export function blockIndexForSectionLine(blocks: Block[], line: number): number {
  for (let i = 0; i < blocks.length; i++) {
    if (blocks[i].startLine <= line && line <= blocks[i].endLine) return i;
  }
  for (let i = 0; i < blocks.length; i++) {
    if (blocks[i].startLine >= line) return i;
  }
  return blocks.length - 1;
}

/** Maps a reading-view section element (or a command's viewport anchor) to a block index. */
export function findBlockIndexForPreviewElement(
  element: PreviewElementLike,
  blocks: Block[],
  hintRatio: number,
): number {
  if (blocks.length === 0) return -1;

  const lineAttr = element.getAttribute("data-line") ?? element.getAttribute("data-line-start");
  if (lineAttr !== null && lineAttr.trim() !== "") {
    const line = Number(lineAttr);
    if (Number.isFinite(line) && line >= 0) {
      return blockIndexForSectionLine(blocks, Math.floor(line));
    }
  }

  const probe = compactText(element.textContent ?? "");
  if (probe.length < 2) return -1;
  const hintPos = clamp(hintRatio, 0, 1) * blocks.length;
  const probeHead = probe.slice(0, 80);

  let bestIndex = -1;
  let bestSimilarity = 0;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (let i = 0; i < blocks.length; i++) {
    const compact = blocks[i].compact;
    if (!compact) continue;
    const blockHead = compact.slice(0, 80);
    let similarity: number;
    if (compact === probe) {
      similarity = 1;
    } else if (probeHead.length >= 6 && blockHead.startsWith(probeHead)) {
      similarity = 0.98;
    } else if (blockHead.length >= 6 && probeHead.startsWith(blockHead)) {
      similarity = 0.98;
    } else {
      similarity = diceSimilarity(compact.slice(0, 180), probe.slice(0, 180));
    }
    const distance = Math.abs(i - hintPos);
    if (
      similarity > bestSimilarity + 0.04 ||
      (Math.abs(similarity - bestSimilarity) <= 0.04 && similarity >= 0.45 && distance < bestDistance)
    ) {
      bestSimilarity = similarity;
      bestIndex = i;
      bestDistance = distance;
    }
  }

  return bestSimilarity >= 0.45 ? bestIndex : -1;
}
