/**
 * 独立表单窗口统一文字与缩进规范（唯一出处，各窗口只引用这里，不局部写样式数字）：
 * - 窗口标题由 TitlelessWindow 非紧凑分支统一渲染，与「关于」完全一致：头高 80、标题 24/32 字重 400、距顶约 24；
 * - 各级正文文字：分组标题 16/24、字段标签 13/18、正文 13/20、说明 12/18，字重均 400、统一 UI_FONT；
 * - 缩进与间距全部映射 ui-tokens 间距令牌：左右内边距 24（SPACE_6）、底部内边距 24、字段组间距 16（SPACE_5）、标签到控件 8（SPACE_3）。
 */
import type { JSX, TextStyle, ViewStyle } from "nsh";
import { Text, View } from "nsh";
import {
  BORDER_DIVIDER,
  FONT_LG,
  FONT_MD,
  FONT_SM,
  INK_PRIMARY,
  INK_TERTIARY,
  LH_LG,
  LH_MD,
  LH_SM,
  SPACE_3,
  SPACE_4,
  SPACE_5,
  SPACE_6,
  UI_FONT,
} from "./ui-tokens";

// 与 TitlelessWindow 非紧凑分支（关于页同源）保持一致的骨架几何令牌
export const DLG_WINDOW_HEADER_H = 80;
export const DLG_BODY_PAD_X = SPACE_6;
export const DLG_BODY_PAD_TOP = SPACE_4;
export const DLG_BODY_PAD_BOTTOM = SPACE_6;
export const DLG_FIELD_GROUP_GAP = SPACE_5;
export const DLG_LABEL_CONTROL_GAP = SPACE_3;
export const DLG_ACTION_GAP = SPACE_3;
export const DLG_ACTION_BAR_MARGIN_TOP = SPACE_4;
export const DLG_ACTION_BAR_PAD_TOP = SPACE_4;

export function dlgTextSectionStyle(): TextStyle {
  return {
    fontFamily: UI_FONT,
    fontSize: FONT_LG,
    lineHeight: LH_LG,
    fontWeight: 400,
    color: INK_PRIMARY,
  };
}

export function dlgTextLabelStyle(): TextStyle {
  return {
    fontFamily: UI_FONT,
    fontSize: FONT_MD,
    lineHeight: LH_SM,
    fontWeight: 400,
    color: INK_PRIMARY,
  };
}

export function dlgTextBodyStyle(): TextStyle {
  return {
    fontFamily: UI_FONT,
    fontSize: FONT_MD,
    lineHeight: LH_MD,
    fontWeight: 400,
    color: INK_PRIMARY,
  };
}

export function dlgTextCaptionStyle(): TextStyle {
  return {
    fontFamily: UI_FONT,
    fontSize: FONT_SM,
    lineHeight: LH_SM,
    fontWeight: 400,
    color: INK_TERTIARY,
  };
}

export const DLG_FORM_STACK_STYLE: ViewStyle = {
  width: "100%",
  flexDirection: "column",
  gap: DLG_FIELD_GROUP_GAP,
  minWidth: 0,
};

export const DLG_LABEL_COLUMN_STYLE: ViewStyle = {
  width: "100%",
  flexDirection: "column",
  gap: DLG_LABEL_CONTROL_GAP,
  minWidth: 0,
  flexShrink: 0,
};

export const DLG_CONTROL_WRAP_STYLE: ViewStyle = {
  width: "100%",
  flexDirection: "column",
  minWidth: 0,
};

/** 字段内部紧凑纵向块（如多行输入 + 辅助按钮行），间距与标签到控件一致。 */
export const DLG_STACK_COMPACT_STYLE: ViewStyle = {
  width: "100%",
  flexDirection: "column",
  gap: DLG_LABEL_CONTROL_GAP,
  minWidth: 0,
};

export const DLG_INLINE_ROW_STYLE: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: DLG_ACTION_GAP,
  minWidth: 0,
};

function footerBase(): ViewStyle {
  return {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: DLG_ACTION_GAP,
    marginTop: DLG_ACTION_BAR_MARGIN_TOP,
    paddingTop: DLG_ACTION_BAR_PAD_TOP,
    borderTopWidth: 0.5,
    borderTopColor: BORDER_DIVIDER,
  };
}

export function dlgFooterEndStyle(): ViewStyle { return { ...footerBase(), justifyContent: "flex-end" }; }
export function dlgFooterBetweenStyle(): ViewStyle { return { ...footerBase(), justifyContent: "space-between" }; }
export const DLG_BUTTON_GROUP_STYLE: ViewStyle = { flexDirection: "row", alignItems: "center", gap: DLG_ACTION_GAP, flexShrink: 0 };
export const DLG_LEFT_ACTION_STYLE: ViewStyle = { flexShrink: 0 };
export const DLG_HINT_WRAP_STYLE: ViewStyle = { marginBottom: DLG_FIELD_GROUP_GAP };

export function DialogField(props: { label: string; labelTestID?: string; testID?: string; children?: JSX.Element }): JSX.Element {
  return (
    <View testID={props.testID} style={DLG_LABEL_COLUMN_STYLE}>
      <Text testID={props.labelTestID} style={dlgTextLabelStyle()}>{props.label}</Text>
      <View style={DLG_CONTROL_WRAP_STYLE}>{props.children}</View>
    </View>
  );
}

export function DialogSectionText(props: { testID?: string; children: string }): JSX.Element {
  return <Text testID={props.testID} style={dlgTextSectionStyle()}>{props.children}</Text>;
}

export function DialogBodyText(props: { testID?: string; numberOfLines?: number; children: string }): JSX.Element {
  const st: TextStyle = props.numberOfLines === undefined ? dlgTextBodyStyle() : { ...dlgTextBodyStyle(), numberOfLines: props.numberOfLines };
  return <Text testID={props.testID} style={st}>{props.children}</Text>;
}

export function DialogCaptionText(props: { testID?: string; children: string }): JSX.Element {
  return <Text testID={props.testID} style={dlgTextCaptionStyle()}>{props.children}</Text>;
}