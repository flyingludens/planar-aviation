/**
 * 检查更新弹窗：检查由 Native Shell 更新源提供版本信息，安装走系统更新器。
 * 对应原版 update-dialog.js 的两步流程：打开停在 idle，点「检查」才查询。
 */
import type { JSX } from "nsh";
import { Text, View, effect, signal, untracked } from "nsh";
import { FdButton } from "fang-material-style-nsh";
import { TitlelessWindow } from "./TitlelessWindow";
import { checkUpdate, closePanelIf, installUpdate, panel } from "../store";
import {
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

type Phase = "idle" | "checking" | "found" | "current" | "failed";

export function UpdateDialog(): JSX.Element {
  const phase = signal<Phase>("idle");
  const result = signal<any | null>(null);
  const error = signal("");
  const installing = signal(false);

  const runCheck = async (): Promise<void> => {
    if (phase() === "checking" || installing()) return;
    phase.set("checking");
    error.set("");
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

  const runInstall = async (): Promise<void> => {
    if (installing()) return;
    installing.set(true);
    error.set("");
    try {
      const installed = await installUpdate();
      if (installed.ok !== true) error.set(String(installed.error ?? "未知原因"));
    } catch (failure) {
      error.set(failure instanceof Error ? failure.message : String(failure ?? "安装更新失败"));
    } finally {
      installing.set(false);
    }
  };

  effect(() => {
    const open = panel() === "update";
    if (!open) return;
    untracked(() => {
      phase.set("idle");
      result.set(null);
      error.set("");
      installing.set(false);
    });
  });

  const busy = (): boolean => phase() === "checking";
  const canInstall = (): boolean => phase() === "found" && result()?.canInstall === true;

  return (
    <TitlelessWindow
      id="dialog-update"
      testID="updateDialog"
      open={panel() === "update"}
      title="检查更新"
      width={440}
      height={280}
      onClose={() => closePanelIf("update")}
    >
      <View style={{ width: "100%", flexDirection: "column", gap: SPACE_3, minWidth: 0 }}>
        <If when={phase() === "idle"}>
          <View testID="updateIdle">
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>检查是否有新版本发布。</Text>
          </View>
        </If>
        <If when={busy()}>
          <View testID="updateBusy">
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>正在检查更新…</Text>
          </View>
        </If>
        <If when={!busy() && phase() === "failed"}>
          <View testID="updateError" style={{ flexDirection: "column", gap: SPACE_3 }}>
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>
              {`检查更新失败。${error() === "" ? "" : `（${error()}）`}`}
            </Text>
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY }}>
              可点下方按钮重新查询，或稍后再试。
            </Text>
          </View>
        </If>
        <If when={!busy() && phase() === "found"}>
          <View testID="updateAvailable" style={{ flexDirection: "column", gap: SPACE_3 }}>
            <UpdateVersionRow label="当前版本" value={String(result()?.current ?? "")} />
            <UpdateVersionRow label="最新版本" value={String(result()?.latest ?? "")} />
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>有新版本可用。</Text>
            {String(result()?.notes ?? "") !== ""
              ? <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_SECONDARY }}>{String(result()?.notes ?? "")}</Text>
              : null}
            {error() !== ""
              ? <Text testID="updateInstallError" style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY }}>{`安装失败：${error()}`}</Text>
              : null}
          </View>
        </If>
        <If when={!busy() && phase() === "current"}>
          <View testID="updateUpToDate" style={{ flexDirection: "column", gap: SPACE_3 }}>
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>已是最新版本。</Text>
            <UpdateVersionRow label="当前版本" value={String(result()?.current ?? "")} />
          </View>
        </If>
        <View style={{ paddingTop: SPACE_3, flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: SPACE_3 }}>
          <FdButton
            testID="updateClose"
            variant="text"
            disabled={installing()}
            accessibilityLabel={phase() === "idle" ? "取消" : phase() === "found" && canInstall() ? "稍后" : "关闭"}
            onPress={() => closePanelIf("update")}
          >
            {phase() === "idle" ? "取消" : phase() === "found" && canInstall() ? "稍后" : "关闭"}
          </FdButton>
          <If when={phase() === "idle" || phase() === "failed" || canInstall()}>
            <FdButton
              testID="updateCheck"
              variant="filled"
              disabled={busy() || installing()}
              accessibilityLabel={phase() === "failed" ? "重试" : canInstall() ? "安装并重启" : "检查"}
              onPress={() => {
                if (canInstall()) void runInstall();
                else void runCheck();
              }}
            >
              {installing() ? "正在安装…" : phase() === "failed" ? "重试" : canInstall() ? "安装并重启" : "检查"}
            </FdButton>
          </If>
        </View>
      </View>
    </TitlelessWindow>
  );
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
