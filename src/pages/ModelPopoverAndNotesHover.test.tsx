/** 状态栏模型 Popover 根层弹出不被裁切 + 随笔条目悬停走全局统一 hover 底色与阴影令牌。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath, writeFileAtomic } from "../data/io.js";
import { cardHoverShadow } from "../components/ui-tokens";

async function seedBook(home: string, withNote = false): Promise<string> {
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({ library: libDir }));
  const created = await createBook(libDir, "模型浮卡测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "正文内容。" }] } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  if (withNote) {
    await writeFileAtomic(join(libDir, created.folder, "notes.json"), JSON.stringify([{ id: "n1", text: "第一条灵感记录", at: 1767200000000 }]));
  }
  return created.folder;
}

const openBook = async (home: string, folder: string) => {
  const app = await open("../../App.tsx", { width: 1280, height: 860, platform: "macos", storage: { "dsh.storywriting.welcomeSeen": "1" }, modules: { os: { homedir: home } } });
  await app.waitFor("id:shelfPage");
  await app.press("id:shelfBook-" + folder);
  await app.waitFor("id:renderedLayerView");
  return app;
};

test("状态栏模型按钮点击弹出根层模型浮卡（位于状态栏上方不被裁切），再点与 Esc 均可关闭", async () => {
  const home = join("/tmp", "model-pop-" + randomUUID());
  try {
    const folder = await seedBook(home);
    const app = await openBook(home, folder);
    await app.press("id:statusModelButton");
    await app.waitFor("id:statusModelCard");
    await app.wait(80);
    const card = app.layout("id:statusModelCard")!;
    const bar = app.layout("id:statusBar")!;
    expect(card.height).toBeGreaterThan(40);
    expect(card.width).toBeGreaterThanOrEqual(200);
    expect(card.y + card.height).toBeLessThanOrEqual(bar.y + 1);
    expect(app.texts("id:statusModelCard").join("")).toContain("续写");

    // 再点一次按钮关闭
    await app.press("id:statusModelButton");
    await app.waitUntil(() => !app.shows("id:statusModelCard"));

    // 再打开按 Esc 关闭
    await app.press("id:statusModelButton");
    await app.waitFor("id:statusModelCard");
    await app.keyboard.press("escape");
    await app.waitUntil(() => !app.shows("id:statusModelCard"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("随笔条目保持原组件不换列表，悬停时底色和阴影使用全局统一 cardHoverShadow 配方", async () => {
  const home = join("/tmp", "notes-hover-" + randomUUID());
  try {
    const folder = await seedBook(home, true);
    const app = await openBook(home, folder);
    await app.press("id:writeNotesOpen");
    await app.waitFor("id:notesDialog");
    await app.waitFor("id:noteItem-n1");
    const idleBg = String(app.viewStyle("id:noteItem-n1")!.backgroundColor ?? "transparent");
    expect(idleBg).toBe("transparent");

    await app.hover("id:noteItem-n1");
    await app.wait(120);
    const hovStyle = app.viewStyle("id:noteItem-n1")!;
    expect(String(hovStyle.backgroundColor ?? "transparent")).not.toBe("transparent");
    const expected = cardHoverShadow();
    const layers = hovStyle.boxShadow ?? [];
    expect(layers.length).toBe(expected.length);
    expect(layers.length).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < expected.length; i += 1) {
      expect(layers[i].blur).toBe(expected[i].blur);
      expect(layers[i].y).toBe(expected[i].y);
    }

    await app.hover("id:notesCancel");
    await app.wait(120);
    expect(String(app.viewStyle("id:noteItem-n1")!.backgroundColor ?? "transparent")).toBe("transparent");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});