/** 流光圆环文字钮：外层流光环 + 内层语义 Button 承载按压、焦点环和 48dp 触控热区。 */
import type { JSX } from "nsh";
import { Text, View } from "nsh";
import { Button } from "nsh/base";
import {
  ACCENT,
  BG_PAGE,
  FILL_ACTIVE,
  FILL_HOVER,
  FOCUS_INK,
  FOCUS_RING_W,
  FLOW_RING_BORDER_W,
  FLOW_RING_BUTTON_HEIGHT,
  FLOW_RING_DURATION,
  FLOW_RING_MID,
  FLOW_RING_ROTATOR_SIZE,
  FONT_MD,
  INK_PRIMARY,
  LH_MD,
  RADIUS_PILL,
  SPACE_4,
  WELCOME_MAIN_Z,
} from "./ui-tokens";

export interface FlowRingButtonProps {
  /** 测试定位标识。 */
  testID?: string;
  /** 无障碍名称。 */
  accessibilityLabel?: string;
  /** 点按回调。 */
  onPress?: () => void;
  /** 内容。 */
  children: string;
}

export function FlowRingButton(props: FlowRingButtonProps): JSX.Element {
  return (
    <View
      style={{
        position: "relative",
        height: FLOW_RING_BUTTON_HEIGHT,
        padding: FLOW_RING_BORDER_W,
        borderRadius: RADIUS_PILL,
        overflow: "hidden",
        flexShrink: 0,
        zIndex: WELCOME_MAIN_Z,
      }}
    >
      <View
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          right: 0,
          bottom: 0,
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "none",
        }}
      >
        <View
          style={{
            width: FLOW_RING_ROTATOR_SIZE,
            height: FLOW_RING_ROTATOR_SIZE,
            backgroundImage: `conic-gradient(from 0deg, ${ACCENT}, ${FLOW_RING_MID}, ${ACCENT})`,
            animationName: "spin",
            animationDuration: FLOW_RING_DURATION,
            animationTimingFunction: "linear",
            animationIterationCount: "infinite",
          }}
        />
      </View>
      <Button
        testID={props.testID}
        accessibilityLabel={props.accessibilityLabel}
        class="focus-visible:outline-2 focus-visible:outline-ring"
        onPress={props.onPress}
        hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
        style={{
          height: FLOW_RING_BUTTON_HEIGHT - FLOW_RING_BORDER_W * 2,
          paddingHorizontal: SPACE_4 - FLOW_RING_BORDER_W,
          borderRadius: RADIUS_PILL,
          backgroundColor: BG_PAGE,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
        hoverStyle={{ backgroundColor: FILL_HOVER }}
        activeStyle={{ backgroundColor: FILL_ACTIVE }}
        focusVisibleStyle={{ boxShadow: [{ x: 0, y: 0, blur: 0, spread: FOCUS_RING_W, color: FOCUS_INK }] }}
      >
        <Text
          style={{
            fontSize: FONT_MD,
            lineHeight: LH_MD,
            fontWeight: 400,
            color: INK_PRIMARY,
            numberOfLines: 1,
            flexShrink: 0,
          }}
        >
          {props.children}
        </Text>
      </Button>
    </View>
  );
}
