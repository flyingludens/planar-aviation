/**
 * 设置分页共用骨架与统一行规格：
 * - 内容列 340 宽、左对齐，组间 16、组内 8、底部 16；
 * - 设置行统一 32 高：左侧 64 宽字段标签（13/18 500，纯白），右侧控件，行间距 8；
 * - 分组标题 16/24 600；不再为某个分页单独定义不同的行高或内距。
 */
import type { JSX, TextStyle, ViewStyle } from "nsh";
import { Text, View } from "nsh";
import {
  FONT_MD,
  INK_PRIMARY,
  INK_SECONDARY,
  LH_SM,
  SECTION_TITLE_FONT,
  SECTION_TITLE_LH,
  SECTION_TITLE_WEIGHT,
  SETTINGS_GROUP_GAP,
  SPACE_3,
  SPACE_5,
  UI_FONT,
  registerPaletteUpdater,
  type UiPaletteMode,
} from "../ui-tokens";

export const SETTINGS_PANEL_W = 340;
export const SETTINGS_LABEL_W = 64;
export const SETTINGS_ROW_H = 32;

export const SETTINGS_TITLE_STYLE: TextStyle = {
  fontFamily: UI_FONT,
  fontSize: SECTION_TITLE_FONT,
  lineHeight: SECTION_TITLE_LH,
  fontWeight: SECTION_TITLE_WEIGHT,
  color: INK_PRIMARY,
};

export const SETTINGS_LABEL_STYLE: TextStyle = {
  fontFamily: UI_FONT,
  fontSize: FONT_MD,
  lineHeight: LH_SM,
  fontWeight: 400,
  color: INK_PRIMARY,
  width: SETTINGS_LABEL_W,
  flexShrink: 0,
};

export function settingsGroupStyle(): ViewStyle {
  return {
    flexDirection: "column",
    gap: SPACE_3,
    width: "100%",
    maxWidth: "100%",
    alignSelf: "flex-start",
    minWidth: 0,
  };
}

export function SettingsPanelColumn(props: { testID?: string; children?: JSX.Element }): JSX.Element {
  return (
    <View
      testID={props.testID}
      style={{
        flexDirection: "column",
        gap: SETTINGS_GROUP_GAP,
        width: SETTINGS_PANEL_W,
        maxWidth: "100%",
        alignSelf: "flex-start",
        minWidth: 0,
        paddingBottom: SPACE_5,
      }}
    >
      {props.children}
    </View>
  );
}

export function SettingsGroup(props: { title?: string; testID?: string; children?: JSX.Element }): JSX.Element {
  return (
    <View testID={props.testID} style={settingsGroupStyle()}>
      {props.title !== undefined && props.title !== "" ? <Text style={SETTINGS_TITLE_STYLE}>{props.title}</Text> : null}
      {props.children}
    </View>
  );
}

/** 设置行：统一 32 高，标签列 52 宽，控件区右侧排列。 */
export function SettingsRow(props: { label?: string; labelTestID?: string; testID?: string; children?: JSX.Element }): JSX.Element {
  return (
    <View
      testID={props.testID}
      style={{
        height: SETTINGS_ROW_H,
        minHeight: SETTINGS_ROW_H,
        width: "100%",
        flexDirection: "row",
        alignItems: "center",
        gap: SPACE_3,
        flexShrink: 0,
        minWidth: 0,
      }}
    >
      {props.label !== undefined ? <Text testID={props.labelTestID} style={SETTINGS_LABEL_STYLE}>{props.label}</Text> : null}
      {props.children}
    </View>
  );
}

registerPaletteUpdater((mode: UiPaletteMode): void => {
  SETTINGS_TITLE_STYLE.color = mode === "light" ? "#1a1718" : "#ffffff";
  SETTINGS_LABEL_STYLE.color = mode === "light" ? "#1a1718" : "#ffffff";
});
