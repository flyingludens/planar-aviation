/**
 * 导出弹窗（原版 shared/save-dialog.js），使用统一无标题窗口 TitlelessWindow 与默认紧凑 AppInput / FdSelect / FdButton。
 */
import type { JSX } from "nsh";
import { Text, View, signal, untracked } from "nsh";
import { FdButton, FdSelect } from "fang-material-style-nsh";
import { AppInput } from "./app-input";
import { TitlelessWindow } from "./TitlelessWindow";
import {
  browseDirectory,
  closePanel,
  closeSaveAs,
  currentFolder,
  exportBook,
  library,
  panel,
  pickDirectory,
  prepareExport,
  saveAs,
} from "../store";
import { FONT_MD, FONT_SM, INK_PRIMARY, LH_SM, SPACE_2, SPACE_3, UI_FONT } from "./ui-tokens";

const joinPath = (base: string, tail: string): string => {
  const b = base.replace(/\/+$/, "");
  const t = tail.replace(/^\/+/, "");
  if (b === "") return t;
  if (t === "") return b;
  return `${b}/${t}`;
};

export function ExportDialog(): JSX.Element {
  const filename = signal(String(saveAs()?.name ?? "manuscript.md"));
  const place = signal("");
  const homeDir = signal("");
  const bookDir = signal("");
  const busy = signal(false);
  const errorText = signal("");

  untracked(() => {
    const base = library();
    bookDir.set(base === "" ? "" : joinPath(base, currentFolder()));
    void browseDirectory("").then((directory: any) => {
      const home = typeof directory?.path === "string" ? directory.path : "";
      homeDir.set(home);
      if (place() === "") place.set(home);
    });
    if (saveAs() === null) {
      void prepareExport()
        .then((result) => {
          if (!result.ok) errorText.set(result.message ?? "这部作品还没有任何正文，没有可导出的内容。");
          else filename.set(String(saveAs()?.name ?? "manuscript.md"));
        })
        .catch((failure: unknown) => {
          errorText.set(failure instanceof Error ? failure.message : String(failure ?? "准备导出失败。"));
        });
    }
  });

  const closeDialog = (): void => {
    closeSaveAs();
    if (panel() === "export") closePanel();
  };

  const runSave = (): Promise<void> => {
    if (busy()) return Promise.resolve();
    const name = filename().trim();
    if (name === "") {
      errorText.set("保存为 不能为空。");
      return Promise.resolve();
    }
    busy.set(true);
    errorText.set("");
    void (async () => {
      try {
        const res = await exportBook(place().trim(), name);
        if (!res.ok) {
          errorText.set(res.error ?? "导出失败：文件没有保存到本地。");
          return;
        }
        closeDialog();
      } catch (failure) {
        errorText.set(failure instanceof Error ? failure.message : String(failure ?? "导出失败：文件没有保存到本地。"));
      } finally {
        busy.set(false);
      }
    })();
    return Promise.resolve();
  };

  return (
    <TitlelessWindow
      id="dialog-export"
      open={panel() === "export"}
      title="导出书籍"
      testID="exportDialog"
      width={380}
      height={280}
      onClose={closeDialog}
    >
      <View style={{ width: "100%", flexDirection: "column", gap: SPACE_2, minWidth: 0 }}>
        <View style={{ flexDirection: "column", gap: 4, minWidth: 0 }}>
          <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_SM, fontWeight: 400, color: INK_PRIMARY }}>保存为</Text>
          <AppInput
            testID="exportNameInput"
            value={filename()}
            onChange={({ value }) => filename.set(value ?? "")}
            onSubmit={() => { void runSave(); }}
            accessibilityLabel="保存为"
            disabled={busy()}
            class="w-full min-w-0"
          />
        </View>
        <View style={{ flexDirection: "column", gap: 4, minWidth: 0 }}>
          <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_SM, fontWeight: 400, color: INK_PRIMARY }}>位置</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE_3, minWidth: 0 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <FdSelect
                testID="exportPlaceSelect"
                variant="filled"
                options={[
                  { value: homeDir(), label: "主目录" },
                  { value: bookDir(), label: "书籍目录" },
                ]}
                value={place()}
                placeholder="主目录"
                disabled={busy()}
                onChange={({ value: v }) => {
                  if (v !== null) place.set(v);
                }}
              />
            </View>
            <FdButton
              testID="exportBrowse"
              accessibilityLabel="选择目录"
              variant="text"
              disabled={busy()}
              onPress={() => {
                void (async () => {
                  const picked = await pickDirectory();
                  if (picked !== null && picked !== undefined) place.set(String(picked));
                })();
              }}
            >
              选择目录
            </FdButton>
          </View>
        </View>
        <If when={errorText() !== ""}>
          <View testID="exportError" style={{ flexShrink: 0 }}>
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY }}>{errorText()}</Text>
          </View>
        </If>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: SPACE_3 }}>
          <FdButton testID="exportCancel" variant="text" onPress={closeDialog}>取消</FdButton>
          <FdButton
            testID="exportConfirm"
            accessibilityLabel="导出"
            variant="filled"
            disabled={busy() || filename().trim() === ""}
            onPress={() => { void runSave(); }}
          >
            导出
          </FdButton>
        </View>
      </View>
    </TitlelessWindow>
  );
}
