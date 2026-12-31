/**
 * 目录树根节点：书目是最顶层条目，左侧 logo 切换目录，右侧仅保留新建下一级按钮。
 */
import type { JSX } from "nsh";
import { Image, Text, View, signal } from "nsh";
import { Button } from "nsh/base";
import { FdListRow } from "fang-material-style-nsh";
import APP_LOGO from "../../assets/logo.jpg";
import { SERIF_FONT } from "./serif-font";
import { RailRowActions } from "./RailRowActions";
import { tipNode } from "./ui-buttons";
import {
  RAIL_BOOK_LOGO_SIZE,
  RAIL_BOOK_LOGO_RADIUS,
  RAIL_BOOK_ROW_H,
  RAIL_CARET_RADIUS,
  RAIL_ROW_GAP,
  RAIL_ROW_PR,
  RAIL_ROW_RADIUS,
} from "./rail-layout";
import {
  INK_PRIMARY,
  BRAND_TITLE_FONT,
  BRAND_TITLE_LH,
  BRAND_TITLE_WEIGHT,
} from "./ui-tokens";

export interface RailBookRowProps {
  title: () => string;
  collapsed: () => boolean;
  onToggle: () => void;
  onAddChild: () => void;
  onOpenBook?: () => void;
}

export function RailBookRow(props: RailBookRowProps): JSX.Element {
  const hovered = signal(false);
  const rowHeight = RAIL_BOOK_ROW_H;
  const contentH = rowHeight;

  const leading = (): JSX.Element => (
    <Button
      testID="railBookLogo"
      accessibilityLabel={props.collapsed() ? "展开目录" : "收起目录"}
      tooltip={tipNode(props.collapsed() ? "展开目录" : "收起目录", "bottom")}
      onPress={() => props.onToggle()}
      style={{
        width: 32,
        height: 32,
        minWidth: 32,
        minHeight: 32,
        marginLeft: -4,
        marginRight: -4,
        padding: 0,
        borderWidth: 0,
        borderRadius: RAIL_CARET_RADIUS,
        backgroundColor: "transparent",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        cursor: "pointer",
      }}
    >
      <Image
        testID="railBookLogoImage"
        accessibilityElementsHidden
        src={APP_LOGO}
        style={{
          width: RAIL_BOOK_LOGO_SIZE,
          height: RAIL_BOOK_LOGO_SIZE,
          borderRadius: RAIL_BOOK_LOGO_RADIUS,
          objectFit: "cover",
        }}
      />
    </Button>
  );

  return (
    <View
      testID="writeSidebarBrand"
      onMouseEnter={() => hovered.set(true)}
      onMouseLeave={() => hovered.set(false)}
      style={{ width: "100%", minWidth: 0 }}
    >
      <FdListRow
        testID="railBookRow"
        interactive={false}
        divided={false}
        leading={leading()}
        style={{
          position: "relative",
          width: "100%",
          boxSizing: "border-box",
          height: rowHeight,
          minHeight: rowHeight,
          paddingTop: 0,
          paddingBottom: 0,
          paddingLeft: 8,
          paddingRight: RAIL_ROW_PR,
          gap: RAIL_ROW_GAP,
          borderRadius: RAIL_ROW_RADIUS,
          backgroundColor: "transparent",
          cursor: "default",
        }}
      >
        <View testID="railBookTitleRow" style={{ width: "100%", minWidth: 0, height: contentH, flexDirection: "row", alignItems: "center", gap: RAIL_ROW_GAP }}>
          <View
            testID="railBookTitle"
            role="button"
            accessibilityLabel={props.title()}
            onPress={() => { if (props.onOpenBook) props.onOpenBook(); else props.onToggle(); }}
            style={{
              backgroundColor: "transparent",
              flexGrow: 1,
              flexShrink: 1,
              minWidth: 0,
              height: contentH,
              alignItems: "flex-start",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <Text
              testID="writeSidebarName"
              style={{
                fontFamily: SERIF_FONT,
                numberOfLines: 1,
                textOverflow: "ellipsis",
                maxWidth: "100%",
                flexShrink: 1,
                minWidth: 0,
                fontSize: BRAND_TITLE_FONT,
                lineHeight: BRAND_TITLE_LH,
                fontWeight: BRAND_TITLE_WEIGHT,
                color: INK_PRIMARY,
              }}
            >
              {props.title()}
            </Text>
          </View>
          <If when={hovered()}>
            <RailRowActions
              visible={() => true}
              height={contentH}
              buttonSize={24}
              iconSize={16}
              gap={4}
              addTestID="railBookAddChild"
              addLabel="新建下一级"
              onAdd={() => props.onAddChild()}
            />
          </If>
        </View>
      </FdListRow>
    </View>
  );
}
