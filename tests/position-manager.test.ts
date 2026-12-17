import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseBlocks } from "../src/locator";
import {
  blockIndexForSectionLine,
  clamp,
  findBlockIndexForPreviewElement,
  type PreviewElementLike,
} from "../src/view-utils";

const CONTENT = [
  "# 标题",
  "",
  "第一段：今天去了图书馆，借了几本天文学的书。",
  "",
  "第二段：傍晚在河边散步，看到了很漂亮的晚霞。",
  "",
  "第一段：今天去了图书馆，借了几本天文学的书。",
].join("\n");

function section(attrs: Record<string, string>, text: string): PreviewElementLike {
  return {
    getAttribute: (name: string): string | null => (name in attrs ? attrs[name] : null),
    textContent: text,
  };
}

describe("clamp", () => {
  it("bounds values into the inclusive range", () => {
    assert.equal(clamp(5, 0, 10), 5);
    assert.equal(clamp(-3, 0, 10), 0);
    assert.equal(clamp(99, 0, 10), 10);
    assert.equal(clamp(0.4, 0, 1), 0.4);
  });
});

describe("blockIndexForSectionLine", () => {
  const blocks = parseBlocks(CONTENT);

  it("finds the block that contains the line", () => {
    assert.equal(blockIndexForSectionLine(blocks, 0), 0); // heading
    assert.equal(blockIndexForSectionLine(blocks, 2), 1); // first paragraph
    assert.equal(blockIndexForSectionLine(blocks, 4), 2); // second paragraph
  });

  it("snaps blank lines to the next block and lines past the end to the last block", () => {
    assert.equal(blockIndexForSectionLine(blocks, 1), 1);
    assert.equal(blockIndexForSectionLine(blocks, 3), 2);
    assert.equal(blockIndexForSectionLine(blocks, 999), blocks.length - 1);
  });
});

describe("findBlockIndexForPreviewElement", () => {
  const blocks = parseBlocks(CONTENT);

  it("returns -1 when there are no blocks", () => {
    assert.equal(findBlockIndexForPreviewElement(section({ "data-line": "0" }, "任意"), [], 0), -1);
  });

  it("prefers the data-line attribute and accepts data-line-start", () => {
    assert.equal(
      findBlockIndexForPreviewElement(section({ "data-line": "4" }, "完全无关的文字"), blocks, 0),
      2,
    );
    assert.equal(
      findBlockIndexForPreviewElement(section({ "data-line-start": "2" }, "完全无关的文字"), blocks, 0),
      1,
    );
  });

  it("falls back to text similarity when the line attribute is missing or invalid", () => {
    const text = "第一段：今天去了图书馆，借了几本天文学的书。";
    // Two identical paragraphs: the hint ratio decides which one is chosen.
    assert.equal(findBlockIndexForPreviewElement(section({}, text), blocks, 0), 1);
    assert.equal(findBlockIndexForPreviewElement(section({}, text), blocks, 1), 3);
    assert.equal(findBlockIndexForPreviewElement(section({ "data-line": "abc" }, text), blocks, 1), 3);
    assert.equal(findBlockIndexForPreviewElement(section({ "data-line": "-5" }, text), blocks, 0), 1);
  });

  it("matches a section whose rendered text was truncated or extended", () => {
    const truncated = section({}, "第二段：傍晚在河边散步，看到了很漂亮的");
    assert.equal(findBlockIndexForPreviewElement(truncated, blocks, 0.5), 2);
    const extended = section({}, "第二段：傍晚在河边散步，看到了很漂亮的晚霞。（脚注标记）");
    assert.equal(findBlockIndexForPreviewElement(extended, blocks, 0.5), 2);
  });

  it("rejects empty or unrelated section text", () => {
    assert.equal(findBlockIndexForPreviewElement(section({}, "   "), blocks, 0.5), -1);
    assert.equal(findBlockIndexForPreviewElement(section({}, "完全无关的另外一段内容啊啊啊"), blocks, 0.5), -1);
  });
});
