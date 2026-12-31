/**
 * 选中文字时弹出的「新增层级 / AI 生成」动作条：
 * 第 1 层原生输入框用绝对定位浮层承载；第 2 层以上 RichEditor 用原生 bubbleMenu 承载，共用同一套按钮外观与 testID。
 */
import type { JSX } from "nsh";
import { Image, Text, View } from "nsh";
import { Button } from "nsh/base";
import { aiBusy, createDetailLayerFromAnchor, createDetailLayerFromPending, aiGenerateDetailLayerFromAnchor, aiGenerateDetailLayerFromPending, type DetailAnchorDraft } from "../store";
import { GLYPH_LAYERS } from "./chrome-glyphs";
import { tipNode } from "./ui-buttons";
import { glyphUri } from "./chrome-glyphs";
import {
  BORDER_POPOVER,
  CAPSULE_EXPANDED_BG,
  FILL_HOVER,
  FONT_MD,
  INK_PRIMARY,
  INK_SECONDARY,
  LH_SM,
  RADIUS_PILL,
  UI_FONT,
} from "./ui-tokens";

export function DetailLayerActionBar(props: { testID: string; anchor?: DetailAnchorDraft; onAfterAction?: () => void }): JSX.Element {
  const runAdd = (): void => {
    if (props.anchor) createDetailLayerFromAnchor(props.anchor);
    else createDetailLayerFromPending();
    props.onAfterAction?.();
  };
  const runAi = (): void => {
    if (props.anchor) void aiGenerateDetailLayerFromAnchor(props.anchor);
    else void aiGenerateDetailLayerFromPending();
    props.onAfterAction?.();
  };
  return (
    <View
      testID={props.testID}
      role="group"
      accessibilityLabel="新增精细度层级"
      style={{
        flexDirection: "row",
        alignItems: "center",
        height: 30,
        paddingHorizontal: 4,
        gap: 2,
        borderRadius: RADIUS_PILL,
        backgroundColor: CAPSULE_EXPANDED_BG,
        borderWidth: 1,
        borderColor: BORDER_POPOVER,
        flexShrink: 0,
      }}
    >
      <Button
        testID="detailAddLayerBtn"
        accessibilityLabel="新增层级"
        tooltip={tipNode("记住这段原文，在下一层建一个更精细的描写字段", "bottom")}
        onPress={runAdd}
        style={{
          height: 26,
          paddingHorizontal: 8,
          borderRadius: RADIUS_PILL,
          borderWidth: 0,
          backgroundColor: "transparent",
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          cursor: "pointer",
        }}
        hoverStyle={{ backgroundColor: FILL_HOVER }}
      >
        <Image accessibilityElementsHidden src={glyphUri(GLYPH_LAYERS, INK_PRIMARY, 1.6)} style={{ width: 13, height: 13 }} />
        <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_SM, fontWeight: 400, color: INK_PRIMARY }}>新增层级</Text>
      </Button>
      <Button
        testID="detailAiLayerBtn"
        accessibilityLabel="AI 生成"
        tooltip={tipNode("以选段为依据，用 AI 写出更精细一层的描写", "bottom")}
        disabled={aiBusy()}
        onPress={runAi}
        style={{
          height: 26,
          paddingHorizontal: 8,
          borderRadius: RADIUS_PILL,
          borderWidth: 0,
          backgroundColor: "transparent",
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          cursor: "pointer",
        }}
        hoverStyle={{ backgroundColor: FILL_HOVER }}
      >
        <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_SM, fontWeight: 400, color: INK_SECONDARY }}>AI 生成</Text>
      </Button>
    </View>
  );
}