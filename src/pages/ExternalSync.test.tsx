/** 窗口重新聚焦/应用重开时无感同步外部改动：干净本地自动重载，本地未落盘则走冲突保护不丢稿。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, listDir, readTextFile, removePath, writeFileAtomic } from "../data/io.js";
import { bodySourceValue } from "./source-test-helpers";

async function seedBook(home: string): Promise<{ folder: string; libDir: string }> {
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({ library: libDir }));
  const created = await createBook(libDir, "外部同步书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "初始正文甲" }] } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  return { folder: created.folder, libDir };
}

async function externalRewrite(libDir: string, folder: string, text: string): Promise<void> {
  const disk = await readBook(libDir, folder);
  await writeBook(libDir, { ...disk.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text }] } as any, { expectedToken: disk.token, folder, expectedBoardToken: disk.boardToken });
}

async function openBook(home: string, folder: string) {
  const app = await open("../../App.tsx", { width: 1280, height: 860, platform: "macos", storage: { "dsh.storywriting.welcomeSeen": "1" }, modules: { os: { homedir: home } } });
  await app.waitFor("id:shelfPage");
  await app.press("id:shelfBook-" + folder);
  await app.waitFor("id:renderedLayerView");
  return app;
}

test("本地干净时应用重开自动无感同步外部改动，不弹冲突框且后续保存不再撞旧 token", async () => {
  const home = join("/tmp", "ext-clean-" + randomUUID());
  try {
    const { folder, libDir } = await seedBook(home);
    const app = await openBook(home, folder);
    // 磁盘未变时重开应用：不打扰当前页面、不弹窗
    await app.reopen();
    expect(await bodySourceValue(app)).toBe("初始正文甲");
    expect(app.shows("id:saveConflictDialog")).toBe(false);

    // 外部工具修改 book.json（注意 token 用外部刚写的值，应用内存里的 bookToken 已过期）
    await externalRewrite(libDir, folder, "外部工具写入的全新正文");
    await app.reopen();
    for (let i = 0; i < 60 && (await bodySourceValue(app)) !== "外部工具写入的全新正文"; i++) {
      await app.wait(50);
    }
    expect(await bodySourceValue(app)).toBe("外部工具写入的全新正文");
    expect(app.shows("id:saveConflictDialog")).toBe(false);

    // 同步后内存 token 已是磁盘最新值：手动保存不会再触发 STALE_BOOK 冲突窗
    if (!app.shows("id:rail-save")) {
      await app.press("id:writeRailToggle");
      await app.waitFor("id:rail-save");
    }
    await app.press("id:rail-save");
    await app.wait(300);
    expect(app.shows("id:saveConflictDialog")).toBe(false);
    const disk = await readBook(libDir, folder);
    expect(String(disk.book.nodes[0].text)).toBe("外部工具写入的全新正文");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("本地有未落盘修改时外部改盘：重开不静默覆盖本地字，弹冲突保护并备份外部磁盘稿", async () => {
  const home = join("/tmp", "ext-dirty-" + randomUUID());
  try {
    const { folder, libDir } = await seedBook(home);
    const app = await openBook(home, folder);
    await app.type("id:renderedLayerView", "本地未落盘的一句");
    await externalRewrite(libDir, folder, "外部程序另一份修改");
    await app.reopen();
    await app.waitFor("id:saveConflictDialog");
    // 本地未保存字仍在编辑器里，没有被后台悄悄冲掉
    expect(await bodySourceValue(app)).toContain("本地未落盘的一句");

    // 磁盘外部版也已自动备份到快照
    const snapDir = join(libDir, folder, "snapshots");
    const start = Date.now();
    let backedUp = false;
    while (Date.now() - start < 4000) {
      for (const e of await listDir(snapDir) ?? []) {
        if (!e.name.endsWith(".json")) continue;
        const raw = String(await readTextFile(join(snapDir, e.name)));
        if (raw.includes("冲突时磁盘版本备份") && raw.includes("外部程序另一份修改")) backedUp = true;
      }
      if (backedUp) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    expect(backedUp).toBe(true);

    await app.press("id:saveConflictLoadDisk");
    await app.waitUntil(() => !app.shows("id:saveConflictDialog"));
    expect(await bodySourceValue(app)).toBe("外部程序另一份修改");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
