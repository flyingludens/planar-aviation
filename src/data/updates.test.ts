import { expect, test } from "nsh/test";
import {
  checkAppUpdate, downloadAppUpdate, cancelAppUpdateDownload, isUpdateDownloading,
  applyDownloadedAppUpdate, openAppUpdatePage, setUpdaterBackendForTests, resetUpdaterBackendForTests,
} from "./updates.js";
import { progressFillPx, formatDownloadProgressLabel } from "../../domain/update-utils.js";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("下载进度回调换算百分比与 MB 文本，进度条像素与文字标签函数一致", async () => {
  const events: any[] = [];
  setUpdaterBackendForTests({
    downloadUpdate: async (onProgress: any) => {
      onProgress({ received: 25 * 1024 * 1024, total: 100 * 1024 * 1024 });
      onProgress({ received: 60 * 1024 * 1024, total: 100 * 1024 * 1024 });
      onProgress({ received: 12 * 1024 * 1024, total: null });
    },
  });
  try {
    const r = await downloadAppUpdate({ onProgress: (p: any) => events.push(p) });
    expect(r.ok).toBe(true);
    expect(events.length).toBe(3);
    expect(events[0].percent).toBe(25);
    expect(events[0].receivedText).toBe("25.0 MB");
    expect(events[0].totalText).toBe("100 MB");
    expect(events[1].percent).toBe(60);
    expect(events[2].percent).toBe(null);
    expect(formatDownloadProgressLabel(events[0])).toContain("25%");
    expect(formatDownloadProgressLabel(events[2])).toBe("正在下载更新…（已下载 12.0 MB）");
    expect(progressFillPx(400, 25)).toBe(100);
    expect(progressFillPx(400, null)).toBe(0);
  } finally {
    resetUpdaterBackendForTests();
  }
});

test("取消下载通过 AbortSignal 立即中止原生下载并返回 cancelled，不误报为失败", async () => {
  let sawSignal = false;
  setUpdaterBackendForTests({
    downloadUpdate: async (_onProgress: any, opts: any) => {
      sawSignal = opts?.signal instanceof AbortSignal;
      await new Promise((_resolve, reject) => {
        opts.signal.addEventListener("abort", () => reject(Object.assign(new Error("stop"), { name: "AbortError" })), { once: true });
      });
    },
  });
  try {
    const pending = downloadAppUpdate({});
    await wait(20);
    expect(isUpdateDownloading()).toBe(true);
    expect(cancelAppUpdateDownload().cancelled).toBe(true);
    const r = await pending;
    expect(sawSignal).toBe(true);
    expect(r.ok).toBe(false);
    expect(r.cancelled).toBe(true);
    expect(isUpdateDownloading()).toBe(false);
  } finally {
    resetUpdaterBackendForTests();
  }
});

test("即使下载源忽略 signal 晚到完成，已请求取消也绝不进入安装；并发下载被拦截", async () => {
  let installCalled = 0;
  setUpdaterBackendForTests({
    downloadUpdate: async () => { await wait(90); },
    installAndRestart: async () => { installCalled += 1; },
  });
  try {
    const first = downloadAppUpdate({});
    await wait(10);
    const second = await downloadAppUpdate({});
    expect(second.ok).toBe(false);
    expect(String(second.error)).toContain("正在进行中");
    cancelAppUpdateDownload();
    const r1 = await first;
    expect(r1.cancelled).toBe(true);
    // 模拟上层拿到取消结果后不调用安装
    if (r1.ok) await applyDownloadedAppUpdate({});
    expect(installCalled).toBe(0);
  } finally {
    resetUpdaterBackendForTests();
  }
});

test("applyDownloadedAppUpdate 三种安装方式路由正确，错误码翻译为指引", async () => {
  const calls: string[] = [];
  setUpdaterBackendForTests({
    installOnQuit: async () => { calls.push("quit"); },
    installAndRestart: async () => { calls.push("restart"); },
    restartToPackage: async () => { calls.push("pkgRestart"); },
  });
  try {
    const a = await applyDownloadedAppUpdate({ mode: "quit" });
    expect(a.ok && a.readyOnQuit).toBe(true);
    const b = await applyDownloadedAppUpdate({ mode: "restart" });
    expect(b.ok && b.installerOpened).toBe(true);
    const c = await applyDownloadedAppUpdate({ kind: "package" });
    expect(c.ok).toBe(true);
    expect(calls).toEqual(["quit", "restart", "pkgRestart"]);

    setUpdaterBackendForTests({
      installOnQuit: async () => { throw Object.assign(new Error("x"), { code: "ERR_NSH_UPDATE_NOT_DOWNLOADED" }); },
    });
    const d = await applyDownloadedAppUpdate({ mode: "quit" });
    expect(d.ok).toBe(false);
    expect(String(d.error)).toContain("下载完成");
  } finally {
    resetUpdaterBackendForTests();
  }
});

test("检查更新参数去重（channel 与 url 不混传）与代码包热更识别、手动 openUrl 兜底", async () => {
  const seenOpts: any[] = [];
  setUpdaterBackendForTests({
    shellInfo: () => ({ version: "0.1.0", build: 3, nshVersion: "0.11.0", packages: true }),
    checkForUpdate: async (opts: any) => { seenOpts.push(opts); return null; },
    checkForPackage: async () => ({ version: "0.2.0", build: 5, notes: "热更代码包", size: 2048 }),
  });
  try {
    const r = await checkAppUpdate({ url: "https://feed.example.com/manifest.json", channel: "beta" });
    expect(seenOpts.length).toBe(1);
    expect(seenOpts[0].channel).toBe("beta");
    expect(seenOpts[0].url).toBeUndefined();
    expect(seenOpts[0].locale).toBe("zh-CN");
    expect(r.kind).toBe("package");
    expect(r.newer).toBe(true);
    expect(r.canInstall).toBe(true);
    expect(r.latest).toBe("0.2.0");
    expect(r.current).toBe("0.1.0");
  } finally {
    resetUpdaterBackendForTests();
  }

  const opened: string[] = [];
  setUpdaterBackendForTests({
    openUrl: async (u: string) => { opened.push(u); return { opened: false }; },
  });
  try {
    const bad = await openAppUpdatePage("");
    expect(bad.ok).toBe(false);
    const noApp = await openAppUpdatePage("https://example.com/a.dmg");
    expect(noApp.ok).toBe(false);
    expect(String(noApp.error)).toContain("手动复制");
    expect(opened).toEqual(["https://example.com/a.dmg"]);
  } finally {
    resetUpdaterBackendForTests();
  }
});
