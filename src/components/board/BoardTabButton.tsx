/**
 * 调查板右侧书签（尖角版）：常驻展开，每条保留独立扁平纯色。
 * 左侧 5px 藏在面板后；激活项向右弹出 5px、轻微放大上浮。书签只有单层本体，不叠投影底块或发光层。
 */
import type { JSX } from "nsh";
import { Text, View, signal, reduceMotion } from "nsh";
import { Button } from "nsh/base";
import {
  ACCENT,
  FONT_MD,
  INK_PRIMARY,
  LH_SM,
  UI_FONT,
  EASE_GLASS_STANDARD,
  ON_ACCENT,
  isLightPalette,
} from "../ui-tokens";
import { TAB_BOOKMARK_EXPANDED_W, TAB_BOOKMARK_POP, TAB_ITEM_H } from "./board-layout";

const BOOKMARK_CLIP = "polygon(0px 0px, 46px 0px, 40px 20px, 46px 40px, 0px 40px)";

// 与整体纯黑、白字、朱红体系协调的低饱和暗色书签调色板：保留类别区分，但降低彩度与明度。
const TAB_COLORS: Record<string, string> = {
  relations: "#6f3a3c",
  world: "#43574f",
  cast: "#465365",
  items: "#66533c",
  proposals: "#574452",
  overview: "#3f555b",
  versions: "#59543f",
  writingStyle: "#604a3d",
};

const TAB_LIGHT_COLORS: Record<string, string> = {
  relations: "rgba(195,39,43,0.13)",
  world: "rgba(75,154,117,0.16)",
  cast: "rgba(183,120,62,0.16)",
  items: "rgba(160,120,75,0.16)",
  proposals: "rgba(168,112,158,0.16)",
  overview: "rgba(110,135,160,0.16)",
  versions: "rgba(145,150,95,0.18)",
  writingStyle: "rgba(165,118,95,0.16)",
};
export function BoardTabButton(props: {
  tabKey: string;
  label: string;
  active: () => boolean;
  badge?: () => number;
  onPick: (key: string) => void;
}): JSX.Element {
  const hovered = signal(false);
  const badgeCount = (): number => (props.badge === undefined ? 0 : props.badge());
  const active = (): boolean => props.active();
  const lift = (): number => active() ? (hovered() ? -4 : -3) : (hovered() ? -2 : 0);
  const pop = (): number => active() ? 1.05 : 1;
  const slide = (): number => active() ? TAB_BOOKMARK_POP : -6;
  const backgroundColor = (): string => active() ? ACCENT : (isLightPalette() ? (TAB_LIGHT_COLORS[props.tabKey] ?? "rgba(26,23,24,0.08)") : (TAB_COLORS[props.tabKey] ?? "#555557"));

  return (
    <View
      testID={`boardTabWrap-${props.tabKey}`}
      style={{
        position: "relative",
        width: TAB_BOOKMARK_EXPANDED_W,
        height: TAB_ITEM_H,
        flexShrink: 0,
        transform: [{ translateX: slide() }, { scale: pop() }, { translateY: lift() }],
        transformOrigin: "left center",
        transitionProperty: "transform",
        transitionDuration: 180,
        transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
      }}
    >

      <Button
        testID={`boardTab-${props.tabKey}`}
        accessibilityLabel={props.label}
        selected={active()}
        onPress={() => props.onPick(props.tabKey)}
        onMouseEnter={() => hovered.set(true)}
        onMouseLeave={() => hovered.set(false)}
        class="flex-row items-center justify-start overflow-hidden focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
        style={{
          width: TAB_BOOKMARK_EXPANDED_W,
          height: TAB_ITEM_H,
          flexShrink: 0,
          borderRadius: 0,
          padding: 0,
          overflow: "hidden",
          backgroundColor: backgroundColor(),
          clipPath: BOOKMARK_CLIP,
          transitionProperty: "colors",
          transitionDuration: reduceMotion() ? 0 : 180,
          transitionTimingFunction: EASE_GLASS_STANDARD,
        }}
      >
        <View
          testID={`boardTabLabel-${props.tabKey}`}
          style={{
            width: TAB_BOOKMARK_EXPANDED_W,
            height: TAB_ITEM_H,
            paddingLeft: active() ? 0 : TAB_BOOKMARK_POP,
            paddingRight: 6,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Text style={{ fontFamily: UI_FONT, numberOfLines: 1, fontSize: FONT_MD, lineHeight: LH_SM, fontWeight: 400, color: active() ? ON_ACCENT : INK_PRIMARY, transitionProperty: "colors", transitionDuration: reduceMotion() ? 0 : 180, transitionTimingFunction: EASE_GLASS_STANDARD }}>
            {props.label}
          </Text>
        </View>
      </Button>
      <If when={props.tabKey === "relations" && badgeCount() > 0}>
        <View
          testID="boardRelationsBadge"
          style={{
            position: "absolute",
            top: 3,
            left: TAB_BOOKMARK_EXPANDED_W - 14,
            minWidth: 14,
            height: 14,
            paddingHorizontal: 3,
            borderRadius: 999,
            backgroundColor: ACCENT,
            alignItems: "center",
            justifyContent: "center",
            zIndex: 5,
            pointerEvents: "none",
          }}
        >
          <Text style={{ fontFamily: UI_FONT, fontSize: 9, lineHeight: 11, fontWeight: 400, color: ON_ACCENT }}>{String(badgeCount())}</Text>
        </View>
      </If>
    </View>
  );
}
