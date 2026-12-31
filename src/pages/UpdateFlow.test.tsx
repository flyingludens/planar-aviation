/** 版本检查与安装 UI 流程测试：通过 modules 注入 nsh/updater 替身（数据序列化边界，不传回调函数给替身）。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath } from "../data/io.js";

const FOUND_UPDATE = { version: "0.2.0", notes: "新增离线备份与导出修复", url: "https://updates.example.com/planar-0.2.0.dmg", canInstall: true, shell: false };

async function seedBook(home: string) {
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  const created = await createBook(libDir, "更新流程测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "正文内容", children: [] }] }, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  return created.folder;
}

async function openUpdateApp(home: string, folder: string, updaterMocks: Record<string, any>) {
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
  await app.press("id:rail-update");
  await app.waitFor("id:updateDialog");
  return app;
}

const realSleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 在测试真实计时器上轮询条件，不驱动 app 的空闲泵。 */
async function untilLocal(cond: () => boolean, timeoutMs = 3000): Promise<boolean> {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (cond()) return true;
    await realSleep(25);
  }
  return cond();
}

test("查到新版本：版本号与更新说明显示，下载进行中展示进度界面，放行后进入安装重启", async () => {
  const home = join("/tmp", "upd-ok-" + randomUUID());
  try {
    const folder = await seedBook(home);
    let releaseDownload: () => void = () => {};
    let dlCalls = 0;
    let installCalls = 0;
    const app = await openUpdateApp(home, folder, {
      checkForUpdate: async (opts: any) => ({ ...FOUND_UPDATE, notes: "语言=" + String(opts && opts.locale) + "；" + FOUND_UPDATE.notes }),
      downloadUpdate: async () => { dlCalls += 1; await new Promise<void>((res) => { releaseDownload = res; }); },
      installAndRestart: async () => { installCalls += 1; },
    });
    await app.press("id:updateCheck");
    await app.waitFor("id:updateAvailable");
    expect(app.texts().some((t: string) => t.includes("0.2.0"))).toBe(true);
    expect(app.texts().some((t: string) => t.includes("语言=zh-CN"))).toBe(true);
    expect(app.shows("id:updateInstallOnQuit")).toBe(true);

    // 不立即 await press：下载 Promise 由测试持有，让流程停在「下载中」状态
    const installPress = app.press("id:updateCheck");
    const sawProgress = await untilLocal(() => app.shows("id:updateProgressWrap"));
    expect(sawProgress).toBe(true);
    expect(dlCalls).toBe(1);
    expect(installCalls).toBe(0);
    expect(app.shows("id:updateCancelDownload")).toBe(true);
    expect(app.texts("id:updateProgressWrap").join("")).toContain("正在下载更新");
    const track = app.layout("id:updateProgressTrack")!;
    expect(track.width).toBeGreaterThan(100);
    expect(app.texts()).not.toContain("安装失败");

    releaseDownload();
    await installPress;
    await app.waitFor("id:updateInstallerOpened", { timeout: 5000 });
    expect(app.texts().some((t: string) => t.includes("安装程序已启动"))).toBe(true);
    expect(installCalls).toBe(1);
    await app.press("id:updateClose");
    await app.waitUntil(() => !app.shows("id:updateDialog"));
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("下载中途点取消后即使下载完成也不安装，再次下载可成功安装", async () => {
  const home = join("/tmp", "upd-cancel-" + randomUUID());
  try {
    const folder = await seedBook(home);
    let releaseFirst: () => void = () => {};
    let dlCalls = 0;
    let installCalls = 0;
    const app = await openUpdateApp(home, folder, {
      checkForUpdate: async () => FOUND_UPDATE,
      downloadUpdate: async () => {
        dlCalls += 1;
        if (dlCalls === 1) await new Promise<void>((res) => { releaseFirst = res; });
      },
      installAndRestart: async () => { installCalls += 1; },
    });
    await app.press("id:updateCheck");
    await app.waitFor("id:updateAvailable");
    const firstInstall = app.press("id:updateCheck");
    const sawCancel = await untilLocal(() => app.shows("id:updateCancelDownload"));
    expect(sawCancel).toBe(true);

    const cancelPress = app.press("id:updateCancelDownload");
    // 确保取消点击先被派发，再让底层下载请求完成（验证 cancelRequested 拦截安装）
    await realSleep(120);
    releaseFirst();
    await Promise.all([firstInstall, cancelPress]);

    await app.waitFor("id:updateCancelHint", { timeout: 5000 });
    expect(app.texts("id:updateCancelHint").join("")).toContain("已取消下载");
    expect(app.shows("id:updateInstallError")).toBe(false);
    expect(app.shows("id:updateInstallerOpened")).toBe(false);
    expect(installCalls).toBe(0);

    await app.press("id:updateCheck");
    await app.waitFor("id:updateInstallerOpened", { timeout: 5000 });
    expect(dlCalls).toBe(2);
    expect(installCalls).toBe(1);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("退出时安装进入待退出状态，点立即重启安装不重复下载直接安装", async () => {
  const home = join("/tmp", "upd-quit-" + randomUUID());
  try {
    const folder = await seedBook(home);
    let dlCalls = 0;
    let quitCalls = 0;
    let restartCalls = 0;
    const app = await openUpdateApp(home, folder, {
      checkForUpdate: async () => FOUND_UPDATE,
      downloadUpdate: async () => { dlCalls += 1; },
      installOnQuit: async () => { quitCalls += 1; },
      installAndRestart: async () => { restartCalls += 1; },
    });
    await app.press("id:updateCheck");
    await app.waitFor("id:updateAvailable");
    await app.press("id:updateInstallOnQuit");
    await app.waitFor("id:updateQuitReady", { timeout: 5000 });
    expect(quitCalls).toBe(1);
    expect(restartCalls).toBe(0);
    expect(dlCalls).toBe(1);

    await app.press("id:updateRestartNow");
    await app.waitFor("id:updateInstallerOpened", { timeout: 5000 });
    expect(restartCalls).toBe(1);
    expect(dlCalls).toBe(1);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("安装失败显示错误指引与手动下载兜底，重试安装不重复下载", async () => {
  const home = join("/tmp", "upd-inst-fail-" + randomUUID());
  try {
    const folder = await seedBook(home);
    let dlCalls = 0;
    let installCalls = 0;
    const app = await openUpdateApp(home, folder, {
      checkForUpdate: async () => FOUND_UPDATE,
      downloadUpdate: async () => { dlCalls += 1; },
      installAndRestart: async () => {
        installCalls += 1;
        if (installCalls === 1) throw new Error("安装权限未授予，请在系统设置中允许");
      },
    });
    await app.press("id:updateCheck");
    await app.waitFor("id:updateAvailable");
    await app.press("id:updateCheck");
    await app.waitFor("id:updateInstallError", { timeout: 5000 });
    expect(app.texts("id:updateInstallError").join("")).toContain("安装权限");
    expect(app.shows("id:updateManualDownload")).toBe(true);

    await app.press("id:updateCheck");
    await app.waitFor("id:updateInstallerOpened", { timeout: 5000 });
    expect(installCalls).toBe(2);
    expect(dlCalls).toBe(1);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("canInstall=false 时展示手动下载入口与链接，点前往下载成功调用 openUrl", async () => {
  const home = join("/tmp", "upd-manual-ok-" + randomUUID());
  const url = "https://downloads.example.com/planar/latest.dmg";
  try {
    const folder = await seedBook(home);
    const app = await openUpdateApp(home, folder, {
      checkForUpdate: async () => ({ ...FOUND_UPDATE, version: "0.3.0", canInstall: false, url }),
    });
    await app.press("id:updateCheck");
    await app.waitFor("id:updateAvailable");
    expect(app.shows("id:updateManualHint")).toBe(true);
    expect(app.shows("id:updateManualDownload")).toBe(true);
    expect(app.shows("id:updateInstallOnQuit")).toBe(false);
    expect(app.shows("id:updateCheck")).toBe(false);

    await app.press("id:updateManualDownload");
    await app.waitUntil(() => app.openedUrls().includes(url));
    expect(app.shows("id:updateManualOpenError")).toBe(false);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("手动下载链接打不开时给出明确错误提示并保留链接文本", async () => {
  const home = join("/tmp", "upd-manual-fail-" + randomUUID());
  const url = "https://downloads.example.com/planar/broken.dmg";
  try {
    const folder = await seedBook(home);
    const app = await openUpdateApp(home, folder, {
      checkForUpdate: async () => ({ ...FOUND_UPDATE, canInstall: false, url }),
    });
    await app.press("id:updateCheck");
    await app.waitFor("id:updateAvailable");
    await app.failOpenUrls(url);
    await app.press("id:updateManualDownload");
    await app.waitFor("id:updateManualOpenError");
    expect(app.texts("id:updateManualOpenError").join("")).toContain("手动复制链接");
    expect(app.shows("id:updateManualUrl")).toBe(true);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});
