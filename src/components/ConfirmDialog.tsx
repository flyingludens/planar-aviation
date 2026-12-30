/**
 * 通用确认弹窗：标题 + 说明/正文 + 取消/确认，使用统一无标题窗口 TitlelessWindow 与 FdButton。
 * testID 拼接规则 `${testID}Cancel` / `${testID}Confirm` 保持不变。
 */
import type { JSX } from "nsh";
import { Text, View } from "nsh";
import { FdButton } from "fang-material-style-nsh";
import { TitlelessWindow } from "./TitlelessWindow";
import { FONT_MD, INK_PRIMARY, LH_MD, SPACE_3, UI_FONT } from "./ui-tokens";

export interface ConfirmDialogProps {
  /** 是否打开。 */
  open?: boolean;
  /** 测试定位标识。 */
  testID?: string;
  /** 组件配置字段。 */
  confirmTestID?: string;
  /** 组件配置字段。 */
  cancelTestID?: string;
  /** 标题。 */
  title?: string;
  /** 组件配置字段。 */
  message?: string;
  /** 确认按钮文案。 */
  confirmLabel?: string;
  /** 取消按钮文案。 */
  cancelLabel?: string;
  /** 忙碌状态。 */
  busy?: boolean;
  /** 确认回调。 */
  onConfirm?: () => void;
  /** 取消回调。 */
  onCancel?: () => void;
  /** 内容。 */
  children?: JSX.Element;
  /** 窗口高度；默认按内容类型收紧。 */
  height?: number;
}

export function ConfirmDialog(props: ConfirmDialogProps): JSX.Element {
  const compactHeight = props.height
    ?? (props.children !== undefined && props.children !== null
      ? 232
      : (props.message !== undefined && props.message !== "" ? 184 : 152));
  return (
    <TitlelessWindow
      id={`confirm-${props.testID ?? "dialog"}`}
      testID={props.testID}
      open={props.open ?? true}
      title={props.title ?? "确认"}
      width={440}
      height={compactHeight}
      onClose={() => props.onCancel?.()}
    >
      <View style={{ width: "100%", flexDirection: "column", gap: SPACE_3, minWidth: 0 }}>
        <If when={props.message !== undefined && props.message !== ""}>
          <Text testID={props.testID === undefined ? undefined : props.testID + "Message"} style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>{props.message ?? ""}</Text>
        </If>
        {props.children}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: SPACE_3 }}>
        <FdButton
          testID={props.cancelTestID ?? (props.testID === undefined ? undefined : `${props.testID}Cancel`)}
          accessibilityLabel={props.cancelLabel ?? "取消"}
          variant="text"
          disabled={props.busy ?? false}
          onPress={() => props.onCancel?.()}
        >
          {props.cancelLabel ?? "取消"}
        </FdButton>
        <FdButton
          testID={props.confirmTestID ?? (props.testID === undefined ? undefined : `${props.testID}Confirm`)}
          accessibilityLabel={props.confirmLabel ?? "确定"}
          variant="filled"
          disabled={props.busy ?? false}
          onPress={() => props.onConfirm?.()}
        >
          {props.confirmLabel ?? "确定"}
        </FdButton>
      </View>
    </TitlelessWindow>
  );
}
