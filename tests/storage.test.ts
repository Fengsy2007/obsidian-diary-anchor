import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import type { Plugin } from "obsidian";
import { Storage, createEmptyData } from "../src/storage";
import type { AnchorRecord, DiaryAnchorData } from "../src/types";

// Storage uses window.setTimeout / window.clearTimeout for its debounce timer.
if (typeof (globalThis as { window?: unknown }).window === "undefined") {
  (globalThis as { window?: unknown }).window = {
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function makeAnchor(id: string): AnchorRecord {
  return {
    id,
    name: `锚点 ${id}`,
    snippet: "片段",
    createdAt: 1,
    updatedAt: 1,
    locator: {
      text: "片段",
      textTruncated: false,
      textLength: 2,
      contextBefore: "",
      contextAfter: "",
      headingPath: [],
      line: 0,
      offset: 0,
      blockIndex: 0,
    },
  };
}

interface Harness {
  storage: Storage;
  saves: DiaryAnchorData[];
  saveAttempts: () => number;
  setSaveImpl: (impl: (data: DiaryAnchorData) => Promise<void>) => void;
}

function makeStorage(raw: unknown = null): Harness {
  const saves: DiaryAnchorData[] = [];
  let attempts = 0;
  let impl: (data: DiaryAnchorData) => Promise<void> = async (data) => {
    saves.push(JSON.parse(JSON.stringify(data)) as DiaryAnchorData);
  };
  const plugin = {
    loadData: async (): Promise<unknown> => raw,
    saveData: async (data: DiaryAnchorData): Promise<void> => {
      attempts++;
      await impl(data);
    },
  };
  return {
    storage: new Storage(plugin as unknown as Plugin),
    saves,
    saveAttempts: () => attempts,
    setSaveImpl: (next) => {
      impl = next;
    },
  };
}

describe("Storage.load", () => {
  it("falls back to empty data when nothing or garbage is stored", async () => {
    const a = makeStorage(null);
    await a.storage.load();
    assert.deepEqual(a.storage.data, createEmptyData());

    const b = makeStorage("not an object");
    await b.storage.load();
    assert.deepEqual(b.storage.data, createEmptyData());
  });

  it("repairs stored data instead of throwing", async () => {
    const h = makeStorage({
      version: 99,
      anchors: {
        "a.md": [makeAnchor("x"), { broken: true }],
        "bad.md": "not-an-array",
      },
      positions: {
        "a.md": { source: { top: null, blockDelta: 0, scroll: 120, ratio: 0.5, updatedAt: 1 } },
      },
    });
    await h.storage.load();
    assert.equal(h.storage.data.version, 2);
    assert.equal(h.storage.data.anchors["a.md"]?.length, 1);
    assert.equal(h.storage.data.anchors["bad.md"], undefined);
    assert.equal(h.storage.data.positions["a.md"], undefined);
  });

  it("migrates version 1 reading positions to line-based records", async () => {
    const h = makeStorage({
      version: 1,
      anchors: {},
      positions: {
        "a.md": {
          source: {
            top: makeAnchor("a").locator,
            blockDelta: 420,
            scroll: 122.5,
            ratio: 0.011,
            updatedAt: 5,
          },
        },
      },
    });
    await h.storage.load();
    const record = h.storage.data.positions["a.md"]?.source;
    assert.ok(record);
    assert.equal(record.lineScroll, 122.5);
    assert.equal(record.blockDelta, 0);
    assert.equal(record.scroll, 0);
    assert.equal(record.ratio, 0);
  });
});

describe("Storage writing", () => {
  beforeEach(() => {
    // Each test builds its own harness; nothing shared here.
  });

  it("debounces markDirty calls into a single save", async () => {
    const h = makeStorage();
    await h.storage.load();
    h.storage.data.anchors["a.md"] = [makeAnchor("a")];
    h.storage.markDirty(10);
    h.storage.markDirty(10);
    h.storage.markDirty(10);
    assert.equal(h.saveAttempts(), 0);
    await sleep(60);
    assert.equal(h.saveAttempts(), 1);
    assert.equal(h.saves[0].anchors["a.md"]?.[0]?.id, "a");
  });

  it("serializes concurrent flushes and saves the latest snapshot", async () => {
    const h = makeStorage();
    await h.storage.load();

    let releaseFirst: (() => void) | null = null;
    let calls = 0;
    h.setSaveImpl(async (data) => {
      calls++;
      if (calls === 1) {
        await new Promise<void>((resolve) => {
          releaseFirst = resolve;
        });
      }
      h.saves.push(JSON.parse(JSON.stringify(data)) as DiaryAnchorData);
    });

    h.storage.data.anchors["a.md"] = [makeAnchor("first")];
    const first = h.storage.saveNow();
    await sleep(5);
    assert.equal(h.saveAttempts(), 1);

    h.storage.data.anchors["a.md"] = [makeAnchor("second")];
    const second = h.storage.saveNow();
    await sleep(5);
    assert.equal(h.saveAttempts(), 1, "second save waits for the first one");

    releaseFirst!();
    await Promise.all([first, second]);
    assert.equal(h.saveAttempts(), 2);
    assert.equal(h.saves.length, 2);
    assert.equal(h.saves[0].anchors["a.md"]?.[0]?.id, "first");
    assert.equal(h.saves[1].anchors["a.md"]?.[0]?.id, "second");
  });

  it("keeps data dirty after a failed save and succeeds on the next flush", async () => {
    const h = makeStorage();
    await h.storage.load();
    let failNext = true;
    h.setSaveImpl(async (data) => {
      if (failNext) {
        failNext = false;
        throw new Error("disk full");
      }
      h.saves.push(JSON.parse(JSON.stringify(data)) as DiaryAnchorData);
    });

    h.storage.data.anchors["a.md"] = [makeAnchor("a")];
    await h.storage.saveNow();
    assert.equal(h.saves.length, 0);

    await h.storage.flush();
    assert.equal(h.saves.length, 1);
    assert.equal(h.saves[0].anchors["a.md"]?.[0]?.id, "a");
  });

  it("flushes pending changes on shutdown and stops scheduling new writes", async () => {
    const h = makeStorage();
    await h.storage.load();
    h.storage.data.anchors["a.md"] = [makeAnchor("a")];
    h.storage.markDirty(1000);
    await h.storage.shutdown();
    assert.equal(h.saveAttempts(), 1);

    h.storage.markDirty(0);
    await sleep(30);
    assert.equal(h.saveAttempts(), 1);
  });
});

describe("Storage path maintenance", () => {
  it("moves anchors and positions on file rename", async () => {
    const h = makeStorage();
    await h.storage.load();
    h.storage.data.anchors["old.md"] = [makeAnchor("a")];
    h.storage.data.positions["old.md"] = {
      source: {
        top: makeAnchor("a").locator,
        blockDelta: 0,
        lineScroll: 0,
        scroll: 1,
        ratio: 0,
        updatedAt: 1,
      },
    };
    h.storage.renameFile("old.md", "new.md");
    assert.equal(h.storage.data.anchors["old.md"], undefined);
    assert.equal(h.storage.data.anchors["new.md"]?.[0]?.id, "a");
    assert.equal(h.storage.data.positions["old.md"], undefined);
    assert.ok(h.storage.data.positions["new.md"]);
    await sleep(5);
    assert.equal(h.saveAttempts(), 1);
  });

  it("moves only entries under the renamed folder", async () => {
    const h = makeStorage();
    await h.storage.load();
    h.storage.data.anchors["日记/a.md"] = [makeAnchor("a")];
    h.storage.data.anchors["日记/子/b.md"] = [makeAnchor("b")];
    h.storage.data.anchors["日记本/c.md"] = [makeAnchor("c")];
    h.storage.renameFolder("日记", "归档");
    assert.equal(h.storage.data.anchors["日记/a.md"], undefined);
    assert.equal(h.storage.data.anchors["归档/a.md"]?.[0]?.id, "a");
    assert.equal(h.storage.data.anchors["归档/子/b.md"]?.[0]?.id, "b");
    assert.equal(h.storage.data.anchors["日记本/c.md"]?.[0]?.id, "c");
    assert.equal(h.storage.data.anchors["归档本/c.md"], undefined);
  });

  it("removes entries for a deleted file or folder", async () => {
    const h = makeStorage();
    await h.storage.load();
    h.storage.data.anchors["a.md"] = [makeAnchor("a")];
    h.storage.data.anchors["日记/b.md"] = [makeAnchor("b")];
    h.storage.data.anchors["日记本/c.md"] = [makeAnchor("c")];
    h.storage.removeFile("a.md");
    h.storage.removeFolder("日记");
    assert.equal(h.storage.data.anchors["a.md"], undefined);
    assert.equal(h.storage.data.anchors["日记/b.md"], undefined);
    assert.equal(h.storage.data.anchors["日记本/c.md"]?.[0]?.id, "c");
  });
});
