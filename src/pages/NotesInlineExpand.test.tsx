/** 随笔页：约 4 条视口高度无多余空白、原地共享动效展开、悬停显示编辑与删除。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath, writeFileAtomic } from "../data/io.js";
import { NOTE_ROW_H, NOTE_MAX_VISIBLE_ROWS } from "../components/NotesDialog";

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
  await app.waitFor("id:writeEditor");
  await app.press("id:writeNotesOpen");
  await app.waitFor("id:notesDialog");
  return app;
}

test("随笔页多条时视口固定约 4 条高度、悬停才显示编辑删除、点击原地展开且不改草稿框", async () => {
  const home = join("/tmp", `nsh-notes-inline-${randomUUID()}`);
  try {
    const texts = Array.from({ length: 6 }, (_, i) => "第" + (i + 1) + "条标题\n第二行完整内容：海风与旧船坞");
    const folder = await seedNotesBook(home, texts);
    const app = await openNotesForBook(home, folder);

    const viewport = app.layout("id:notesListViewport")!;
    expect(NOTE_MAX_VISIBLE_ROWS).toBe(4);
    expect(viewport.height).toBeCloseTo(4 * NOTE_ROW_H, 0);

    const firstId = "seed-0";
    expect(app.count(`id:noteEdit-${firstId}`)).toBe(0);
    expect(app.count(`id:noteDelete-${firstId}`)).toBe(0);

    await app.press(`id:noteRow-${firstId}`);
    await app.waitFor(`id:noteFullText-${firstId}`);
    expect(app.texts(`id:noteFullText-${firstId}`)[0]).toContain("第二行完整内容：海风与旧船坞");
    expect(app.value("id:notesDraftInput")).toBe("");
    expect(app.layout("id:noteExpand-" + firstId)).not.toBeNull();
    expect(app.layout("id:notesListViewport")!.height).toBeLessThanOrEqual(4 * NOTE_ROW_H + 1);

    await app.hover(`id:noteItem-${firstId}`);
    await app.waitFor(`id:noteEdit-${firstId}`);
    expect(app.shows(`id:noteEdit-${firstId}`)).toBe(true);
    expect(app.shows(`id:noteDelete-${firstId}`)).toBe(true);
    await app.hover("id:notesCancel");
    await app.waitUntil(() => app.count(`id:noteEdit-${firstId}`) === 0);

    // 再点一次收起
    await app.press(`id:noteRow-${firstId}`);
    expect(app.count(`id:noteFullText-${firstId}`)).toBe(0);

    // 悬停删除直接移除该条
    await app.hover(`id:noteItem-${firstId}`);
    await app.press(`id:noteDelete-${firstId}`);
    await app.waitUntil(() => app.count(`id:noteItem-${firstId}`) === 0);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("随笔页少条目时视口按实际行数收缩、窗口高度贴合内容无多余空白；reduced motion 展开即终态", async () => {
  const home = join("/tmp", `nsh-notes-compact-${randomUUID()}`);
  try {
    // 1 条已存随笔 + 打开时自动建的 1 条空白草稿 = 2 行。
    const folder = await seedNotesBook(home, ["唯一一条随笔"]);
    const app = await openNotesForBook(home, folder, true);

    const viewport = app.layout("id:notesListViewport")!;
    const expectedRows = 2;
    expect(viewport.height).toBeCloseTo(expectedRows * NOTE_ROW_H, 0);
    const dlgBox = app.layout("id:notesDialog")!;
    // 窗口高度 = 标题 80 + 正文上12下24 + 输入56 + 两个8间距 + 视口高 + 底栏36（贴合内容不多余）。
    const expectedDialogH = 224 + viewport.height;
    expect(Math.abs(dlgBox.height - expectedDialogH)).toBeLessThanOrEqual(12);
    const saveBox = app.layout("id:notesSave")!;
    const bottomGap = (dlgBox.y + dlgBox.height) - (saveBox.y + saveBox.height);
    expect(bottomGap).toBeGreaterThanOrEqual(14);
    expect(bottomGap).toBeLessThanOrEqual(34);

    await app.press("id:noteRow-seed-0");
    await app.waitFor("id:noteFullText-seed-0");
    expect(app.viewStyle("id:noteExpand-seed-0")!.opacity).toBe(1);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
