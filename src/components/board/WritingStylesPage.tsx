/**
 * 流派书签页：列表、新建与「设为当前」，全部复用组件库。
 */
import type { JSX } from "nsh";
import { View, Text, Scroll, signal, untracked } from "nsh";
import { FdButton, FdCard, FdFormField, FdListRow } from "fang-material-style-nsh";
import { AppInput } from "../app-input";
import { CompactFormDialog } from "../CompactFormDialog";
import { ActionButton } from "../ui-buttons";
import { DLG_HINT_WRAP_STYLE, DLG_INLINE_ROW_STYLE, DLG_STACK_COMPACT_STYLE, DialogBodyText, DialogCaptionText, DialogField, DialogSectionText } from "../dialog-typography";
import { FONT_MD, FONT_SM, INK_PRIMARY, INK_TERTIARY, LH_MD, LH_SM, UI_FONT } from "../ui-tokens";
import { BoardPageHeader } from "./BoardPageHeader";
import { DETAIL_PANEL_BG, DETAIL_PANEL_RADIUS } from "./board-layout";
import {
  writingStyles,
  loadWritingStyles,
  saveWritingStyle,
  setActiveWritingStyle,
  generateWritingStyle,
  pickFile,
  readTextFileContent,
} from "../../store";

function WritingStyleNewDialog(props: { onClose: () => void }): JSX.Element {
  const name = signal("");
  const prompt = signal("");
  const source = signal("");
  const busy = signal(false);
  const error = signal("");

  const generate = () => {
    void (async () => {
      if (busy()) return;
      error.set("");
      if (source().trim() === "") {
        error.set("先给一段用来提取风格的文本。");
        return;
      }
      busy.set(true);
      try {
        const result = await generateWritingStyle(source());
        if (result.ok) prompt.set(result.prompt ?? "");
      } catch {
        // generateWritingStyle 已通知失败
      } finally {
        busy.set(false);
      }
    })();
  };

  const readFile = () => {
    void (async () => {
      const picked = await pickFile();
      if (picked === null) return;
      try {
        const result = await readTextFileContent(picked);
        if (result.ok) source.set(result.text ?? "");
        else error.set(result.error ?? "读取文件失败。");
      } catch (failure) {
        error.set(failure instanceof Error ? failure.message : String(failure ?? "读取文件失败。"));
      }
    })();
  };

  const submit = () => {
    void (async () => {
      if (busy()) return;
      error.set("");
      if (name().trim() === "") {
        error.set("先写风格名称。");
        return;
      }
      if (name().trim().length > 200) {
        error.set("风格名称不能超过 200 字。");
        return;
      }
      if (prompt().trim() === "") {
        error.set("先写风格描述。");
        return;
      }
      busy.set(true);
      try {
        const result = await saveWritingStyle({
          name: name().trim(),
          prompt: prompt().trim(),
          source: source().trim(),
        });
        if (result.ok === true) {
          void loadWritingStyles().catch(() => {});
          props.onClose();
        }
      } catch {
        // saveWritingStyle 已通知失败
      } finally {
        busy.set(false);
      }
    })();
  };

  return (
    <CompactFormDialog
      id="dialog-writing-style"
      open={true}
      testID="writingStyleDialog"
      title="新建风格"
      width={520}
      initialHeight={520}
      cancelTestID="styleNewCancel"
      confirmTestID="writing-style-save"
      confirmLabel="保存"
      confirmAccessibilityLabel="保存"
      busy={busy()}
      onCancel={props.onClose}
      onConfirm={submit}
    >
      <>
        <DialogField label="风格名称">
          <AppInput
            testID="writing-style-name"
            value={name()}
            onChange={({ value }) => name.set(value)}
            accessibilityLabel="风格名称"
          />
        </DialogField>
        <DialogField label="风格描述">
          <AppInput
            testID="writing-style-prompt"
            multiline
            value={prompt()}
            onChange={({ value }) => prompt.set(value)}
            accessibilityLabel="风格描述"
          />
        </DialogField>
        <DialogField label="风格来源">
          <View style={DLG_STACK_COMPACT_STYLE}>
            <AppInput
              testID="writing-style-source"
              multiline
              value={source()}
              onChange={({ value }) => source.set(value)}
              accessibilityLabel="风格来源"
            />
            <View style={DLG_INLINE_ROW_STYLE}>
              <ActionButton testID="writing-style-source-file" variant="text" onPress={readFile}>从文件读取</ActionButton>
              <ActionButton testID="writing-style-generate" variant="text" disabled={busy()} onPress={generate}>生成</ActionButton>
            </View>
          </View>
        </DialogField>
        {error() !== "" ? (
          <View testID="styleError">
            <DialogBodyText>{error()}</DialogBodyText>
          </View>
        ) : null}
      </>
    </CompactFormDialog>
  );
}

function StyleDetailBody(props: { id: string; name: string; prompt: string; isActive: boolean; onUse: () => void }): JSX.Element {
  return (
    <View style={{ flexDirection: "column", gap: 12, minWidth: 0 }}>
      <DialogSectionText>{props.name}</DialogSectionText>
      <DialogBodyText>{props.prompt}</DialogBodyText>
      <If when={!props.isActive}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end" }}>
          <FdButton testID="writing-style-use" variant="filled" compact onPress={props.onUse}>设为当前</FdButton>
        </View>
      </If>
    </View>
  );
}

export function WritingStylesPage(): JSX.Element {
  const newOpen = signal(false);
  const pickedId = signal<string>("");

  untracked(() => {
    void loadWritingStyles().catch(() => {});
  });

  const styles = () => writingStyles().writingStyles ?? [];
  const activeId = () => writingStyles().activeId;
  const picked = () => styles().find((row: any) => row?.id === pickedId()) ?? styles()[0];

  const activate = (id: string) => {
    void setActiveWritingStyle(id).catch(() => {});
  };

  return (
    <View style={{ flex: 1, minHeight: 0, flexDirection: "column", minWidth: 0 }}>
      <BoardPageHeader
        title="风格"
        actions={
          <FdButton testID="writing-style-new" variant="filled" compact onPress={() => newOpen.set(true)}>新建</FdButton>
        }
      />
      <View style={DLG_HINT_WRAP_STYLE}><DialogCaptionText>用来保存和设置写作风格；「设为当前」后，AI 生成与润色会遵循当前选中的风格。</DialogCaptionText></View>

      <If when={styles().length === 0}>
        <View style={{ paddingVertical: 2, flexShrink: 0 }}>
          <DialogCaptionText>还没有保存的写作风格。</DialogCaptionText>
        </View>
      </If>

      <If when={styles().length > 0}>
        <View style={{ flexDirection: "row", flex: 1, minHeight: 0, minWidth: 0, gap: 16 }}>
          <View style={{ width: 220, flexShrink: 0, minWidth: 0, flexDirection: "column" }}>
            <Scroll style={{ flex: 1, minHeight: 0 }}>
              <View style={{ flexDirection: "column", minWidth: 0 }}>
                <Each of={styles()} key={(style: any) => style.id}>
                  {(style: any) => (
                    <FdListRow
                      testID={`styleRow-${style().id}`}
                      active={picked()?.id === style().id}
                      divided={false}
                      onActivate={() => pickedId.set(String(style().id))}
                    >
                      <DialogBodyText numberOfLines={1}>{style().name}</DialogBodyText>
                      <If when={activeId() === style().id}>
                        <View testID={`styleActiveBadge-${style().id}`}>
                          <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY }}>使用中</Text>
                        </View>
                      </If>
                    </FdListRow>
                  )}
                </Each>
              </View>
            </Scroll>
          </View>

          <View style={{ flex: 1, minWidth: 0, flexDirection: "column" }}>
            <Scroll style={{ flex: 1, minHeight: 0 }}>
              <View style={{ backgroundColor: DETAIL_PANEL_BG, borderRadius: DETAIL_PANEL_RADIUS, paddingVertical: 16, paddingHorizontal: 24, minHeight: "100%" }}>
                <Each of={picked() === undefined ? [] : [picked()]} key={(s: any) => s.id}>
                  {(s: any) => (
                    <StyleDetailBody
                      id={String(s().id)}
                      name={String(s().name ?? "")}
                      prompt={String(s().prompt ?? "")}
                      isActive={activeId() === s().id}
                      onUse={() => activate(String(s().id))}
                    />
                  )}
                </Each>
              </View>
            </Scroll>
          </View>
        </View>
      </If>

      <If when={newOpen()}>
        <WritingStyleNewDialog onClose={() => { newOpen.set(false); }} />
      </If>
    </View>
  );
}
