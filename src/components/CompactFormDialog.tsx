/**
 * 独立表单窗口统一骨架：与「关于」页同一 TitlelessWindow 非紧凑窗口头（80 高头、24/32 标题、左右 24 内边距），
 * 正文与动作栏几何全部来自 dialog-typography.tsx 共享规范；窗口高度随内容实测自适应并居中调整，无底部冗余空白。
 */
import type { JSX } from "nsh";
import { View, signal } from "nsh";
import { TitlelessWindow } from "./TitlelessWindow";
import { ActionButton } from "./ui-buttons";
import {
  DLG_BODY_PAD_BOTTOM,
  DLG_BODY_PAD_TOP,
  DLG_BUTTON_GROUP_STYLE,
  dlgFooterBetweenStyle,
  dlgFooterEndStyle,
  DLG_FORM_STACK_STYLE,
  DLG_LEFT_ACTION_STYLE,
  DLG_WINDOW_HEADER_H,
} from "./dialog-typography";

export interface CompactFormDialogProps {
  id: string;
  testID: string;
  title: string;
  width?: number;
  open?: boolean;
  initialHeight?: number;
  minHeight?: number;
  children?: JSX.Element;
  leftAction?: JSX.Element;
  cancelTestID: string;
  cancelLabel?: string;
  onCancel: () => void;
  confirmTestID: string;
  confirmLabel: string;
  confirmAccessibilityLabel?: string;
  confirmDisabled?: boolean;
  busy?: boolean;
  onConfirm: () => void;
}

export function CompactFormDialog(props: CompactFormDialogProps): JSX.Element {
  const measuredContentH = signal<number | null>(null);
  const dialogWidth = (): number => props.width ?? 400;
  const dialogHeight = (): number => {
    const m = measuredContentH();
    if (m !== null && m > 0) return DLG_WINDOW_HEADER_H + DLG_BODY_PAD_TOP + m + DLG_BODY_PAD_BOTTOM;
    return props.initialHeight ?? 360;
  };
  const rightButtons = (): JSX.Element => (
    <View style={DLG_BUTTON_GROUP_STYLE}>
      <ActionButton
        testID={props.cancelTestID}
        accessibilityLabel={props.cancelLabel ?? "取消"}
        variant="text"
        disabled={props.busy === true}
        onPress={() => props.onCancel()}
      >
        {props.cancelLabel ?? "取消"}
      </ActionButton>
      <ActionButton
        testID={props.confirmTestID}
        accessibilityLabel={props.confirmAccessibilityLabel ?? props.confirmLabel}
        variant="filled"
        disabled={props.busy === true || props.confirmDisabled === true}
        onPress={() => props.onConfirm()}
      >
        {props.busy === true ? "…" : props.confirmLabel}
      </ActionButton>
    </View>
  );

  return (
    <TitlelessWindow
      id={props.id}
      testID={props.testID}
      open={props.open ?? true}
      title={props.title}
      width={dialogWidth()}
      minWidth={dialogWidth()}
      height={dialogHeight()}
      minHeight={props.minHeight ?? 160}
      scroll={false}
      compact={false}
      onClose={props.onCancel}
    >
      <View
        onLayout={(e: { bounds: { size: { width: number; height: number } } }) => {
          const h = Math.ceil(e.bounds.size.height);
          if (h > 0 && measuredContentH() !== h) measuredContentH.set(h);
        }}
        style={{ width: "100%", flexDirection: "column", flexShrink: 0, minWidth: 0 }}
      >
        <View style={DLG_FORM_STACK_STYLE}>{props.children}</View>
        <View style={props.leftAction !== undefined ? dlgFooterBetweenStyle() : dlgFooterEndStyle()}>
          {props.leftAction !== undefined ? <View style={DLG_LEFT_ACTION_STYLE}>{props.leftAction}</View> : null}
          {rightButtons()}
        </View>
      </View>
    </TitlelessWindow>
  );
}
