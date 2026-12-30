/**
 * 新建卡牌按钮与无标题弹窗：按钮提交新建请求，调查板根部常驻宿主承载弹窗。
 */
import type { JSX } from "nsh";
import { Text, View, effect, signal, untracked } from "nsh";
import { FdButton, FdFormField, FdSelect } from "fang-material-style-nsh";
import { AppInput } from "../app-input";
import { TitlelessWindow } from "../TitlelessWindow";
import { FONT_SM, INK_PRIMARY, LH_SM, UI_FONT } from "../ui-tokens";
import { ENTITY_KINDS } from "../../../domain/schema.js";
import { KIND_LABELS } from "./board-shared";
import { createBoardEntity } from "../../store";

interface NewCardRequest {
  defaultKind?: string;
  onCreated?: (entity: any) => void;
}

// 新建卡牌请求交给调查板根部的常驻宿主：弹窗窗口不随按钮或书签页的局部重算而卸载。
const newCardRequest = signal<NewCardRequest | null>(null);

export function NewCardButton(props: { defaultKind?: string; onCreated?: (entity: any) => void }): JSX.Element {
  return (
    <FdButton
      testID="mosaic-new"
      accessibilityLabel="新建"
      variant="filled"
      onPress={() => newCardRequest.set({ defaultKind: props.defaultKind, onCreated: props.onCreated })}
    >
      新建
    </FdButton>
  );
}

export function NewCardHost(): JSX.Element {
  const request = (): NewCardRequest | null => newCardRequest();
  return (
    <NewCardDialog
      open={request() !== null}
      defaultKind={request()?.defaultKind}
      onClose={() => newCardRequest.set(null)}
      onCreated={(entity: any) => {
        const created = request();
        newCardRequest.set(null);
        created?.onCreated?.(entity);
      }}
    />
  );
}

export function NewCardDialog(props: { defaultKind?: string; open?: boolean; onClose: () => void; onCreated: (entity: any) => void }): JSX.Element {
  const kind = signal(props.defaultKind ?? "character");
  const name = signal("");
  const role = signal("");
  const summary = signal("");
  const description = signal("");
  const error = signal("");

  effect(() => {
    const open = props.open ?? true;
    if (!open) return;
    untracked(() => {
      kind.set(props.defaultKind ?? "character");
      name.set("");
      role.set("");
      summary.set("");
      description.set("");
      error.set("");
    });
  });
  const kindOptions = ENTITY_KINDS.map((value) => ({ value, label: KIND_LABELS[value] ?? value }));

  const submit = () => {
    const trimmed = name().trim();
    if (trimmed === "") {
      error.set("先给它起个名字。");
      return;
    }
    const entity = createBoardEntity(kind(), {
      name: trimmed,
      role: kind() === "character" ? role().trim() : "",
      summary: summary().trim(),
      description: description().trim(),
    });
    if (entity !== null) props.onCreated(entity);
    else error.set("没能创建这张卡牌。");
  };

  return (
    <TitlelessWindow
      id="dialog-new-card"
      open={props.open ?? true}
      testID="mosaicNewDialog"
      title="新建卡牌"
      width={480}
      height={480}
      onClose={props.onClose}
    >
      <View style={{ flexDirection: "column", gap: 12, minWidth: 0 }}>
        <FdSelect
          testID="mosaic-new-kind"
          label="类型"
          variant="filled"
          value={kind()}
          onChange={({ value }) => {
            if (value !== null && value !== "") kind.set(value);
          }}
          options={kindOptions}
        />
        <FdFormField label="名称">
          <AppInput
            testID="mosaicNewName"
            value={name()}
            onChange={({ value }) => name.set(value)}
            accessibilityLabel="名称"
          />
        </FdFormField>
        <If when={kind() === "character"}>
          <FdFormField label="身份">
            <AppInput
              testID="mosaicNewRole"
              placeholder="例如：主角 · 修表匠"
              value={role()}
              onChange={({ value }) => role.set(value)}
              accessibilityLabel="身份"
            />
          </FdFormField>
        </If>
        <FdFormField label="简介">
          <AppInput
            testID="mosaicNewSummary"
            value={summary()}
            onChange={({ value }) => summary.set(value)}
            accessibilityLabel="简介"
          />
        </FdFormField>
        <FdFormField label="描述">
          <AppInput
            testID="mosaicNewDescription"
            multiline
            value={description()}
            onChange={({ value }) => description.set(value)}
            accessibilityLabel="描述"
          />
        </FdFormField>
        <If when={error() !== ""}>
          <View testID="mosaicNewError">
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY }}>{error()}</Text>
          </View>
        </If>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 8 }}>
          <FdButton testID="mosaicNewCancel" variant="text" onPress={props.onClose}>取消</FdButton>
          <FdButton testID="mosaic-new-submit" variant="filled" onPress={submit}>创建</FdButton>
        </View>
      </View>
    </TitlelessWindow>
  );
}
