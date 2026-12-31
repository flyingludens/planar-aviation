/** 可展开胶囊收回对齐测试：收起后图标严格居中且多帧稳定不跳位（终位对齐由纯函数单测保证零跳变）。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath } from "../data/io.js";

test("层级胶囊收回后图标在 28px 胶囊内居中（左偏移 7px）且连续多帧不跳动", async () => {
  const home = join("/tmp", "cap-align-" + randomUUID());
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  const created = await createBook(libDir, "胶囊对齐书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "正文内容。", detailLayers: [{ id: "l2", parentId: "", anchorStart: 0, anchorEnd: 2, anchorText: "正文", text: "正文改写。", at: 1 }], children: [] }] }, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  try {
    const app = await open("../../App.tsx", { width: 1280, height: 860, platform: "macos", storage: { "dsh.storywriting.welcomeSeen": "1" }, modules: { os: { homedir: home } } });
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + created.folder);
    await app.waitFor("id:detailLevelControl");
    await app.press("id:detailLevel-1");
    await app.waitUntil(() => (app.layout("id:detailLevelControl")?.width ?? 0) > 30);
    await app.press("id:detailLevel-code");
    await app.waitUntil(() => app.accessibility("id:detailLevel-code")?.selected === true);
    // 触发收回
    await app.press("id:detailLevel-code");

    const findCtl = (ns: any[]): any => { for (const n of ns) { if (n.testID === "detailLevelControl") return n; const r = findCtl(n.children ?? []); if (r) return r; } return null; };
    const findImg = (ns: any[]): any => { for (const n of ns) { if (n.type === "image") return n; const r = findImg(n.children ?? []); if (r) return r; } return null; };
    const iconOffsetX = (): number => {
      const cn = findCtl(app.layoutTree());
      const img = cn ? findImg(cn.children ?? []) : null;
      const outer = app.layout("id:detailLevelControl");
      if (!cn || !img || !outer) return -999;
      return img.frame.x - outer.x;
    };
    await app.waitUntil(() => Math.abs((app.layout("id:detailLevelControl")?.width ?? 999) - 28) < 0.5);
    await app.wait(120); // 越过任何尾部回弹窗口后再连续观测
    const offsets: number[] = [];
    for (let i = 0; i < 4; i++) {
      offsets.push(iconOffsetX());
      await app.wait(80);
    }
    for (const off of offsets) expect(off).toBeCloseTo(7, 1); // (28-14)/2 = 7px，图标精确居中不偏右
    expect(Math.max(...offsets) - Math.min(...offsets)).toBeLessThan(0.2); // 连续帧零跳动
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});