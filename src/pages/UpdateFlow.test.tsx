/** 行内版本检查与安装流程：无独立更新弹窗；同排子按钮显示版本与安装提醒、安装进度和重启确认弹窗。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath } from "../data/io.js";

const FOUND_UPDATE = { version: "0.2.0", notes: "新增行内更新与导出修复", url: "https://github.com/flyingludens/planar-aviation/releases/download/v0.2.0/planar-aviation-0.2.0-macos-arm64.zip", canInstall: true, shell: false };

async function seedBook(home: string) {
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  const created = await createBook(libDir, "行内更新测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "正文内容", children: [] }] }, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  return created.folder;
}

async function openInlineApp(home: string, folder: string, updaterMocks: Record<string, any>) {
  const app = await open("../../App.tsx", {
    width: 1280,
    height: 860,
    platform: "macos",
    storage: { "dsh.storywriting.welcomeSeen": "1" },
    modules: { os: { homedir: home }, "nsh/updater": updaterMocks },
  });
  await app.waitFor("id:shelfPage");
  await app.press("id:shelfBook-" + folder);
  await app.waitFor("id:writePage");
  if (!app.shows("id:rail-update")) { await app.press("id:writeRailToggle"); await app.waitFor("id:rail-update"); }
  return app;
}

const realSleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function untilLocal(cond: () => boolean, timeoutMs = 3000): Promise<boolean> {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (cond()) return true;
    await realSleep(25);
  }
  return cond();
}

test("点检查更新查到新版：不弹独立窗口，在按钮同一行右侧出现显示版本号与安装提醒的子按钮", async () => {
  const home = join("/tmp", "inl-found-" + randomUUID());
  try {
    const folder = await seedBook(home);
    const app = await openInlineApp(home, folder, { checkForUpdate: async () => FOUND_UPDATE });
    await app.press("id:rail-update");
    await app.waitFor("id:rail-update-inline", { timeout: 5000 });

    expect(app.shows("id:updateDialog")).toBe(false);
    expect(app.shows("id:updateRestartDialog")).toBe(false);
    const mainBtn = app.layout("id:rail-update")!;
    const subBtn = app.layout("id:rail-update-inline")!;
    expect(subBtn).not.toBeNull();
    // 同一行：垂直位置基本重合，且子按钮在主按钮右侧
    expect(Math.abs(subBtn.y - mainBtn.y)).toBeLessThan(4);
    expect(subBtn.x).toBeGreaterThanOrEqual(mainBtn.x + mainBtn.width - 2);
    const label = app.texts("id:rail-update-inline").join("");
    expect(label).toContain("0.2.0");
    expect(label).toContain("安装");
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("点子按钮开始安装：下载中子按钮显示安装进度，完成后弹重启确认；稍后保留提醒，再点确认重启不重复下载", async () => {
  const home = join("/tmp", "inl-flow-" + randomUUID());
  try {
    const folder = await seedBook(home);
    let releaseDownload: () => void = () => {};
    let dlCalls = 0;
    let installCalls = 0;
    const app = await openInlineApp(home, folder, {
      checkForUpdate: async () => FOUND_UPDATE,
      downloadUpdate: async () => {
        dlCalls += 1;
        if (dlCalls === 1) await new Promise<void>((res) => { releaseDownload = res; });
      },
      installAndRestart: async () => { installCalls += 1; },
    });
    await app.press("id:rail-update");
    await app.waitFor("id:rail-update-inline");
    await app.press("id:rail-update-inline");

    const sawDownloading = await untilLocal(() => app.texts("id:rail-update-inline").join("").includes("安装"));
    expect(sawDownloading).toBe(true);
    expect(app.texts("id:rail-update-inline").join("")).toContain("安装中");
    expect(app.shows("id:updateRestartDialog")).toBe(false); // 下载未完成前不弹重启框

    releaseDownload();
    await app.waitFor("id:updateRestartDialog", { timeout: 5000 });
    // 紧凑弹窗布局守护：400 宽、自适应紧凑高度、16px 标题、按钮不贴正文且底部无冗余空白
    await app.waitUntil(() => Math.abs((app.layout("id:updateRestartDialog")?.height ?? 0) - Math.round(app.layout("id:updateRestartDialog")?.height ?? 0)) < 2 && (app.layout("id:updateRestartDialog")?.height ?? 999) < 180);
    const dlgBox = app.layout("id:updateRestartDialog")!;
    const msgBox = app.layout("id:updateRestartDialogMessage")!;
    const btnBox = app.layout("id:updateRestartConfirm")!;
    expect(dlgBox.width).toBe(400);
    expect(dlgBox.height).toBeLessThan(180);
    expect(app.spanStyle("id:updateRestartDialogHeader >> text:重启完成安装").fontSize).toBe(16);
    expect(btnBox.y).toBeGreaterThanOrEqual(msgBox.y + msgBox.height + 16);
    const bottomSlack = dlgBox.y + dlgBox.height - (btnBox.y + btnBox.height);
    expect(bottomSlack).toBeGreaterThanOrEqual(12);
    expect(bottomSlack).toBeLessThanOrEqual(30);
    expect(app.texts("id:updateRestartDialogMessage").join("")).toContain("0.2.0");
    expect(app.texts("id:updateRestartDialogMessage").join("")).toContain("重启");

    // 点「稍后重启」：不打断写作，子按钮保留重启提醒
    await app.press("id:updateRestartLater");
    await app.waitUntil(() => !app.shows("id:updateRestartDialog"));
    expect(app.shows("id:rail-update-inline")).toBe(true);
    expect(app.texts("id:rail-update-inline").join("")).toContain("重启");

    // 再次点行内子按钮唤起确认框并点「重启完成安装」：直接装已下载包，不重复下载
    await app.press("id:rail-update-inline");
    await app.waitFor("id:updateRestartDialog");
    await app.press("id:updateRestartConfirm");
    await app.waitUntil(() => !app.shows("id:updateRestartDialog"), { timeout: 5000 });
    expect(dlCalls).toBe(1);
    expect(installCalls).toBe(1);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("无新版本时：不显示行内子按钮、不弹任何窗口，仅轻提示已是最新", async () => {
  const home = join("/tmp", "inl-none-" + randomUUID());
  try {
    const folder = await seedBook(home);
    const app = await openInlineApp(home, folder, { checkForUpdate: async () => null });
    await app.press("id:rail-update");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("已是最新版本")), { timeout: 5000 });
    expect(app.shows("id:rail-update-inline")).toBe(false);
    expect(app.shows("id:updateDialog")).toBe(false);
    expect(app.shows("id:updateRestartDialog")).toBe(false);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("canInstall=false 时子按钮显示下载提醒，点击后在浏览器打开下载页而不弹重启框", async () => {
  const home = join("/tmp", "inl-manual-" + randomUUID());
  const url = "https://github.com/flyingludens/planar-aviation/releases/tag/v0.2.0";
  try {
    const folder = await seedBook(home);
    const app = await openInlineApp(home, folder, {
      checkForUpdate: async () => ({ ...FOUND_UPDATE, canInstall: false, url }),
    });
    await app.press("id:rail-update");
    await app.waitFor("id:rail-update-inline");
    expect(app.texts("id:rail-update-inline").join("")).toContain("下载");
    await app.press("id:rail-update-inline");
    await app.waitUntil(() => app.openedUrls().includes(url));
    expect(app.shows("id:updateRestartDialog")).toBe(false);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});
