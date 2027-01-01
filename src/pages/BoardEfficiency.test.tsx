/** 调查板性能回归：大板打开/拖动/切书签的渲染工作量保持低位，且拖动每帧不随卡片/连线规模全量重算。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook, writeMosaic } from "../data/store.js";
import { ensureDir, removePath, writeFileAtomic } from "../data/io.js";

const delta = (a: any, b: any) => ({
  ops: b.ops - a.ops, commits: b.commits - a.commits, mountItems: b.mountItems - a.mountItems, layouts: b.layouts - a.layouts,
});

test("调查板效率：60 卡 120 线打开与拖动保持轻量（每提交渲染操作远低于原来每帧 6000+）", async () => {
  const home = join("/tmp", "board-efficiency-" + randomUUID());
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({ library: libDir }));
  const created = await createBook(libDir, "调查板效率书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "正文。" }] } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  const entities = Array.from({ length: 60 }, (_, i) => ({ id: "e" + i, kind: "character", name: "角色" + i, role: "角色", summary: "第" + i + "号人物", layout: { x: 24 + (i % 12) * 144, y: 24 + Math.floor(i / 12) * 232 } }));
  const edges = Array.from({ length: 120 }, (_, i) => { const from = i % 60; let to = (i * 7 + 13) % 60; if (to === from) to = (to + 1) % 60; return { id: "edge" + i, from: "e" + from, to: "e" + to, truth: { kind: "关系" + (i % 8) }, beliefs: [] }; });
  await writeMosaic(libDir, { mosaic: { entities, edges }, folder: created.folder } as any);
  const app = await open("../../App.tsx", { width: 1280, height: 860, platform: "macos", storage: { "dsh.storywriting.welcomeSeen": "1", "dsh.storywriting.appearance": "light" }, modules: { os: { homedir: home } } });
  try {
    await app.waitFor("id:shelfPage"); await app.press("id:shelfBook-" + created.folder); await app.waitFor("id:displayLayerBodyInput");
    const b0 = app.workCounts();
    await app.press("id:writeBoardOpen"); await app.waitFor("id:boardCanvas"); await app.waitFor("id:boardNode-e1"); await app.wait(500);
    const opened = delta(b0, app.workCounts());
    // 打开时原来 37,677 ops / 31,208 mountItems；虚线合并为每边一张小图后应保持在 1/3 以下。
    expect(opened.ops).toBeLessThanOrEqual(12000);
    expect(opened.mountItems).toBeLessThanOrEqual(9000);
    const b1 = app.workCounts();
    await app.dragAndHold("id:boardNode-e1", { x: 144, y: 0 });
    const hold = delta(b1, app.workCounts());
    await app.drop(); await app.wait(250);
    // 原来每帧/提交约 6400 ops；现在每次提交应在一百多 ops 以内（约 100 倍级）。
    expect(hold.ops / Math.max(1, hold.commits)).toBeLessThanOrEqual(180);
    expect(hold.mountItems / Math.max(1, hold.commits)).toBeLessThanOrEqual(120);
    const b2 = app.workCounts();
    await app.press("id:boardTab-world"); await app.waitFor("id:boardTab-world"); await app.wait(80);
    const world = delta(b2, app.workCounts());
    expect(world.ops).toBeLessThanOrEqual(4000);
    const b3 = app.workCounts();
    await app.press("id:boardTab-relations"); await app.waitFor("id:relationsPage"); await app.wait(350);
    const back = delta(b3, app.workCounts());
    expect(back.ops).toBeLessThanOrEqual(12000);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
