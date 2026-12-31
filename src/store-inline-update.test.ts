import { expect, test } from "nsh/test";
import { runInlineUpdateCheck, pressInlineUpdateAction, confirmInlineUpdateRestart, dismissInlineUpdateRestart, inlineUpdateStatus, inlineUpdatePercent, isUpdateRestartPromptOpen, updateRestartError } from "./store/update";
import { inlineUpdateRowModel } from "../domain/update-inline.js";
import { setUpdaterBackendForTests, resetUpdaterBackendForTests } from "./data/updates.js";

test("store 行内更新状态机：45% 进度写入信号映射为「安装 45%」，下完弹重启框、稍后保留、确认免重下直装", async () => {
  let seenPctDuringDownload: number | null = null;
  let dlCalls = 0;
  let installCalls = 0;
  setUpdaterBackendForTests({
    checkForUpdate: async () => ({ version: "0.2.0", notes: "n", url: "https://example.com/a.zip", canInstall: true, shell: false }),
    downloadUpdate: async (onProgress: any) => {
      dlCalls += 1;
      onProgress({ received: 45, total: 100 });
      seenPctDuringDownload = inlineUpdatePercent();
    },
    installAndRestart: async () => { installCalls += 1; },
  });
  try {
    await runInlineUpdateCheck();
    expect(inlineUpdateStatus()).toBe("available");
    expect(inlineUpdateRowModel({ status: inlineUpdateStatus(), info: { latest: "0.2.0", canInstall: true, kind: "app" } }).label).toBe("v0.2.0 安装");

    await pressInlineUpdateAction();
    expect(seenPctDuringDownload).toBe(45);
    expect(inlineUpdateRowModel({ status: "downloading", percent: seenPctDuringDownload }).label).toBe("安装 45%");
    expect(inlineUpdateStatus()).toBe("ready");
    expect(isUpdateRestartPromptOpen()).toBe(true);
    expect(dlCalls).toBe(1);
    expect(installCalls).toBe(0);

    dismissInlineUpdateRestart();
    expect(isUpdateRestartPromptOpen()).toBe(false);
    expect(inlineUpdateStatus()).toBe("ready");

    await pressInlineUpdateAction(); // ready 状态再点子按钮 → 直接重开确认框，不再下载
    expect(isUpdateRestartPromptOpen()).toBe(true);
    expect(dlCalls).toBe(1);

    await confirmInlineUpdateRestart();
    expect(installCalls).toBe(1);
    expect(dlCalls).toBe(1);
    expect(isUpdateRestartPromptOpen()).toBe(false);
  } finally {
    resetUpdaterBackendForTests();
  }
});

test("store 行内更新：安装失败错误保留在确认框内供重试，确认期间防重复点击", async () => {
  let installCalls = 0;
  setUpdaterBackendForTests({
    checkForUpdate: async () => ({ version: "0.2.0", notes: "", url: "https://example.com/a.zip", canInstall: true, shell: false }),
    downloadUpdate: async () => {},
    installAndRestart: async () => {
      installCalls += 1;
      if (installCalls === 1) throw new Error("安装目录权限不足");
    },
  });
  try {
    await runInlineUpdateCheck();
    await pressInlineUpdateAction();
    expect(isUpdateRestartPromptOpen()).toBe(true);
    await confirmInlineUpdateRestart();
    expect(isUpdateRestartPromptOpen()).toBe(true); // 失败时确认框保留显示错误
    expect(updateRestartError()).toContain("权限");
    expect(inlineUpdateStatus()).toBe("ready");
    await confirmInlineUpdateRestart();
    expect(installCalls).toBe(2);
    expect(isUpdateRestartPromptOpen()).toBe(false);
    expect(updateRestartError()).toBe("");
  } finally {
    resetUpdaterBackendForTests();
  }
});
