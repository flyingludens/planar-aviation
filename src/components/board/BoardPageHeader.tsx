/**
 * 调查板各书签页统一的标题行：高 40、下距 8（与原版 fd-section 标题带实测 y=80.5 / 内容 y=128.5 一致），
 * 左侧 24/32 600 页名，右侧操作槽横排垂直居中。
 */
import type { JSX } from "nsh";
import { View, Text } from "nsh";
import { INK_PRIMARY, PAGE_TITLE_FONT, PAGE_TITLE_LH, PAGE_TITLE_WEIGHT } from "../ui-tokens";
import { BOARD_HEAD_H, BOARD_HEAD_GAP } from "./board-layout";

export function BoardPageHeader(props: { title: string; actions?: JSX.Element }): JSX.Element {
  return (
    <View
      style={{
        height: BOARD_HEAD_H,
        marginBottom: BOARD_HEAD_GAP,
        flexShrink: 0,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        minWidth: 0,
      }}
    >
      <Text style={{ numberOfLines: 1, fontSize: PAGE_TITLE_FONT, lineHeight: PAGE_TITLE_LH, fontWeight: PAGE_TITLE_WEIGHT, color: INK_PRIMARY, flexShrink: 1 }}>
        {props.title}
      </Text>
      {props.actions !== undefined ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 0 }}>{props.actions}</View>
      ) : null}
    </View>
  );
}
