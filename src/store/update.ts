/** store 软件自更新域：整包更新检查、下载进度与重启安装状态机。 */
import { applyDownloadedAppUpdate, cancelAppUpdateDownload, checkAppUpdate, downloadAppUpdate, openAppUpdatePage } from "../data/updates";
import { inlineUpdateInfoSignal, inlineUpdatePercentSignal, inlineUpdateStatusSignal, notify, updateRestartBusySignal, updateRestartErrorSignal, updateRestartPromptSignal } from "./base";
import type { InlineUpdateStatus } from "./base";

export function inlineUpdateStatus(): InlineUpdateStatus { return inlineUpdateStatusSignal(); }

export function inlineUpdateInfo(): any | null { return inlineUpdateInfoSignal(); }

export function inlineUpdatePercent(): number | null { return inlineUpdatePercentSignal(); }

export function isUpdateRestartPromptOpen(): boolean { return updateRestartPromptSignal(); }

export function updateRestartBusy(): boolean { return updateRestartBusySignal(); }

export function updateRestartError(): string { return updateRestartErrorSignal(); }

export async function runInlineUpdateCheck(): Promise<void> {
  const st = inlineUpdateStatusSignal();
  if (st === "checking" || st === "downloading" || st === "installing") return;
  inlineUpdateStatusSignal.set("checking");
  inlineUpdatePercentSignal.set(null);
  try {
    const r = await checkUpdate();
    if (r.ok === true && r.newer === true) {
      inlineUpdateInfoSignal.set(r);
      inlineUpdateStatusSignal.set("available");
    } else {
      inlineUpdateInfoSignal.set(null);
      inlineUpdateStatusSignal.set("idle");
      if (r.ok === true) notify("已是最新版本（当前 v" + String(r.current ?? "") + "）");
      else notify("检查更新失败：" + String(r.error ?? "请检查网络或更新源"), "error");
    }
  } catch (failure) {
    inlineUpdateInfoSignal.set(null);
    inlineUpdateStatusSignal.set("idle");
    notify("检查更新失败：" + (failure instanceof Error ? failure.message : String(failure)), "error");
  }
}

export async function pressInlineUpdateAction(): Promise<void> {
  const st = inlineUpdateStatusSignal();
  if (st === "downloading" || st === "installing" || st === "checking") return;
  if (st === "ready") {
    updateRestartErrorSignal.set("");
    updateRestartPromptSignal.set(true);
    return;
  }
  if (st !== "available") return;
  const info = inlineUpdateInfoSignal();
  if (!info) return;
  if (info.canInstall !== true) {
    const m = await openUpdateDownloadPage(String(info.url ?? ""));
    notify(m.ok ? "已在浏览器打开新版本 v" + String(info.latest ?? "") + " 下载页" : "打开下载页失败：" + String(m.error ?? ""), m.ok ? "info" : "error");
    return;
  }
  inlineUpdateStatusSignal.set("downloading");
  inlineUpdatePercentSignal.set(null);
  const d = await startUpdateDownload({
    onProgress: (p: any) => {
      if (typeof p?.percent === "number") inlineUpdatePercentSignal.set(p.percent);
    },
  });
  if (d.cancelled === true) {
    inlineUpdatePercentSignal.set(null);
    inlineUpdateStatusSignal.set("available");
    return;
  }
  if (d.ok !== true) {
    inlineUpdatePercentSignal.set(null);
    inlineUpdateStatusSignal.set("available");
    notify("下载更新失败：" + String(d.error ?? "请稍后重试"), "error");
    return;
  }
  inlineUpdatePercentSignal.set(100);
  inlineUpdateStatusSignal.set("ready");
  updateRestartErrorSignal.set("");
  updateRestartPromptSignal.set(true);
}

export async function confirmInlineUpdateRestart(): Promise<void> {
  if (updateRestartBusySignal()) return;
  const info = inlineUpdateInfoSignal();
  updateRestartBusySignal.set(true);
  updateRestartErrorSignal.set("");
  inlineUpdateStatusSignal.set("installing");
  try {
    const r = await applyUpdateInstall();
    if (r.ok === true) {
      updateRestartPromptSignal.set(false);
      inlineUpdateStatusSignal.set("ready");
      if (r.installerOpened) notify("安装程序已启动，请按提示完成安装");
    } else {
      inlineUpdateStatusSignal.set("ready");
      updateRestartErrorSignal.set(String(r.error ?? "安装失败，请重试"));
    }
  } finally {
    updateRestartBusySignal.set(false);
  }
}

export function dismissInlineUpdateRestart(): void {
  if (updateRestartBusySignal()) return;
  updateRestartPromptSignal.set(false);
}

export async function checkUpdate(options?: { url?: string; channel?: string }): Promise<any> {
  try {
    return { ok: true, ...(await checkAppUpdate(options)) };
  } catch (failure) {
    return { ok: false, error: failure instanceof Error ? failure.message : String(failure ?? "CHECK_UPDATE_FAILED") };
  }
}

export async function startUpdateDownload(options?: { kind?: string; onProgress?: (p: any) => void; signal?: AbortSignal }): Promise<{ ok: boolean; cancelled?: boolean; error?: string }> {
  return downloadAppUpdate({
    ...(options?.onProgress ? { onProgress: options.onProgress } : {}),
    ...(options?.signal ? { signal: options.signal } : {}),
  });
}

export function cancelUpdateDownload(): { cancelled: boolean } {
  return cancelAppUpdateDownload();
}

export async function applyUpdateInstall(_options?: { mode?: string; kind?: string }): Promise<{ ok: boolean; readyOnQuit?: boolean; installerOpened?: boolean; cancelled?: boolean; error?: string }> {
  return applyDownloadedAppUpdate({});
}

export async function openUpdateDownloadPage(url: string): Promise<{ ok: boolean; error?: string }> {
  return openAppUpdatePage(url);
}

