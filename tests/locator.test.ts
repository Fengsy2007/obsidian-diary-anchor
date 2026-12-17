import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  blockIndexAtLine,
  createLocator,
  defaultAnchorName,
  locateBlock,
  parseBlocks,
} from "../src/locator";
import { decideOpenMode } from "../src/types";

const SAMPLE = [
  "---",
  "title: 测试日记",
  "tags: [diary]",
  "---",
  "# 日记",
  "",
  "第一段内容，包含**重点**和[链接](https://example.com)。",
  "",
  "- 列表项一",
  "- 列表项二",
  "",
  "```ts",
  "const a = 1;",
  "```",
  "",
  "## 小节",
  "",
  "小节正文。",
].join("\n");

describe("parseBlocks", () => {
  it("parses headings, paragraphs, lists and fenced code with physical line numbers", () => {
    const blocks = parseBlocks(SAMPLE);
    const texts = blocks.map((b) => b.compact);
    assert.deepEqual(texts, [
      "日记",
      "第一段内容，包含重点和链接。",
      "列表项一列表项二",
      "consta=1;",
      "小节",
      "小节正文。",
    ]);
    assert.equal(blocks[0].startLine, 4);
    assert.equal(blocks[0].headingPath.join("/"), "日记");
    assert.equal(blocks[1].startLine, 6);
    assert.deepEqual(blocks[1].headingPath, ["日记"]);
    assert.equal(blocks[2].startLine, 8);
    assert.equal(blocks[2].isHeading, false);
    assert.equal(blocks[3].startLine, 11);
    assert.equal(blocks[3].isCode, true);
    assert.equal(blocks[4].startLine, 15);
    assert.deepEqual(blocks[4].headingPath, ["日记", "小节"]);
    assert.equal(blocks[5].startLine, 17);
    assert.deepEqual(blocks[5].headingPath, ["日记", "小节"]);
  });

  it("handles CRLF and offsets without dropping characters", () => {
    const content = "# 标题\r\n\r\n正文第一行\r\n正文第二行\r\n";
    const blocks = parseBlocks(content);
    assert.equal(blocks.length, 2);
    assert.equal(blocks[1].norm, "正文第一行 正文第二行");
    assert.equal(blocks[1].startLine, 2);
    const paraStart = content.indexOf("正文第一行");
    assert.equal(blocks[1].start, paraStart);
    assert.equal(blocks[1].end, paraStart + "正文第一行\r\n正文第二行".length);
  });
});

describe("defaultAnchorName", () => {
  it("uses the first 12 characters of visible paragraph text", () => {
    const blocks = parseBlocks(SAMPLE);
    const name = defaultAnchorName(blocks[1]);
    assert.equal(name, Array.from("第一段内容，包含重点和链接。").slice(0, 12).join(""));
    assert.equal(name, "第一段内容，包含重点和链");
  });

  it("strips list markers before naming", () => {
    const blocks = parseBlocks("- [ ] 记得买牛奶和面包\n- [ ] 还有鸡蛋");
    assert.equal(defaultAnchorName(blocks[0]), Array.from("记得买牛奶和面包 还有鸡蛋").slice(0, 12).join(""));
    assert.equal(defaultAnchorName(blocks[0]), "记得买牛奶和面包 还有鸡");
  });
});

describe("locateBlock", () => {
  it("resolves an unchanged paragraph exactly", () => {
    const blocks = parseBlocks(SAMPLE);
    const locator = createLocator(blocks, 1);
    const result = locateBlock(locator, blocks);
    assert.equal(result.status, "exact");
    assert.equal(result.blockIndex, 1);
    assert.ok(result.confidence >= 0.7);
  });

  it("finds the same paragraph after content is inserted above", () => {
    const blocks = parseBlocks(SAMPLE);
    const locator = createLocator(blocks, 5);
    const next = `${"前言段落。\n\n".repeat(5)}${SAMPLE}`;
    const nextBlocks = parseBlocks(next);
    const result = locateBlock(locator, nextBlocks);
    assert.equal(result.status, "exact");
    assert.ok(result.blockIndex >= 0);
    assert.equal(nextBlocks[result.blockIndex].compact, "小节正文。");
    assert.ok(result.blockIndex > 5);
  });

  it("disambiguates duplicate paragraphs by context and heading", () => {
    const content = [
      "# 第一章",
      "",
      "开头。",
      "",
      "重复段落。",
      "",
      "结尾。",
      "",
      "# 第二章",
      "",
      "开头二。",
      "",
      "重复段落。",
      "",
      "结尾二。",
    ].join("\n");
    const blocks = parseBlocks(content);
    const firstDuplicate = blocks.findIndex((b) => b.compact === "重复段落。");
    const secondDuplicate = blocks.findIndex(
      (b, i) => b.compact === "重复段落。" && i > firstDuplicate,
    );
    assert.ok(firstDuplicate > 0 && secondDuplicate > firstDuplicate);

    const firstLocator = createLocator(blocks, firstDuplicate);
    const secondLocator = createLocator(blocks, secondDuplicate);

    const shifted = `前言一。\n\n前言二。\n\n${content}`;
    const shiftedBlocks = parseBlocks(shifted);
    const firstResult = locateBlock(firstLocator, shiftedBlocks);
    const secondResult = locateBlock(secondLocator, shiftedBlocks);

    assert.equal(firstResult.status, "exact");
    assert.equal(secondResult.status, "exact");
    assert.equal(shiftedBlocks[firstResult.blockIndex].compact, "重复段落。");
    assert.deepEqual(shiftedBlocks[firstResult.blockIndex].headingPath, ["第一章"]);
    assert.deepEqual(shiftedBlocks[secondResult.blockIndex].headingPath, ["第二章"]);
    assert.ok(firstResult.blockIndex < secondResult.blockIndex);
  });

  it("matches a lightly edited paragraph with fuzzy similarity", () => {
    const original = "今天下午我们去了图书馆借了几本关于天文学的书。";
    const edited = "今天下午我们去了市图书馆，借了几本关于天文学的书。";
    const blocks = parseBlocks(`# 记录\n\n${original}\n\n其他内容。`);
    const locator = createLocator(blocks, 1);
    const nextBlocks = parseBlocks(`# 记录\n\n其他内容。\n\n${edited}`);
    const result = locateBlock(locator, nextBlocks);
    assert.equal(result.status, "fuzzy");
    assert.equal(result.blockIndex, 2);
    assert.equal(nextBlocks[result.blockIndex].compact, "今天下午我们去了市图书馆，借了几本关于天文学的书。");
    assert.ok(result.confidence >= 0.62);
  });

  it("does not guess when the paragraph was heavily rewritten", () => {
    const original = "今天下午我们去了图书馆借了几本关于天文学的书。";
    const blocks = parseBlocks(`# 记录\n\n${original}\n\n其他内容。`);
    const locator = createLocator(blocks, 1);
    const nextBlocks = parseBlocks("# 记录\n\n晚餐吃了番茄炒蛋和米饭，然后去公园散步。\n\n其他内容。");
    const result = locateBlock(locator, nextBlocks);
    assert.equal(result.status, "unresolved");
    assert.equal(result.blockIndex, -1);
  });

  it("handles long paragraphs with a truncated locator", () => {
    const longText = "这是一段很长的文字，用来验证超长段落的定位器截断行为。".repeat(30);
    const content = `# 长段落\n\n${longText}\n\n结尾。`;
    const blocks = parseBlocks(content);
    const locator = createLocator(blocks, 1);
    assert.equal(locator.textTruncated, true);
    assert.equal(locator.text.length, 480);
    assert.ok(locator.textLength > 480);

    const result = locateBlock(locator, blocks);
    assert.equal(result.status, "exact");
    assert.equal(result.blockIndex, 1);

    const shiftedBlocks = parseBlocks(`前置说明。\n\n${content}`);
    const shifted = locateBlock(locator, shiftedBlocks);
    assert.equal(shifted.status, "exact");
    assert.equal(shiftedBlocks[shifted.blockIndex].compact.length, locator.textLength);
  });

  it("never uses fuzzy matching for very short anchors", () => {
    const blocks = parseBlocks("# 标题\n\n短句。\n\n结尾。");
    const locator = createLocator(blocks, 1);
    assert.ok(Array.from(locator.text).length < 4);
    const edited = parseBlocks("# 标题\n\n短句改。\n\n结尾。");
    const result = locateBlock(locator, edited);
    assert.equal(result.status, "unresolved");
  });
});

describe("blockIndexAtLine", () => {
  it("maps cursor lines to containing or nearest blocks", () => {
    const blocks = parseBlocks(SAMPLE);
    assert.equal(blockIndexAtLine(blocks, 6), 1);
    assert.equal(blockIndexAtLine(blocks, 0), 0);
    assert.equal(blockIndexAtLine(blocks, 999), blocks.length - 1);
    // line 7 is the blank gap after the paragraph: nearest previous block
    assert.equal(blockIndexAtLine(blocks, 7), 1);
  });
});

describe("decideOpenMode", () => {
  it("keeps the three restore modes strictly separated", () => {
    assert.equal(decideOpenMode(0), "memory");
    assert.equal(decideOpenMode(1), "single");
    assert.equal(decideOpenMode(2), "menu");
    assert.equal(decideOpenMode(5), "menu");
  });
});
