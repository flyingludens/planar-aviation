/** 外部改盘保存冲突：自动备份快照与双分支恢复；设置窗口通知与选择器窗口归属。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, listDir, readTextFile, removePath, writeFileAtomic } from "../data/io.js";
import { bodySourceValue } from "./source-test-helpers";

async function seedBook(home: string, settingsExtra: Record<string, any> = {}): Promise<string> {
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({ library: libDir, ...settingsExtra }));
  const created = await createBook(libDir, "冲突测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "初始原文" }] } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  return created.folder;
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

async function pollUntil(check: () => Promise<boolean>, timeoutMs = 5000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("pollUntil 超时");
}

const pressRail = async (app: any, id: string) => {
  if (!app.shows("id:" + id)) {
    await app.press("id:writeRailToggle");
    await app.waitFor("id:" + id);
  }
  await app.press("id:" + id);
};

async function diskHasSnapshotLabel(folderDir: string, label: string): Promise<boolean> {
  const entries = await listDir(join(folderDir, "snapshots"));
  for (const e of entries ?? []) {
    if (!e.name.endsWith(".json")) continue;
    const raw = await readTextFile(join(folderDir, "snapshots", e.name));
    if (raw && JSON.parse(raw)?.label === label) return true;
  }
  return false;
}

test("保存冲突不再死循环或假报已保存：弹冲突窗并自动备份磁盘快照，保留我的修改与载入磁盘稿两条路都正确", async () => {
  const home = join("/tmp", "save-conflict-" + randomUUID());
  try {
    const folder = await seedBook(home);
    const libDir = join(home, ".dsh", "storywriting", "library");
    const bookDir = join(libDir, folder);
    const app = await openBook(home, folder);

    // 第一次冲突：外部写版本一，本地继续打字，手动保存触发 STALE_BOOK
    await externalRewrite(libDir, folder, "外部写入的版本一");
    await app.type("id:renderedLayerView", "本地追加句");
    await pressRail(app, "rail-save");
    await app.waitFor("id:saveConflictDialog");
    expect(app.shows("id:saveConflictKeepMine")).toBe(true);
    expect(app.shows("id:saveConflictLoadDisk")).toBe(true);
    // 冲突时绝不弹假「已保存」
    expect(app.texts("id:statusNotice").join("")).not.toContain("已保存");

    // 冲突发生时自动备份当前磁盘版本（含外部写入的版本一）
    await pollUntil(async () => {
      const entries = await listDir(join(bookDir, "snapshots"));
      for (const e of entries ?? []) {
        if (!e.name.endsWith(".json")) continue;
        const raw = await readTextFile(join(bookDir, "snapshots", e.name));
        if (raw && JSON.parse(raw)?.label === "冲突时磁盘版本备份") return true;
      }
      return false;
    });

    // 分支一：保留我的修改 -> 内存正文覆盖落盘，磁盘备份快照仍在
    await app.press("id:saveConflictKeepMine");
    await app.waitUntil(() => !app.shows("id:saveConflictDialog"));
    await pollUntil(async () => String(await readTextFile(join(bookDir, "book.json"))).includes("本地追加句"));
    const afterKeep = await readBook(libDir, folder);
    expect(String(afterKeep.book.nodes[0].text)).toContain("本地追加句");
    expect(await diskHasSnapshotLabel(bookDir, "冲突时磁盘版本备份")).toBe(true);

    // 第二次冲突：分支二「放弃并载入磁盘稿」-> 内存回读磁盘版本二
    await externalRewrite(libDir, folder, "外部写入的版本二");
    await app.type("id:renderedLayerView", "第二次本地未存字");
    await pressRail(app, "rail-save");
    await app.waitFor("id:saveConflictDialog");
    await app.press("id:saveConflictLoadDisk");
    await app.waitUntil(() => !app.shows("id:saveConflictDialog"));
    await app.waitUntil(() => String(app.texts("id:renderedLayerView").join("")).includes("外部写入的版本二"));
    expect(await bodySourceValue(app)).toContain("外部写入的版本二");
    expect(await bodySourceValue(app)).not.toContain("第二次本地未存字");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("设置内模型切换轻提示显示在设置窗口而不弹到主窗口，设置窗选择器正常开关", async () => {
  const home = join("/tmp", "settings-surface-" + randomUUID());
  try {
    const folder = await seedBook(home, {
      providers: [{ id: "custom:p1", name: "测试服务商", baseURL: "https://p1.local/v1", apiKey: "k", models: ["m-alpha", "m-beta"], kind: "chat" }],
      roles: { chat: { provider: "custom:p1", model: "m-alpha" } },
    });
    const app = await openBook(home, folder);
    await pressRail(app, "rail-settings");
    await app.waitFor("id:settingsPage");
    await app.press("id:settingsNav-models");
    await app.waitFor("id:modelRole-chat");
    await app.press("id:modelRole-chat");
    await app.waitFor("text:m-beta");
    await app.press("text:m-beta");
    await app.waitFor("id:settingsNotice");
    expect(app.texts("id:settingsNoticeText").join("")).toContain("已生效");
    expect(app.texts("id:statusNotice").join("")).not.toContain("已生效");

    await app.press("id:settingsNav-general");
    await app.waitFor("id:libraryChoose");
    await app.press("id:libraryChoose");
    await app.waitFor("id:filePickerDialog");
    expect(app.windowIds().includes("dialog-file-picker")).toBe(true);
    expect(app.windowIds().includes("settings")).toBe(true);
    await app.press("id:filePickerDialogClose");
    await app.waitUntil(() => !app.shows("id:filePickerDialog"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
