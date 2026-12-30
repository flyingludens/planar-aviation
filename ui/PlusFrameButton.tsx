/**
 * 四角十字虚线框按钮：主题色虚线描边 + 四角定位十字标记 + 浅主题色底（截图里的 Plus 按钮样式）。
 * 视觉量全部读 ui-tokens 的 PLUS_FRAME_* 与主题 ACCENT 色阶，用于顶栏「调查板」入口。
 */
import type { JSX } from "nsh";
import { Text, View } from "nsh";
import { Button } from "nsh/base";
import { tipNode } from "../src/components/ui-buttons";
import {
  ACCENT,
  ACCENT_HOVER,
  ACCENT_TINT,
  ACCENT_TINT_STRONG,
  FOCUS_INK,
  FOCUS_RING_W,
  FONT_SM,
  LH_SM,
  PLUS_FRAME_BORDER_W,
  PLUS_FRAME_HEIGHT,
  PLUS_FRAME_MARK_SIZE,
  PLUS_FRAME_MARK_STROKE,
  PLUS_FRAME_PAD_X,
  PLUS_FRAME_RADIUS,
  STATE_TRANSITION,
} from "../src/components/ui-tokens";

export interface PlusFrameButtonProps {
  testID?: string;
  /** 可见文字与默认无障碍名称。 */
  label: string;
  /** 无障碍名称覆盖。 */
  accessibilityLabel?: string;
  /** 是否处于展开/选中态。 */
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}

function CornerMark(props: { left?: number; right?: number; top?: number; bottom?: number }): JSX.Element {
  const size = PLUS_FRAME_MARK_SIZE;
  const stroke = PLUS_FRAME_MARK_STROKE;
  const half = (size - stroke) / 2;
  return (
    <View
      accessibilityElementsHidden
      style={{
        position: "absolute",
        width: size,
        height: size,
        left: props.left,
        right: props.right,
        top: props.top,
        bottom: props.bottom,
        pointerEvents: "none",
      }}
    >
      <View style={{ position: "absolute", left: 0, top: half, width: size, height: stroke, backgroundColor: ACCENT }} />
      <View style={{ position: "absolute", left: half, top: 0, width: stroke, height: size, backgroundColor: ACCENT }} />
    </View>
  );
}

export function PlusFrameButton(props: PlusFrameButtonProps): JSX.Element {
  const half = PLUS_FRAME_MARK_SIZE / 2;
  return (
    <Button
      testID={props.testID}
      accessibilityLabel={props.accessibilityLabel ?? props.label}
      tooltip={tipNode(props.accessibilityLabel ?? props.label, "bottom")}
      selected={props.selected}
      disabled={props.disabled}
      onPress={props.onPress}
      hitSlop={{ top: 10, bottom: 10, left: 3, right: 3 }}
      class="focus-visible:outline-2 focus-visible:outline-ring"
      style={{
        height: PLUS_FRAME_HEIGHT,
        minHeight: PLUS_FRAME_HEIGHT,
        paddingHorizontal: PLUS_FRAME_PAD_X,
        paddingVertical: 0,
        borderRadius: PLUS_FRAME_RADIUS,
        borderWidth: PLUS_FRAME_BORDER_W,
        borderStyle: "dashed",
        borderColor: ACCENT,
        backgroundColor: props.selected === true ? ACCENT_TINT_STRONG : ACCENT_TINT,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        position: "relative",
        cursor: props.disabled === true ? "default" : "pointer",
        opacity: props.disabled === true ? 0.38 : 1,
        ...STATE_TRANSITION,
      }}
      hoverStyle={{ backgroundColor: ACCENT_TINT_STRONG }}
      activeStyle={{ backgroundColor: ACCENT_TINT_STRONG, borderColor: ACCENT_HOVER }}
      focusVisibleStyle={{ boxShadow: [{ x: 0, y: 0, blur: 0, spread: FOCUS_RING_W, color: FOCUS_INK }] }}
    >
      <CornerMark left={-half} top={-half} />
      <CornerMark right={-half} top={-half} />
      <CornerMark left={-half} bottom={-half} />
      <CornerMark right={-half} bottom={-half} />
      <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, fontWeight: 400, color: ACCENT, numberOfLines: 1, flexShrink: 0 }}>
        {props.label}
      </Text>
    </Button>
  );
}
