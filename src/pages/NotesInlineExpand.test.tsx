/** 随笔页：固定 4 条视口、展开与收起双向高度/透明度过渡、展开大区与底部按钮栏、紧凑态悬停操作。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath, writeFileAtomic } from "../data/io.js";
import { NOTE_ROW_H, NOTE_MAX_VISIBLE_ROWS, NOTE_EXPANDED_BODY_MIN_H, NOTE_EXPAND_MS, noteCardHeightAt, noteCardOpacityAt } from "../components/NotesDialog";

async function seedNotesBook(home: string, texts: string[]): Promise<string> {
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  const created = await createBook(libDir, "随笔展开测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "正文。" }] } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  const notes = texts.map((text, i) => ({ id: "seed-" + i, text, at: 1767200000000 - i * 60000 }));
  await writeFileAtomic(join(libDir, created.folder, "notes.json"), JSON.stringify(notes));
  return created.folder;
}

async function openNotesForBook(home: string, folder: string, reducedMotion = false): Promise<any> {
  const app = await open("../../App.tsx", {
    width: 1280, height: 860, platform: "macos", reducedMotion,
    storage: { "dsh.storywriting.welcomeSeen": "1" },
    modules: { os: { homedir: home } },
  });
  await app.waitFor("id:shelfPage");
  await app.press(`id:shelfBook-${folder}`);
  await app.waitFor("id:renderedLayerView");
  await app.press("id:writeNotesOpen");
  await app.waitFor("id:notesDialog");
  return app;
}

test("随笔卡展开与收起均有高度过渡、展开大区、按钮区在下方且首行不重复，紧凑态悬停操作保留", async () => {
  const home = join("/tmp", `nsh-notes-inline-${randomUUID()}`);
  try {
    const texts = Array.from({ length: 6 }, (_, i) => "第" + (i + 1) + "条标题\n第二行完整内容：海风与旧船坞");
    const folder = await seedNotesBook(home, texts);
    const app = await openNotesForBook(home, folder, false);

    const viewport = app.layout("id:notesListViewport")!;
    expect(NOTE_MAX_VISIBLE_ROWS).toBe(4);
    expect(viewport.height).toBeCloseTo(4 * NOTE_ROW_H, 0);

    const firstId = "seed-0";
    expect(app.layout("id:noteItem-" + firstId)!.height).toBeCloseTo(NOTE_ROW_H, 0);
    expect(app.count(`id:noteEdit-${firstId}`)).toBe(0);
    expect(app.count(`id:noteDelete-${firstId}`)).toBe(0);

    // 过渡曲线纯函数验证（测试沙箱是虚拟时钟，组件动画帧由真实墙钟驱动）：展开与收起半程高度都在两端之间且单调。
    expect(noteCardHeightAt(NOTE_ROW_H, 212, 0)).toBe(NOTE_ROW_H);
    expect(noteCardHeightAt(NOTE_ROW_H, 212, NOTE_EXPAND_MS)).toBe(212);
    const expandMid = noteCardHeightAt(NOTE_ROW_H, 212, NOTE_EXPAND_MS / 2);
    expect(expandMid > NOTE_ROW_H && expandMid < 212).toBe(true);
    expect(noteCardHeightAt(212, NOTE_ROW_H, 0)).toBe(212);
    expect(noteCardHeightAt(212, NOTE_ROW_H, NOTE_EXPAND_MS)).toBe(NOTE_ROW_H);
    const collapseMid = noteCardHeightAt(212, NOTE_ROW_H, NOTE_EXPAND_MS / 2);
    expect(collapseMid > NOTE_ROW_H && collapseMid < 212).toBe(true);
    expect(noteCardOpacityAt(NOTE_EXPAND_MS * 0.35, true)).toBe(0);
    expect(noteCardOpacityAt(NOTE_EXPAND_MS, true)).toBe(1);
    expect(noteCardOpacityAt(NOTE_EXPAND_MS / 2, false)).toBe(1);

    // 组件在沙箱里推进虚拟时钟后，展开终态为展开大布局且收起前只挂展开布局。
    await app.press(`id:noteRow-${firstId}`);
    await app.waitUntil(() => app.count(`id:noteTitle-${firstId}`) === 0);
    await app.waitFor(`id:noteFullText-${firstId}`);
    await app.waitUntil(() => app.layout("id:noteItem-" + firstId)!.height > NOTE_ROW_H + 140);
    await app.wait(60);

    const expandedItem = app.layout("id:noteItem-" + firstId)!;
    expect(expandedItem.height).toBeGreaterThanOrEqual(205);
    expect(app.count(`id:noteExpandedCard-${firstId}`)).toBe(1);
    expect(app.count(`id:noteTitle-${firstId}`)).toBe(0);
    expect(app.texts(`id:noteFullText-${firstId}`)[0]).toBe("第1条标题\n第二行完整内容：海风与旧船坞");
    expect(app.value("id:notesDraftInput")).toBe("");
    expect(app.layout("id:notesListViewport")!.height).toBeLessThanOrEqual(4 * NOTE_ROW_H + 1);

    // 展开正文阅读区 >= 104px；底部按钮栏在正文下方且贴近卡片底缘，内含收起/编辑/删除按钮。
    const bodyBox = app.layout("id:noteBodyArea-" + firstId)!;
    const fullBox = app.layout("id:noteFullText-" + firstId)!;
    const barBox = app.layout("id:noteActionsBar-" + firstId)!;
    expect(bodyBox.height).toBeGreaterThanOrEqual(NOTE_EXPANDED_BODY_MIN_H);
    expect(barBox.y).toBeGreaterThanOrEqual(fullBox.y + fullBox.height);
    expect((expandedItem.y + expandedItem.height) - (barBox.y + barBox.height)).toBeLessThanOrEqual(14);
    for (const suffix of ["noteCollapseBtn-", "noteEdit-", "noteDelete-"]) {
      expect(app.count(suffix + firstId)).toBe(1);
      const bb = app.layout("id:" + suffix + firstId)!;
      expect(bb.y).toBeGreaterThanOrEqual(barBox.y - 2);
      expect(bb.y).toBeLessThanOrEqual(barBox.y + barBox.height);
    }

    // 相邻卡保持紧凑，选中底色只在展开卡。
    expect(app.count("id:noteExpandedCard-seed-1")).toBe(0);
    expect(app.count("id:noteTitle-seed-1")).toBe(1);
    expect(String(app.viewStyle("id:noteItem-" + firstId)!.backgroundColor ?? "transparent")).not.toBe("transparent");
    expect(String(app.viewStyle("id:noteItem-seed-1")!.backgroundColor ?? "transparent")).toBe("transparent");

    // 用底部「收起」按钮收起：收起过渡结束后落回 52px 紧凑布局且展开节点卸载。
    await app.press(`id:noteCollapseBtn-${firstId}`);
    await app.waitUntil(() => app.count(`id:noteFullText-${firstId}`) === 0);
    await app.waitUntil(() => Math.abs(app.layout("id:noteItem-" + firstId)!.height - NOTE_ROW_H) < 0.6);
    expect(app.count(`id:noteExpandedCard-${firstId}`)).toBe(0);
    expect(app.count(`id:noteTitle-${firstId}`)).toBe(1);
    expect(app.layout(`id:noteBodyArea-${firstId}`)).toBeNull();

    // 紧凑态悬停编辑/删除仍遵循悬停才显示、移开隐藏。
    await app.hover("id:notesCancel");
    await app.waitUntil(() => app.count(`id:noteEdit-${firstId}`) === 0);
    await app.hover(`id:noteItem-${firstId}`);
    await app.waitFor(`id:noteEdit-${firstId}`);
    expect(app.shows(`id:noteEdit-${firstId}`)).toBe(true);
    expect(app.shows(`id:noteDelete-${firstId}`)).toBe(true);
    await app.hover("id:notesCancel");
    await app.waitUntil(() => app.count(`id:noteEdit-${firstId}`) === 0);

    // 需求更新（所有删除均需二次确认）：悬停点删除先弹确认框，取消不删，确认后才移除该条。
    await app.hover(`id:noteItem-${firstId}`);
    await app.press(`id:noteDelete-${firstId}`);
    await app.waitFor("id:noteDeleteConfirm");
    expect(app.count(`id:noteItem-${firstId}`)).toBe(1);
    await app.press("id:noteDeleteCancel");
    await app.waitUntil(() => !app.shows("id:noteDeleteConfirm"));
    expect(app.count(`id:noteItem-${firstId}`)).toBe(1);
    await app.hover(`id:noteItem-${firstId}`);
    await app.press(`id:noteDelete-${firstId}`);
    await app.waitFor("id:noteDeleteConfirm");
    await app.press("id:noteDeleteConfirm");
    await app.waitUntil(() => app.count(`id:noteItem-${firstId}`) === 0);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("随笔页少条目时视口仍保留 4 条高度、输入框为细线单描边、reduced motion 展开即达大卡片终态且视口高不变", async () => {
  const home = join("/tmp", `nsh-notes-compact-${randomUUID()}`);
  try {
    const folder = await seedNotesBook(home, ["唯一一条随笔"]);
    const app = await openNotesForBook(home, folder, true);

    const viewport = app.layout("id:notesListViewport")!;
    expect(viewport.height).toBeCloseTo(4 * NOTE_ROW_H, 0);
    const inputBorders = app.viewStyle("id:notesDraftInput")!.borderWidths ?? [];
    expect(inputBorders.length).toBe(4);
    expect(inputBorders.every((w: number) => w > 0 && w <= 1)).toBe(true);
    const dlgBox = app.layout("id:notesDialog")!;
    const expectedDialogH = 224 + viewport.height;
    expect(Math.abs(dlgBox.height - expectedDialogH)).toBeLessThanOrEqual(12);
    const saveBox = app.layout("id:notesSave")!;
    const bottomGap = (dlgBox.y + dlgBox.height) - (saveBox.y + saveBox.height);
    expect(bottomGap).toBeGreaterThanOrEqual(14);
    expect(bottomGap).toBeLessThanOrEqual(34);

    await app.press("id:noteRow-seed-0");
    await app.waitFor("id:noteFullText-seed-0");
    expect(app.viewStyle("id:noteExpand-seed-0")!.opacity).toBe(1);
    expect(app.layout("id:noteItem-seed-0")!.height).toBeGreaterThanOrEqual(205);
    expect(app.layout("id:notesListViewport")!.height).toBeCloseTo(4 * NOTE_ROW_H, 0);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});