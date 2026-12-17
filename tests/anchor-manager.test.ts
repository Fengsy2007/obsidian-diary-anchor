import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AnchorManager } from "../src/anchor-manager";
import { parseBlocks } from "../src/locator";
import { createEmptyData, sanitizeData, type Storage } from "../src/storage";

const PATH = "日记/2026-12-15.md";
const CONTENT = [
  "# 日记",
  "",
  "今天去了图书馆，借了几本天文学的书。",
  "",
  "第二段内容。",
].join("\n");

function makeHarness(): {
  manager: AnchorManager;
  data: ReturnType<typeof createEmptyData>;
  stats: () => { saves: number; dirtyCalls: number };
} {
  const data = createEmptyData();
  let saves = 0;
  let dirtyCalls = 0;
  const storage = {
    data,
    saveNow: async (): Promise<void> => {
      saves++;
    },
    markDirty: (): void => {
      dirtyCalls++;
    },
  } as unknown as Storage;
  return {
    manager: new AnchorManager(storage),
    data,
    stats: () => ({ saves, dirtyCalls }),
  };
}

describe("AnchorManager CRUD", () => {
  it("creates an anchor with an automatic name when the input is blank", () => {
    const { manager, stats } = makeHarness();
    const blocks = parseBlocks(CONTENT);
    const anchor = manager.createAnchor(PATH, blocks, 1, "   ");
    assert.ok(anchor);
    assert.equal(anchor.name, "今天去了图书馆，借了几本");
    assert.equal(anchor.resolved?.line, 2);
    assert.equal(manager.count(PATH), 1);
    assert.equal(stats().saves, 1);
  });

  it("uses a custom name and rename / remove keep data consistent", () => {
    const { manager, data } = makeHarness();
    const blocks = parseBlocks(CONTENT);
    const first = manager.createAnchor(PATH, blocks, 1, "天文书籍");
    const second = manager.createAnchor(PATH, blocks, 2, "");
    assert.ok(first && second);
    assert.equal(first.name, "天文书籍");

    assert.equal(manager.renameAnchor(PATH, first.id, "图书馆"), true);
    assert.equal(first.name, "图书馆");
    assert.equal(manager.renameAnchor(PATH, first.id, "   "), false);
    assert.equal(first.name, "图书馆");

    const removed = manager.removeAnchor(PATH, first.id);
    assert.ok(removed);
    assert.equal(manager.count(PATH), 1);
    assert.equal(manager.removeAnchor(PATH, second.id)?.id, second.id);
    assert.equal(manager.count(PATH), 0);
    assert.equal(data.anchors[PATH], undefined);
  });
});

describe("AnchorManager resolution", () => {
  it("rebases the locator after content is inserted above", () => {
    const { manager, stats } = makeHarness();
    const blocks = parseBlocks(CONTENT);
    const anchor = manager.createAnchor(PATH, blocks, 1, "天文书籍");
    assert.ok(anchor);
    const before = stats().dirtyCalls;

    const shifted = `新增序言第一段。\n\n新增序言第二段。\n\n${CONTENT}`;
    const shiftedBlocks = parseBlocks(shifted);
    const resolution = manager.resolveAnchor(anchor, shiftedBlocks);

    assert.equal(resolution.status, "exact");
    assert.equal(resolution.block?.compact, "今天去了图书馆，借了几本天文学的书。");
    assert.ok(anchor.locator.line > blocks[1].startLine);
    assert.equal(anchor.locator.line, resolution.block?.startLine);
    assert.equal(anchor.resolved?.line, resolution.block?.startLine);
    assert.equal(anchor.resolved?.stale, undefined);
    assert.ok(stats().dirtyCalls > before);
  });

  it("tracks a lightly edited paragraph and updates the stored text", () => {
    const { manager } = makeHarness();
    const anchor = manager.createAnchor(PATH, parseBlocks(CONTENT), 1, "天文书籍");
    assert.ok(anchor);

    const edited = CONTENT.replace(
      "今天去了图书馆，借了几本天文学的书。",
      "今天去了市图书馆，借了几本天文学的书。",
    );
    const resolution = manager.resolveAnchor(anchor, parseBlocks(edited));
    assert.equal(resolution.status, "fuzzy");
    assert.equal(anchor.resolved?.stale, undefined);
    assert.equal(anchor.locator.text, "今天去了市图书馆，借了几本天文学的书。");
  });

  it("marks the anchor stale instead of jumping to a wrong paragraph", () => {
    const { manager, stats } = makeHarness();
    const anchor = manager.createAnchor(PATH, parseBlocks(CONTENT), 1, "天文书籍");
    assert.ok(anchor);

    const rewritten = "# 日记\n\n晚餐吃了番茄炒蛋和米饭，然后去公园散步。\n\n第二段内容。";
    const unresolved = manager.resolveAnchor(anchor, parseBlocks(rewritten));
    assert.equal(unresolved.status, "unresolved");
    assert.equal(unresolved.block, null);
    assert.equal(anchor.resolved?.stale, true);

    const dirtyAfterFirstFailure = stats().dirtyCalls;
    manager.resolveAnchor(anchor, parseBlocks(rewritten));
    assert.equal(stats().dirtyCalls, dirtyAfterFirstFailure);
  });
});

describe("sanitizeData", () => {
  it("repairs malformed records and drops invalid ones", () => {
    const raw = {
      version: 1,
      anchors: {
        "a.md": [
          { id: "dup", name: "", locator: { text: "abc", textLength: 999 } },
          { id: "dup", locator: { text: "second" } },
          { id: "broken" },
          { id: "nolocator", locator: {} },
        ],
      },
      positions: {
        "a.md": {
          preview: {
            top: { text: "abc" },
            lineScroll: 42.5,
            scroll: 120,
            ratio: 5,
            blockDelta: -3,
            updatedAt: 10,
          },
          source: { top: { text: "" }, lineScroll: 10, scroll: 10, ratio: 0.5 },
        },
        "b.md": {
          // Version 1 record: no lineScroll, "scroll" held the line-based scroll.
          preview: { top: { text: "abc" }, scroll: 77, ratio: 0.5, blockDelta: 300, updatedAt: 5 },
        },
        "c.md": { preview: { top: { text: "" } } },
      },
    };
    const data = sanitizeData(raw);
    assert.equal(data.version, 2);
    const anchors = data.anchors["a.md"];
    assert.equal(anchors.length, 2);
    assert.notEqual(anchors[0].id, anchors[1].id);
    assert.equal(anchors[0].name, "锚点 1");
    assert.equal(anchors[1].name, "锚点 2");
    assert.equal(anchors[0].locator.textLength, 999);
    assert.equal(anchors[0].locator.line, 0);
    assert.equal(anchors[1].snippet, "second");

    const preview = data.positions["a.md"]?.preview;
    assert.ok(preview);
    assert.equal(preview.lineScroll, 42.5);
    assert.equal(preview.scroll, 120);
    assert.equal(preview.ratio, 1);
    assert.equal(preview.blockDelta, 0);
    assert.equal(data.positions["a.md"]?.source, undefined);

    const legacy = data.positions["b.md"]?.preview;
    assert.ok(legacy);
    assert.equal(legacy.lineScroll, 77);
    assert.equal(legacy.blockDelta, 0);
    assert.equal(legacy.scroll, 0);
    assert.equal(legacy.ratio, 0);
    assert.equal(data.positions["c.md"], undefined);
  });

  it("falls back to empty data for non-object input", () => {
    assert.deepEqual(sanitizeData(null), createEmptyData());
    assert.deepEqual(sanitizeData("oops"), createEmptyData());
    assert.deepEqual(sanitizeData([]), createEmptyData());
  });
});
