/**
 * 导出弹窗：与 ConfirmDialog / 新建类弹窗统一的紧凑表单弹窗骨架，支持 Markdown 与 PDF 两种格式。
 */
import type { JSX } from "nsh";
import { View, signal, untracked } from "nsh";
import { FdSelect } from "fang-material-style-nsh";
import { AppInput } from "./app-input";
import { CompactFormDialog } from "./CompactFormDialog";
import { ActionButton } from "./ui-buttons";
import { DLG_INLINE_ROW_STYLE, DialogBodyText, DialogField } from "./dialog-typography";
import { browseDirectory, closePanel, panel } from "../store/ui";
import { closeSaveAs, exportBook, exportBookPdf, prepareExport, saveAs } from "../store/save";
import { pickDirectory } from "../store/book";

const joinPath = (base: string, tail: string): string => {
  const b = base.replace(/\/+$/, "");
  const t = tail.replace(/^\/+/, "");
  if (b === "") return t;
  if (t === "") return b;
  return `${b}/${t}`;
};

function placeOptions(home: string, current: string): Array<{ value: string; label: string }> {
  if (home === "") return [];
  const opts = [
    { value: joinPath(home, "Desktop"), label: "桌面" },
    { value: joinPath(home, "Documents"), label: "文稿" },
    { value: joinPath(home, "Downloads"), label: "下载" },
  ];
  if (current !== "" && !opts.some((o) => o.value === current)) opts.push({ value: current, label: current });
  return opts;
}

function nameWithFormat(name: string, fmt: "md" | "pdf"): string {
  const stem = name.trim().replace(/\.(md|markdown|pdf|txt)$/i, "");
  return (stem === "" ? "manuscript" : stem) + (fmt === "pdf" ? ".pdf" : ".md");
}

export function ExportDialog(): JSX.Element {
  const filename = signal(String(saveAs()?.name ?? "manuscript.md"));
  const format = signal<"md" | "pdf">("md");
  const place = signal("");
  const homeDir = signal("");
  const busy = signal(false);
  const errorText = signal("");

  untracked(() => {
    void browseDirectory("").then((directory: any) => {
      const home = typeof directory?.path === "string" ? directory.path : "";
      homeDir.set(home);
      if (place() === "" && home !== "") place.set(joinPath(home, "Desktop"));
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
        const res = format() === "pdf" ? await exportBookPdf(place().trim(), name) : await exportBook(place().trim(), name);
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
    <CompactFormDialog
      id="dialog-export"
      testID="exportDialog"
      title="导出书籍"
      width={400}
      open={panel() === "export"}
      initialHeight={370}
      cancelTestID="exportCancel"
      confirmTestID="exportConfirm"
      confirmLabel="导出"
      confirmAccessibilityLabel="导出"
      confirmDisabled={filename().trim() === ""}
      busy={busy()}
      onCancel={closeDialog}
      onConfirm={() => { void runSave(); }}
    >
      <DialogField label="保存为">
        <AppInput
          testID="exportNameInput"
          value={filename()}
          onChange={({ value }) => filename.set(value ?? "")}
          onSubmit={() => { void runSave(); }}
          accessibilityLabel="保存为"
          disabled={busy()}
          class="w-full min-w-0"
        />
      </DialogField>
      <DialogField label="格式">
        <FdSelect
          testID="exportFormatSelect"
          variant="filled"
          options={[
            { value: "md", label: "Markdown（.md）" },
            { value: "pdf", label: "PDF 文档（.pdf）" },
          ]}
          value={format()}
          placeholder="Markdown（.md）"
          disabled={busy()}
          onChange={({ value: v }) => {
            if (v === "md" || v === "pdf") {
              format.set(v);
              filename.set(nameWithFormat(filename(), v));
            }
          }}
        />
      </DialogField>
      <DialogField label="位置">
        <View style={DLG_INLINE_ROW_STYLE}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <FdSelect
              testID="exportPlaceSelect"
              variant="filled"
              options={placeOptions(homeDir(), place())}
              value={place()}
              placeholder="桌面"
              disabled={busy()}
              onChange={({ value: v }) => {
                if (v !== null) place.set(v);
              }}
            />
          </View>
          <ActionButton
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
          </ActionButton>
        </View>
      </DialogField>
      {errorText() !== "" ? (
        <View testID="exportError">
          <DialogBodyText>{errorText()}</DialogBodyText>
        </View>
      ) : null}
    </CompactFormDialog>
  );
}