/**
 * 新建卡牌按钮与无标题弹窗：按钮提交新建请求，调查板根部常驻宿主承载弹窗。
 */
import type { JSX } from "nsh";
import { View, effect, signal, untracked } from "nsh";
import { FdButton, FdSelect } from "fang-material-style-nsh";
import { AppInput } from "../app-input";
import { CompactFormDialog } from "../CompactFormDialog";
import { DialogBodyText, DialogField } from "../dialog-typography";
import { ENTITY_KINDS } from "../../../domain/schema.js";
import { KIND_LABELS } from "./board-shared";
import { createBoardEntity } from "../../store/book";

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
      compact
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
    <CompactFormDialog
      id="dialog-new-card"
      open={props.open ?? true}
      testID="mosaicNewDialog"
      title="新建卡牌"
      width={480}
      initialHeight={540}
      cancelTestID="mosaicNewCancel"
      confirmTestID="mosaic-new-submit"
      confirmLabel="创建"
      confirmAccessibilityLabel="创建"
      onCancel={props.onClose}
      onConfirm={submit}
    >
      <>
        <DialogField label="类型">
          <FdSelect
            testID="mosaic-new-kind"
            variant="filled"
            value={kind()}
            onChange={({ value }) => {
              if (value !== null && value !== "") kind.set(value);
            }}
            options={kindOptions}
          />
        </DialogField>
        <DialogField label="名称">
          <AppInput
            testID="mosaicNewName"
            value={name()}
            onChange={({ value }) => name.set(value)}
            accessibilityLabel="名称"
          />
        </DialogField>
        <If when={kind() === "character"}>
          <DialogField label="身份">
            <AppInput
              testID="mosaicNewRole"
              placeholder="例如：主角 · 修表匠"
              value={role()}
              onChange={({ value }) => role.set(value)}
              accessibilityLabel="身份"
            />
          </DialogField>
        </If>
        <DialogField label="简介">
          <AppInput
            testID="mosaicNewSummary"
            value={summary()}
            onChange={({ value }) => summary.set(value)}
            accessibilityLabel="简介"
          />
        </DialogField>
        <DialogField label="描述">
          <AppInput
            testID="mosaicNewDescription"
            multiline
            value={description()}
            onChange={({ value }) => description.set(value)}
            accessibilityLabel="描述"
          />
        </DialogField>
        {error() !== "" ? (
          <View testID="mosaicNewError">
            <DialogBodyText>{error()}</DialogBodyText>
          </View>
        ) : null}
      </>
    </CompactFormDialog>
  );
}
