/** 详情抽屉日间配色：抽屉底板与头像占位在白天使用浅色玻璃表面，文字色为深墨。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook, writeMosaic } from "../data/store.js";
import { ensureDir, removePath } from "../data/io.js";

test("日间模式打开详情抽屉：底板为完全不透明的白色而非深色半透明，切回深色还原", async () => {
  const home = join("/tmp", `nsh-detail-light-${randomUUID()}`);
  try {
    const libDir = join(home, ".dsh", "storywriting", "library");
    await ensureDir(libDir);
    const created = await createBook(libDir, "详情日间测试书");
    const first = await readBook(libDir, created.folder);
    await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "正文。" }] } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
    await writeMosaic(libDir, {
      folder: created.folder,
      mosaic: {
        entities: [{ id: "e1", kind: "character", name: "海", role: "旅人", summary: "滨海旧城", layout: { x: 24, y: 24 } }],
        edges: [],
      },
    });
    const app = await open("../../App.tsx", {
      width: 1280, height: 860, platform: "macos",
      storage: { "dsh.storywriting.welcomeSeen": "1", "dsh.storywriting.appearance": "light" },
      modules: { os: { homedir: home } },
    });
    await app.waitFor("id:shelfPage");
    await app.press(`id:shelfBook-${created.folder}`);
    await app.waitFor("id:renderedLayerView");
    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardNode-e1");
    await app.press("id:boardNode-e1");
    await app.waitFor("id:mosaic-entity-page");

    const pageBg = String(app.viewStyle("id:mosaic-entity-page")!.backgroundColor ?? "").toLowerCase();
    expect(pageBg).toBe("#ffffffff");
    expect(app.texts("id:mosaic-entity-page").join("")).toContain("滨海旧城");

    // 切回深色后抽屉恢复深色底板。
    await app.press("id:rail-settings");
    await app.waitFor("id:settingsNav-general");
    await app.press("id:settingsNav-general");
    await app.waitFor("id:appearanceModeDark");
    await app.press("id:appearanceModeDark");
    await app.waitUntil(() => app.viewStyle("id:app")?.backgroundColor?.toLowerCase() === "#000000ff");
    await app.press("text:✕");
    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardNode-e1");
    await app.press("id:boardNode-e1");
    await app.waitFor("id:mosaic-entity-page");
    const darkBg = String(app.viewStyle("id:mosaic-entity-page")!.backgroundColor ?? "").toLowerCase();
    expect(darkBg.startsWith("#ffffff")).toBe(false);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
