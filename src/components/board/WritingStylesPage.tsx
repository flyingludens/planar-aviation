/**
 * 流派书签页：列表、新建与「设为当前」，全部复用组件库。
 */
import type { JSX } from "nsh";
import { View, Text, Scroll, signal, untracked } from "nsh";
import { FdButton, FdCard, FdFormField, FdListRow } from "fang-material-style-nsh";
import { AppInput } from "../app-input";
import { TitlelessWindow } from "../TitlelessWindow";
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
    <TitlelessWindow id="dialog-writing-style" open={true} testID="writingStyleDialog" title="新建流派" width={520} height={480} onClose={props.onClose}>
      <View style={{ flexDirection: "column", gap: 12, minWidth: 0 }}>
        <FdFormField label="风格名称">
          <AppInput
            testID="writing-style-name"
            value={name()}
            onChange={({ value }) => name.set(value)}
            accessibilityLabel="风格名称"
          />
        </FdFormField>
        <FdFormField label="风格描述">
          <AppInput
            testID="writing-style-prompt"
            multiline
            value={prompt()}
            onChange={({ value }) => prompt.set(value)}
            accessibilityLabel="风格描述"
          />
        </FdFormField>
        <FdFormField label="风格来源">
          <AppInput
            testID="writing-style-source"
            multiline
            value={source()}
            onChange={({ value }) => source.set(value)}
            accessibilityLabel="风格来源"
          />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 }}>
            <FdButton testID="writing-style-source-file" variant="text" onPress={readFile}>从文件读取</FdButton>
            <FdButton testID="writing-style-generate" variant="text" disabled={busy()} onPress={generate}>生成</FdButton>
          </View>
        </FdFormField>
        <If when={error() !== ""}>
          <View testID="styleError">
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY }}>{error()}</Text>
          </View>
        </If>
        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
          <FdButton testID="styleNewCancel" variant="text" onPress={props.onClose}>取消</FdButton>
          <FdButton testID="writing-style-save" variant="filled" disabled={busy()} onPress={submit}>保存</FdButton>
        </View>
      </View>
    </TitlelessWindow>
  );
}

function StyleDetailBody(props: { id: string; name: string; prompt: string; isActive: boolean; onUse: () => void }): JSX.Element {
  return (
    <View style={{ flexDirection: "column", gap: 12, minWidth: 0 }}>
      <Text style={{ fontFamily: UI_FONT, fontSize: 16, lineHeight: 24, fontWeight: 400, color: INK_PRIMARY }}>{props.name}</Text>
      <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>{props.prompt}</Text>
      <If when={!props.isActive}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end" }}>
          <FdButton testID="writing-style-use" variant="filled" onPress={props.onUse}>设为当前</FdButton>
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
        title="流派"
        actions={
          <FdButton testID="writing-style-new" variant="filled" onPress={() => newOpen.set(true)}>新建</FdButton>
        }
      />

      <If when={styles().length === 0}>
        <View style={{ paddingVertical: 2, flexShrink: 0 }}>
          <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY }}>还没有流派。</Text>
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
                      <Text style={{ fontFamily: UI_FONT, numberOfLines: 1, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>{style().name}</Text>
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
