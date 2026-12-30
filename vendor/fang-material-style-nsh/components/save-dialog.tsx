/**
 * FdSaveDialog — 保存对话框（web 的 <fd-save-dialog> 的 NSH 版）：
 * 标题 + 文件名 + 位置（FdSelect）+ 浏览 + 取消/保存。
 *
 * 它不碰文件系统：只报 onNameChange / onPlaceChange / onBrowse / onSave / onCancel；
 * 每句文案由调用方给，不内嵌语言。文件名去掉首尾空白后非空且不含路径分隔符时「保存」才可点，
 * 单行回车按同一条件提交。忙碌时整个对话框的控件禁用。
 */
import type { JSX } from "nsh";
import { Text, View, token } from "nsh";
import { FdDialog } from "./dialog";
import { FdTextField } from "./text-field";
import { FdButton } from "./button";
import { FdSelect } from "./select";
import type { FdSelectOption } from "./select";
export interface FdSaveDialogProps {
  /** 是否打开弹层。 */
  open?: boolean;
  /** 标题与各句文案均由调用方传入（对齐 web 版，元素没有默认语言）。 */
  heading?: string;
  /** 当前文件名。 */
  filename: string;
  /** 当前选中的保存位置。 */
  place: string;
  /** 可选位置列表。 */
  places?: FdSelectOption[];
  /** 忙碌状态；为 true 时禁用重复提交。 */
  busy?: boolean;
  /** 名称列或名称字段文案。 */
  labelName?: string;
  /** 位置字段文案。 */
  labelPlace?: string;
  /** 浏览按钮文案。 */
  labelBrowse?: string;
  /** 确认动作的按钮文案。 */
  confirmLabel?: string;
  /** 取消动作的按钮文案。 */
  cancelLabel?: string;
  /** 文件名变化回调，载荷为单个对象。 */
  onNameChange?: (event: { value: string }) => void;
  /** 位置变化回调，载荷为单个对象。 */
  onPlaceChange?: (event: { value: string }) => void;
  /** 请求浏览位置时的回调。 */
  onBrowse?: () => void;
  /** 保存动作回调。 */
  onSave?: () => void;
  /** 取消动作回调。 */
  onCancel?: () => void;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdSaveDialog(props: FdSaveDialogProps): JSX.Element {
  const canSave = (): boolean => {
    const name = String(props.filename ?? "").trim()
    return name !== "" && !/[/\\]/.test(name)
  }
  const submit = (): void => {
    if (props.busy === true || !canSave()) return
    props.onSave?.()
  }

  return (
    <FdDialog
      open={props.open}
      size="medium"
      title={props.heading}
      onClose={props.onCancel}
      class={props.class}
      testID={props.testID}
    >
      <View class="grid grid-cols-[var(--fd-field-label-width)_minmax(0,1fr)_max-content] items-center gap-x-(--fd-space-12) gap-y-(--fd-space-12) min-w-0">
        <Text style={{ gridColumn: 1, gridRow: 1, fontWeight: token("fd-type-body-weight") }} class="truncate text-(length:--fd-type-body) leading-(--fd-type-body-line-height) tracking-(--fd-type-body-tracking) text-fd-color-on-surface-variant">
          {props.labelName ?? ""}
        </Text>
        <View testID={props.testID !== undefined ? `${props.testID}NameCell` : undefined} style={{ gridColumn: 2, gridRow: 1 }} class="min-w-0">
          <FdTextField
            value={props.filename}
            onChange={({ value }) => props.onNameChange?.({ value })}
            onSubmit={() => submit()}
            accessibilityLabel={props.labelName}
            disabled={props.busy}
            variant="outlined"
            compact
            class="w-full min-w-0"
          />
        </View>
        <Text style={{ gridColumn: 1, gridRow: 2, fontWeight: token("fd-type-body-weight") }} class="truncate text-(length:--fd-type-body) leading-(--fd-type-body-line-height) tracking-(--fd-type-body-tracking) text-fd-color-on-surface-variant">
          {props.labelPlace ?? ""}
        </Text>
        <View testID={props.testID !== undefined ? `${props.testID}PlaceCell` : undefined} style={{ gridColumn: 2, gridRow: 2 }} class="min-w-0">
          <FdSelect
            options={props.places ?? []}
            value={props.place}
            onChange={({ value }) => { if (value !== null) props.onPlaceChange?.({ value }) }}
            disabled={props.busy}
            label={props.labelPlace}
            class="w-full min-w-0"
          />
        </View>
        <View style={{ gridColumn: 3, gridRow: 2 }} class="flex-none">
          <FdButton
            variant="text"
            compact
            disabled={props.busy}
            onPress={props.onBrowse}
          >
            {props.labelBrowse ?? ""}
          </FdButton>
        </View>
      </View>
      <View class="flex-row items-center justify-end gap-(--fd-space-8) mt-(--fd-space-24)">
        <FdButton variant="text" compact disabled={props.busy} onPress={props.onCancel}>
          {props.cancelLabel ?? ""}
        </FdButton>
        <FdButton variant="filled" compact disabled={props.busy === true || !canSave()} onPress={submit}>
          {props.confirmLabel ?? ""}
        </FdButton>
      </View>
    </FdDialog>
  )
}
