/**
 * 新建书弹窗：统一无标题窗口 TitlelessWindow + 默认紧凑 AppInput + FdButton，保留原有 testID 与打开/取消/创建行为。
 */
import type { JSX } from "nsh";
import { Text, View, effect, signal, untracked } from "nsh";
import { FdButton } from "fang-material-style-nsh";
import { AppInput } from "./app-input";
import { TitlelessWindow } from "./TitlelessWindow";
import { createBook, notify, openBook, openDirectory, pickDirectory } from "../store";
import { FONT_SM, INK_PRIMARY, LH_SM, SPACE_3, SPACE_4, UI_FONT } from "./ui-tokens";

export interface NewBookDialogProps {
  /** 是否打开。 */
  open?: boolean;
  /** 关闭回调。 */
  onClose: () => void;
  /** 组件配置字段。 */
  onCreated?: (event: { folder: string }) => void;
}

export function NewBookDialog(props: NewBookDialogProps): JSX.Element {
  const draft = signal("");
  const busy = signal(false);
  const error = signal("");

  effect(() => {
    const isOpen = props.open ?? true;
    untracked(() => {
      if (isOpen) {
        draft.set("");
        error.set("");
      }
    });
  });

  const close = (): void => {
    if (busy()) return;
    props.onClose();
  };

  const create = async (): Promise<void> => {
    const title = draft().trim();
    if (title === "" || busy()) return;
    busy.set(true);
    error.set("");
    try {
      const createdBook = await createBook(title);
      if (createdBook === null || createdBook === undefined || typeof createdBook.folder !== "string") {
        error.set("没能建起这本书。");
        busy.set(false);
        return;
      }
      const folder = createdBook.folder;
      draft.set("");
      busy.set(false);
      props.onClose();
      if (typeof props.onCreated === "function") props.onCreated({ folder });
      else await openBook(folder);
    } catch (failure) {
      busy.set(false);
      error.set(failure instanceof Error ? failure.message : String(failure ?? ""));
    }
  };

  const openExisting = (): void => {
    if (busy()) return;
    close();
    void (async () => {
      try {
        const path = await pickDirectory();
        if (path === null || path === "") return;
        const opened = await openDirectory(path);
        if (opened.kind !== "book") {
          notify("这个目录不是书，也不是书库，已为你刷新书库。", "info");
        }
      } catch (failure) {
        notify(failure instanceof Error ? failure.message : String(failure ?? ""), "error");
      }
    })();
  };

  return (
    <TitlelessWindow
      id="dialog-new-book"
      testID="newBookDialog"
      open={props.open ?? true}
      title="新建一本书"
      width={380}
      height={188}
      onClose={close}
    >
      <View style={{ width: "100%", flexDirection: "column", gap: SPACE_4, minWidth: 0 }}>
        <AppInput
          testID="newBookTitle"
          value={draft()}
          onChange={({ value }) => draft.set(value)}
          onSubmit={() => { void create(); }}
          placeholder="书名"
          accessibilityLabel="书名"
          autoFocus
          disabled={busy()}
        />
        <If when={error() !== ""}>
          <View testID="newBookError" role="alert" style={{ minHeight: LH_SM }}>
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY }}>{error()}</Text>
          </View>
        </If>
        <View style={{ width: "100%", flexDirection: "row", alignItems: "center", gap: SPACE_3 }}>
          <View style={{ flex: 1 }} />
          <FdButton testID="newBookOpen" accessibilityLabel="打开" variant="text" disabled={busy()} onPress={openExisting}>
            打开
          </FdButton>
          <FdButton testID="newBookCancel" accessibilityLabel="取消" variant="text" disabled={busy()} onPress={close}>
            取消
          </FdButton>
          <View testID="newBookDialogSubmitWrap" style={{ flexShrink: 0 }}>
            <FdButton
              testID="newBookDialogSubmit"
              accessibilityLabel="创建"
              variant="filled"
              disabled={busy() || draft().trim() === ""}
              onPress={() => { void create(); }}
            >
              {busy() ? "…" : "创建"}
            </FdButton>
          </View>
        </View>
      </View>
    </TitlelessWindow>
  );
}
