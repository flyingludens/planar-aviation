/** 渲染效率回归：200 章大书展开目录时，单字符输入只应触发极少的界面操作，不能重新计算整棵目录/状态栏/停靠框。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath, writeFileAtomic } from "../data/io.js";

test("200 章大书展开目录输入一字：渲染工作量保持极小，不随树规模重算", async () => {
  const home = join("/tmp", "render-regress-" + randomUUID());
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({ library: libDir }));
  const created = await createBook(libDir, "渲染回归书");
  const first = await readBook(libDir, created.folder);
  const chapters = Array.from({ length: 200 }, (_, i) => ({
    id: "chap-" + (i + 1), title: "第" + (i + 1) + "章", level: "chapter", status: "draft",
    text: "第" + (i + 1) + "章正文。" + "雨落在旧城的青石板上，回声很轻。".repeat(20), summary: "", detailLayers: [], children: [],
  }));
  await writeBook(libDir, { ...first.book, nodes: [{ id: "vol-1", title: "第一卷", level: "volume", status: "draft", text: "", summary: "", detailLayers: [], children: chapters }] } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  const app = await open("../../App.tsx", { width: 1280, height: 860, platform: "macos", storage: { "dsh.storywriting.welcomeSeen": "1" }, modules: { os: { homedir: home } } });
  try {
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + created.folder);
    await app.waitFor("id:displayLayerBodyInput");
    await app.waitFor("id:railTreeList");
    // First character focuses/warms the editor; the measured character is a steady-state edit.
    await app.type("id:displayLayerBodyInput", "暖");
    await app.wait(80);
    const before = app.workCounts();
    await app.type("id:displayLayerBodyInput", "甲");
    await app.wait(50);
    const after = app.workCounts();
    const delta = {
      ops: after.ops - before.ops,
      mountItems: after.mountItems - before.mountItems,
      layouts: after.layouts - before.layouts,
    };
    // 优化前同场景：3408 ops / 2161 mountItems / 935 layouts。阈值留给平台差异，同时锁住 100 倍级 ops 与 mountItems。
    expect(delta.ops).toBeLessThanOrEqual(34);
    expect(delta.mountItems).toBeLessThanOrEqual(24);
    expect(delta.layouts).toBeLessThanOrEqual(60);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
