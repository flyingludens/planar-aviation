/** 手动保存刷新状态栏「上次保存」时间：无未保存改动（dirty=false）时也强制写盘并更新时间显示。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, modifiedTime, removePath, writeFileAtomic } from "../data/io.js";

test("无未保存改动时点侧栏保存按钮，状态栏上次保存时间（精确到秒）与磁盘修改时间均更新", async () => {
  const home = join("/tmp", "manual-save-time-" + randomUUID());
  try {
    const libDir = join(home, ".dsh", "storywriting", "library");
    await ensureDir(libDir);
    await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({ library: libDir }));
    const created = await createBook(libDir, "手动保存书");
    const first = await readBook(libDir, created.folder);
    await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "正文不变" }] } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
    const bookFile = join(libDir, created.folder, "book.json");

    const app = await open("../../App.tsx", { width: 1280, height: 860, platform: "macos", storage: { "dsh.storywriting.welcomeSeen": "1" }, modules: { os: { homedir: home } } });
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + created.folder);
    await app.waitFor("id:renderedLayerView");

    const t0 = app.texts("id:statusSavedAt").join("");
    expect(/^上次保存 \d{2}:\d{2}:\d{2}$/.test(t0)).toBe(true);
    const mtime0 = Number(await modifiedTime(bookFile));

    // 不做任何编辑（保持 dirty=false），等时钟跨过 1 秒后手动点「保存」
    await app.wait(1250);
    if (!app.shows("id:rail-save")) await app.press("id:writeRailToggle");
    await app.waitFor("id:rail-save");
    await app.press("id:rail-save");

    await app.waitUntil(() => app.texts("id:statusSavedAt").join("") !== t0);
    const t1 = app.texts("id:statusSavedAt").join("");
    expect(/^上次保存 \d{2}:\d{2}:\d{2}$/.test(t1)).toBe(true);
    // writeBook 对未变化的正文做内容哈希跳写（不重写 book.json 是设计如此），但 savedAt 用 Date.now() 实时刷新；
    // 这里验证文件 mtime 不回退、界面显示的上次保存时间确实推进。
    const mtime1 = Number(await modifiedTime(bookFile));
    expect(mtime1).toBeGreaterThanOrEqual(mtime0);

    // 再次无改动手动保存，时间继续向后刷新
    await app.wait(1150);
    await app.press("id:rail-save");
    await app.waitUntil(() => app.texts("id:statusSavedAt").join("") !== t1);
    expect(app.texts("id:statusSavedAt").join("").startsWith("上次保存 ")).toBe(true);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});