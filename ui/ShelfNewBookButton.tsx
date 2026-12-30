/** 书架末尾的「新建一本书」卡片按钮；页面只传状态与回调，外观和交互态收在 ui 层。 */
import type { JSX } from "nsh";
import { Text } from "nsh";
import { Button } from "nsh/base";
import {
  ACCENT,
  CARD_TRANSITION,
  FILL_HOVER,
  FOCUS_INK,
  FOCUS_RING_W,
  FONT_MD,
  LH_MD,
  SHELF_CARD_SHADOW_LIFT,
  SHELF_HOVER_TRANSLATE,
  SHELF_NEW_GAP,
  SHELF_NEW_PAD,
  SHELF_PLUS_FONT,
  SHELF_PLUS_LH,
  SHELF_REST_TRANSLATE,
} from "../src/components/ui-tokens";
import {
  SHELF_CARD_H,
  SHELF_CARD_W,
  SHELF_EDGE,
  SHELF_INK_SUB,
  SHELF_RADIUS,
} from "../src/components/shelf-layout";

export interface ShelfNewBookButtonProps {
  /** 新建书弹窗是否处于打开态。 */
  open: boolean;
  /** 点击新建书入口。 */
  onPress: () => void;
}

export function ShelfNewBookButton(props: ShelfNewBookButtonProps): JSX.Element {
  return (
    <Button
      testID="shelfNewBook"
      accessibilityLabel="新建一本书"
      class="focus-visible:outline-2 focus-visible:outline-ring"
      onPress={props.onPress}
      style={{
        width: SHELF_CARD_W,
        height: SHELF_CARD_H,
        flexShrink: 0,
        borderRadius: SHELF_RADIUS,
        borderStyle: props.open ? "solid" : "dashed",
        borderWidth: 0.5,
        borderColor: props.open ? ACCENT : SHELF_EDGE,
        backgroundColor: "transparent",
        transform: props.open ? SHELF_HOVER_TRANSLATE : SHELF_REST_TRANSLATE,
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: SHELF_NEW_GAP,
        padding: SHELF_NEW_PAD,
        ...CARD_TRANSITION,
      }}
      hoverStyle={{ backgroundColor: FILL_HOVER, transform: SHELF_HOVER_TRANSLATE, boxShadow: SHELF_CARD_SHADOW_LIFT }}
      activeStyle={{ transform: SHELF_REST_TRANSLATE }}
      focusVisibleStyle={{ boxShadow: [{ x: 0, y: 0, blur: 0, spread: FOCUS_RING_W, color: FOCUS_INK }] }}
    >
      <Text style={{ fontSize: SHELF_PLUS_FONT, lineHeight: SHELF_PLUS_LH, fontWeight: 400, color: SHELF_INK_SUB }}>+</Text>
      <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, fontWeight: 400, color: SHELF_INK_SUB }}>新建一本书</Text>
    </Button>
  );
}
