/**
 * 通用确认弹窗：标题 + 说明/正文 + 底部独立动作栏（取消/确认）。
 * 沿用 TitlelessWindow 与 FdButton 组件，compact 排布与实测高度消除多余留白并统一字阶。
 * testID 沿用 testID + Cancel / Confirm 后缀规则保持不变。
 */
import type { JSX } from "nsh";
import { Text, View, signal } from "nsh";
import { ActionButton } from "./ui-buttons";
import { TitlelessWindow } from "./TitlelessWindow";
import { BORDER_DIVIDER, FONT_MD, INK_PRIMARY, LH_MD, SPACE_3, UI_FONT } from "./ui-tokens";

export interface ConfirmDialogProps {
  open?: boolean;
  testID?: string;
  confirmTestID?: string;
  cancelTestID?: string;
  title?: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
  children?: JSX.Element;
  height?: number;
}

function estimateTextLines(message: string, maxUnitsPerLine: number): number {
  let units = 0;
  for (const ch of message) units += ch.charCodeAt(0) > 255 ? 1 : 0.55;
  return Math.max(1, Math.ceil(units / maxUnitsPerLine));
}

export function ConfirmDialog(props: ConfirmDialogProps): JSX.Element {
  // 组件函数只跑一次：派生值用函数在 JSX/effect 中读取以追踪 props getter。
  const measuredContentH = signal<number | null>(null);
  const currentMsg = (): string => String(props.message ?? "");
  const dialogHeight = (): number => {
    if (props.height !== undefined) return props.height;
    const measured = measuredContentH();
    // 52 头 + 8 上内边距 + 实测内容高 + 18 下内边距
    if (measured !== null && measured > 0) return 52 + 8 + measured + 18;
    const lines = currentMsg() !== "" ? estimateTextLines(currentMsg(), 24) : 0;
    return Math.max(136, 52 + 8 + lines * LH_MD + 66 + 18);
  };

  return (
    <TitlelessWindow
      id={"confirm-" + (props.testID ?? "dialog")}
      testID={props.testID}
      open={props.open ?? true}
      title={props.title ?? "确认"}
      width={400}
      minWidth={400}
      height={dialogHeight()}
      minHeight={136}
      scroll={false}
      compact={true}
      onClose={() => props.onCancel?.()}
    >
      <View
        testID={props.testID === undefined ? undefined : props.testID + "ContentMeasure"}
        onLayout={(e: { bounds: { size: { width: number; height: number } } }) => {
          const h = Math.ceil(e.bounds.size.height);
          if (h > 0 && measuredContentH() !== h) measuredContentH.set(h);
        }}
        style={{ width: "100%", flexDirection: "column", flexShrink: 0, minWidth: 0 }}
      >
        <View style={{ width: "100%", flexDirection: "column", gap: SPACE_3, minWidth: 0 }}>
          <If when={currentMsg() !== ""}>
            <Text
              testID={props.testID === undefined ? undefined : props.testID + "Message"}
              style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, fontWeight: 400, color: INK_PRIMARY }}
            >
              {currentMsg()}
            </Text>
          </If>
          {props.children}
        </View>

        <View
          style={{
            width: "100%",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: SPACE_3,
            marginTop: 12,
            paddingTop: 12,
            borderTopWidth: 0.5,
            borderTopColor: BORDER_DIVIDER,
          }}
        >
          <ActionButton
            testID={props.cancelTestID ?? (props.testID === undefined ? undefined : props.testID + "Cancel")}
            accessibilityLabel={props.cancelLabel ?? "取消"}
            variant="text"
            disabled={props.busy ?? false}
            onPress={() => props.onCancel?.()}
          >
            {props.cancelLabel ?? "取消"}
          </ActionButton>
          <ActionButton
            testID={props.confirmTestID ?? (props.testID === undefined ? undefined : props.testID + "Confirm")}
            accessibilityLabel={props.confirmLabel ?? "确定"}
            variant="filled"
            disabled={props.busy ?? false}
            onPress={() => props.onConfirm?.()}
          >
            {props.confirmLabel ?? "确定"}
          </ActionButton>
        </View>
      </View>
    </TitlelessWindow>
  );
}