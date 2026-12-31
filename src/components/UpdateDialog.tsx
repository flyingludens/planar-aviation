/**
 * 检查更新与安装弹窗：两步打开（idle → 点检查后查询），完整覆盖下载进度、取消下载、
 * 退出时安装、安装失败免重下重试、无自动安装权限时的手动下载链接兜底。
 */
import type { JSX } from "nsh";
import { Scroll, Text, View, effect, signal, untracked } from "nsh";
import { FdButton } from "fang-material-style-nsh";
import { TitlelessWindow } from "./TitlelessWindow";
import {
  applyUpdateInstall,
  cancelUpdateDownload,
  checkUpdate,
  closePanelIf,
  openUpdateDownloadPage,
  panel,
  startUpdateDownload,
} from "../store";
import { progressFillPx, formatDownloadProgressLabel } from "../../domain/update-utils.js";
import {
  ACCENT,
  BORDER_INK,
  ERROR,
  FONT_MD,
  FONT_SM,
  INK_PRIMARY,
  INK_SECONDARY,
  INK_TERTIARY,
  LH_MD,
  LH_SM,
  SPACE_3,
  UI_FONT,
} from "./ui-tokens";

type Phase = "idle" | "checking" | "downloading" | "installing" | "found" | "current" | "quitReady" | "installerOpened" | "failed";
type ProgressView = { received: number; total: number | null; percent: number | null; receivedText?: string; totalText?: string };

export function UpdateDialog(): JSX.Element {
  const phase = signal<Phase>("idle");
  const result = signal<any | null>(null);
  const error = signal("");
  const progress = signal<ProgressView>({ received: 0, total: null, percent: null });
  const downloadedOnce = signal(false);
  const cancelHint = signal("");
  const manualOpenError = signal("");
  const trackW = signal(360);

  const transferBusy = (): boolean => phase() === "downloading" || phase() === "installing";

  const runCheck = async (): Promise<void> => {
    if (phase() === "checking" || transferBusy()) return;
    phase.set("checking");
    error.set("");
    cancelHint.set("");
    manualOpenError.set("");
    downloadedOnce.set(false);
    try {
      const update = await checkUpdate();
      result.set(update);
      if (update.ok !== true) {
        error.set(String(update.error ?? "未知原因"));
        phase.set("failed");
        return;
      }
      phase.set(update.newer === true ? "found" : "current");
    } catch (failure) {
      error.set(failure instanceof Error ? failure.message : String(failure));
      phase.set("failed");
    }
  };

  const runDownloadAndApply = async (mode: "restart" | "quit"): Promise<void> => {
    if (transferBusy() || phase() === "checking") return;
    const info = result();
    const kind = info?.kind === "package" ? "package" : "app";
    error.set("");
    manualOpenError.set("");
    cancelHint.set("");

    if (!downloadedOnce()) {
      phase.set("downloading");
      progress.set({ received: 0, total: null, percent: null });
      const d = await startUpdateDownload({
        kind,
        onProgress: (p: ProgressView) => { if (phase() === "downloading") progress.set(p); },
      });
      if (d.cancelled === true) {
        phase.set("found");
        cancelHint.set("已取消下载，未安装任何内容，可随时重新下载。");
        return;
      }
      if (d.ok !== true) {
        phase.set("found");
        error.set(String(d.error ?? "下载更新失败，请稍后重试。"));
        return;
      }
      downloadedOnce.set(true);
    }

    phase.set("installing");
    const inst = await applyUpdateInstall({ mode, kind });
    if (inst.ok !== true) {
      phase.set("found");
      if (inst.cancelled !== true) error.set(String(inst.error ?? "安装更新失败"));
      return;
    }
    if (mode === "quit") phase.set("quitReady");
    else phase.set("installerOpened");
  };

  const runCancelDownload = (): void => {
    if (phase() !== "downloading") return;
    cancelUpdateDownload();
  };

  const runOpenManual = async (): Promise<void> => {
    manualOpenError.set("");
    const r = await openUpdateDownloadPage(String(result()?.url ?? ""));
    if (r.ok !== true) manualOpenError.set(String(r.error ?? "无法打开下载链接，请复制链接手动访问。"));
  };

  const closeDialog = (): void => {
    if (phase() === "downloading") cancelUpdateDownload();
    closePanelIf("update");
  };

  effect(() => {
    const open = panel() === "update";
    if (!open) {
      untracked(() => { if (phase() === "downloading") cancelUpdateDownload(); });
      return;
    }
    untracked(() => {
      phase.set("idle");
      result.set(null);
      error.set("");
      progress.set({ received: 0, total: null, percent: null });
      downloadedOnce.set(false);
      cancelHint.set("");
      manualOpenError.set("");
    });
  });

  const canInstall = (): boolean => phase() === "found" && result()?.canInstall === true;
  const progressFillWidth = (): number => progressFillPx(trackW(), progress().percent);
  const progressLabel = (): string => phase() === "installing" ? "正在校验并安装更新…" : formatDownloadProgressLabel(progress());

  const closeLabel = (): string => {
    if (phase() === "idle") return "取消";
    if (phase() === "found" && canInstall()) return "稍后";
    if (phase() === "quitReady") return "继续使用";
    return "关闭";
  };

  return (
    <TitlelessWindow
      id="dialog-update"
      testID="updateDialog"
      open={panel() === "update"}
      title="检查更新"
      width={460}
      height={420}
      onClose={closeDialog}
    >
      <View style={{ width: "100%", flexDirection: "column", gap: SPACE_3, minWidth: 0 }}>
        <If when={phase() === "idle"}>
          <View testID="updateIdle" style={{ flexDirection: "column", gap: SPACE_3 }}>
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>检查是否有新版本发布。</Text>
          </View>
        </If>

        <If when={phase() === "checking"}>
          <View testID="updateBusy">
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>正在检查更新…</Text>
          </View>
        </If>

        <If when={phase() === "failed"}>
          <View testID="updateError" style={{ flexDirection: "column", gap: SPACE_3 }}>
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: ERROR }}>
              {"检查更新失败。" + (error() === "" ? "" : String(error()))}
            </Text>
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY }}>
              请检查网络连接或更新源地址，可点下方按钮重新查询。
            </Text>
          </View>
        </If>

        <If when={phase() === "found"}>
          <View testID="updateAvailable" style={{ flexDirection: "column", gap: SPACE_3 }}>
            <UpdateVersionRow label="当前版本" value={versionWithBuild(result()?.current, result()?.currentBuild)} />
            <UpdateVersionRow label="最新版本" value={versionWithBuild(result()?.latest, result()?.latestBuild)} />
            {result()?.kind === "package"
              ? <Text style={tagStyle()}>代码包更新：无需替换原生程序壳，下载校验后重启即可生效。</Text>
              : result()?.shellOnly
                ? <Text style={tagStyle()}>运行环境更新：应用代码已是最新，本次更新内置运行环境。</Text>
                : null}
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>有新版本可用。</Text>
            {String(result()?.notes ?? "") !== ""
              ? (
                <Scroll style={{ maxHeight: 104, minHeight: 0, width: "100%", backgroundColor: "transparent" }}>
                  <Text testID="updateNotes" style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_SECONDARY }}>{String(result()?.notes ?? "")}</Text>
                </Scroll>
              )
              : null}
            {result()?.canInstall !== true
              ? (
                <View testID="updateManualHint" style={{ flexDirection: "column", gap: 6 }}>
                  <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_SECONDARY }}>
                    当前运行方式不支持自动替换安装（如开发运行或受管安装包），请前往下载页手动下载更新。
                  </Text>
                  {String(result()?.url ?? "") !== ""
                    ? <Text testID="updateManualUrl" style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY }}>{String(result()?.url ?? "")}</Text>
                    : null}
                </View>
              )
              : null}
            {cancelHint() !== ""
              ? <Text testID="updateCancelHint" style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_SECONDARY }}>{cancelHint()}</Text>
              : null}
            {error() !== ""
              ? <Text testID="updateInstallError" style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: ERROR }}>{String(error())}</Text>
              : null}
            {manualOpenError() !== ""
              ? <Text testID="updateManualOpenError" style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: ERROR }}>{manualOpenError()}</Text>
              : null}
          </View>
        </If>

        <If when={phase() === "downloading" || phase() === "installing"}>
          <View testID="updateProgressWrap" style={{ flexDirection: "column", gap: SPACE_3 }}>
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>{progressLabel()}</Text>
            <View
              testID="updateProgressTrack"
              onLayout={(e: { bounds: { size: { width: number } } }) => { const w = e.bounds.size.width; if (w > 0) trackW.set(w); }}
              style={{ width: "100%", height: 8, borderRadius: 4, backgroundColor: "rgba(128,128,128,0.2)", overflow: "hidden" }}
            >
              <View testID="updateProgressFill" style={{ height: "100%", width: progressFillWidth(), backgroundColor: ACCENT, borderRadius: 3 }} />
            </View>
            {phase() === "downloading"
              ? <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY }}>下载完成后会自动校验更新包签名与完整性，期间可点击「取消下载」中止。</Text>
              : null}
          </View>
        </If>

        <If when={phase() === "quitReady"}>
          <View testID="updateQuitReady" style={{ flexDirection: "column", gap: SPACE_3 }}>
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>更新已就绪，退出应用后自动安装。</Text>
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_SECONDARY }}>
              你可以继续当前写作；保存并完全退出应用后，下次启动即为最新版本。也可以点击下方按钮立即重启安装。
            </Text>
          </View>
        </If>

        <If when={phase() === "installerOpened"}>
          <View testID="updateInstallerOpened" style={{ flexDirection: "column", gap: SPACE_3 }}>
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>安装程序已启动。</Text>
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_SECONDARY }}>
              应用即将关闭以完成安装；若系统弹出安装确认窗口，请按提示完成安装。
            </Text>
          </View>
        </If>

        <If when={phase() === "current"}>
          <View testID="updateUpToDate" style={{ flexDirection: "column", gap: SPACE_3 }}>
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>已是最新版本。</Text>
            <UpdateVersionRow label="当前版本" value={versionWithBuild(result()?.current, result()?.currentBuild)} />
          </View>
        </If>

        <View style={{ paddingTop: SPACE_3, flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: SPACE_3, flexWrap: "wrap" }}>
          <FdButton
            testID="updateClose"
            variant="text"
            disabled={transferBusy()}
            accessibilityLabel={closeLabel()}
            onPress={() => closePanelIf("update")}
          >
            {closeLabel()}
          </FdButton>

          <If when={phase() === "idle" || phase() === "checking" || phase() === "failed" || phase() === "current" || canInstall()}>
            <FdButton
              testID="updateCheck"
              variant="filled"
              disabled={phase() === "checking" || transferBusy()}
              accessibilityLabel={phase() === "failed" ? "重试" : canInstall() ? "安装并重启" : phase() === "current" ? "再次检查" : "检查"}
              onPress={() => {
                if (canInstall()) void runDownloadAndApply("restart");
                else void runCheck();
              }}
            >
              {canInstall() ? "安装并重启" : phase() === "failed" ? "重试" : phase() === "current" ? "再次检查" : phase() === "checking" ? "正在检查…" : "检查"}
            </FdButton>
          </If>

          <If when={canInstall()}>
            <FdButton
              testID="updateInstallOnQuit"
              variant="outlined"
              accessibilityLabel="退出时安装"
              onPress={() => { void runDownloadAndApply("quit"); }}
            >
              退出时安装
            </FdButton>
          </If>

          <If when={phase() === "found" && String(result()?.url ?? "") !== "" && (!canInstall() || error() !== "")}>
            <FdButton
              testID="updateManualDownload"
              variant={canInstall() ? "outlined" : "filled"}
              accessibilityLabel="前往下载"
              onPress={() => { void runOpenManual(); }}
            >
              前往下载
            </FdButton>
          </If>

          <If when={phase() === "downloading"}>
            <FdButton
              testID="updateCancelDownload"
              variant="outlined"
              accessibilityLabel="取消下载"
              onPress={() => runCancelDownload()}
            >
              取消下载
            </FdButton>
          </If>

          <If when={phase() === "quitReady"}>
            <FdButton
              testID="updateRestartNow"
              variant="filled"
              accessibilityLabel="立即重启安装"
              onPress={() => { void runDownloadAndApply("restart"); }}
            >
              立即重启安装
            </FdButton>
          </If>
        </View>
      </View>
    </TitlelessWindow>
  );
}

function versionWithBuild(v: unknown, b: unknown): string {
  const ver = String(v ?? "");
  return typeof b === "number" && Number.isFinite(b) ? ver + " (" + String(b) + ")" : ver;
}

function tagStyle() {
  return { fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: ACCENT };
}

function UpdateVersionRow(props: { label: string; value: string }): JSX.Element {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE_3, minWidth: 0 }}>
      <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_SM, fontWeight: 400, color: INK_PRIMARY, flexShrink: 0 }}>{props.label}</Text>
      <View style={{ flex: 1, minWidth: 0 }} />
      <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY, minWidth: 0 }}>{props.value}</Text>
    </View>
  );
}
