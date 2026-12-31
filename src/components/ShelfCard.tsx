/**
 * 书架卡（原版 src/client/panel/shelf-card.js + shelf.css.js）：
 * 184×264 竖卡、16pt 圆角、无侧边书脊色条、封面衬线书名、底部 34pt「N 章  N 已写」横条、
 * 右上重命名/删除小图标。整卡透明打开按钮与卡外框同尺寸，testID 为 shelfBook-${folder}。
 */
import type { JSX } from "nsh";
import { Text, View, signal } from "nsh";
import { Button } from "nsh/base";
import { SERIF_FONT } from "./serif-font";
import { ActionMenu } from "./ui-buttons";
import {
  BORDER_EDGE,
  CARD_TRANSITION,
  FONT_LG,
  FONT_MD,
  FONT_SM,
  LH_LG,
  LH_MD,
  LH_SM,
  SHELF_CARD_PAD_R,
  SHELF_CARD_PAD_Y,
  SHELF_CARD_SHADOW,
  SHELF_FOOT_GAP,
  SHELF_HOVER_TRANSLATE,
  SHELF_MENU_INSET,
  SHELF_MENU_Z,
  SHELF_OPEN_Z,
  SHELF_REST_TRANSLATE,
  SHELF_STAT_GAP,
  SHELF_TITLE_FONT,
  SHELF_TITLE_LH,
  cardHoverBorderGradient,
  cardHoverShadow,
  cardRestShadow,
  isLightPalette,
} from "./ui-tokens";
import {
  SHELF_CARD_W,
  SHELF_CARD_H,
  SHELF_COVER_BG,
  SHELF_EDGE,
  SHELF_FOOT_H,
  SHELF_INK,
  SHELF_INK_DIM,
  SHELF_RADIUS,
  SHELF_SURFACE,
} from "./shelf-layout";

export interface ShelfEntry {
  id?: string;
  folder: string;
  title: string;
  chapters?: number;
  finals?: number;
}

export interface ShelfCardProps {
  /** 组件配置字段。 */
  entry: () => ShelfEntry;
  /** 组件配置字段。 */
  onOpen: () => void;
  /** 组件配置字段。 */
  onRename: () => void;
  /** 组件配置字段。 */
  onDelete: () => void;
}

export function ShelfCard(props: ShelfCardProps): JSX.Element {
  const hovered = signal(false);
  const menuOpen = signal(false);
  const chapters = (): number => props.entry().chapters ?? 0;
  const finals = (): number => props.entry().finals ?? 0;

  return (
    <View
      testID="shelf-card"
      onMouseEnter={() => hovered.set(true)}
      onMouseLeave={() => hovered.set(false)}
      hoverStyle={{ transform: SHELF_HOVER_TRANSLATE }}
      activeStyle={{ transform: SHELF_REST_TRANSLATE }}
      style={{
        position: "relative",
        width: SHELF_CARD_W,
        height: SHELF_CARD_H,
        flexShrink: 0,
        borderRadius: SHELF_RADIUS,
        padding: 1,
        backgroundColor: hovered() && isLightPalette() ? "transparent" : SHELF_EDGE,
        backgroundImage: hovered() && isLightPalette() ? cardHoverBorderGradient() : "none",
        overflow: "hidden",
        flexDirection: "column",
        cursor: "pointer",
        boxShadow: hovered() ? cardHoverShadow() : cardRestShadow(),
        ...CARD_TRANSITION,
      }}
    >
      <View
        testID="shelfCardSurface"
        style={{
          flex: 1, width: "100%", minHeight: 0, position: "relative",
          borderRadius: SHELF_RADIUS - 1, backgroundColor: SHELF_SURFACE,
          overflow: "hidden", flexDirection: "column",
        }}
      >


      <View
        role="button"
        accessibilityLabel={`打开《${props.entry().title}》`}
        onPress={props.onOpen}
        style={{
          position: "relative",
          zIndex: SHELF_OPEN_Z,
          flex: 1,
          minHeight: 0,
          backgroundColor: SHELF_COVER_BG,
          paddingTop: SHELF_CARD_PAD_Y,
          paddingBottom: SHELF_CARD_PAD_R,
          paddingRight: SHELF_CARD_PAD_R,
          paddingLeft: SHELF_CARD_PAD_R,
        }}
      >
        <Text
          testID="shelfCardTitle"
          style={{
            fontSize: SHELF_TITLE_FONT,
            lineHeight: SHELF_TITLE_LH,
            fontWeight: 400,
            fontFamily: SERIF_FONT,
            color: SHELF_INK,
            numberOfLines: 3,
            flexShrink: 0,
          }}
        >
          {props.entry().title}
        </Text>
      </View>

      <View
        role="button"
        accessibilityLabel={`打开《${props.entry().title}》`}
        onPress={props.onOpen}
        style={{
          position: "relative",
          zIndex: SHELF_OPEN_Z,
          height: SHELF_FOOT_H,
          flexShrink: 0,
          backgroundColor: SHELF_SURFACE,
          borderTopWidth: 0.5,
          borderTopColor: BORDER_EDGE,
          paddingLeft: SHELF_CARD_PAD_R,
          paddingRight: SHELF_CARD_PAD_R,
          flexDirection: "row",
          alignItems: "center",
          gap: SHELF_FOOT_GAP,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: SHELF_STAT_GAP, flexShrink: 0 }}>
          <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, fontWeight: 400, color: SHELF_INK }}>
            {String(props.entry().chapters ?? 0)}
          </Text>
          <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: SHELF_INK }}>章</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: SHELF_STAT_GAP, flexShrink: 0 }}>
          <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, fontWeight: 400, color: SHELF_INK }}>
            {String(props.entry().finals ?? 0)}
          </Text>
          <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: SHELF_INK }}>已写</Text>
        </View>
      </View>

      {/* 透明整卡开书按钮画在封面与底栏之上（zIndex 2），三点菜单在 zIndex 3 不受影响；与原版 DOM 中 button.st-shelf-open 覆盖整卡一致。 */}
      <Button
        testID={`shelfBook-${props.entry().folder}`}
        accessibilityLabel={props.entry().title}
        onPress={props.onOpen}
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: SHELF_CARD_W,
          height: SHELF_CARD_H,
          padding: 0,
          borderWidth: 0,
          backgroundColor: "transparent",
          zIndex: SHELF_MENU_Z - 1,
        }}
      />

      <ActionMenu
        triggerTestID={`shelfMenu-${props.entry().folder}`}
        triggerLabel="更多操作"
        open={menuOpen()}
        onOpenChange={({ open: next }) => menuOpen.set(next)}
        triggerOpacity={menuOpen() ? 1 : 0}
        style={{ position: "absolute", top: SHELF_MENU_INSET, right: SHELF_MENU_INSET, zIndex: SHELF_MENU_Z }}
        items={[
          {
            label: "编辑",
            testID: `shelfRename-${props.entry().folder}`,
            onSelect: () => props.onRename(),
          },
          {
            label: "删除",
            testID: `shelfDelete-${props.entry().folder}`,
            danger: true,
            onSelect: () => props.onDelete(),
          },
        ]}
      />
      </View>

    </View>
  );
}
