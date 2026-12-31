/**
 * 描写层级切换胶囊：收起为图层图标胶囊，展开为「第1层 / … / 第N层 / 编码层」。
 * 编码层与其它层用完全相同的图层图标，只是标识为红色；编码语言切换由后续专门方案接管，胶囊与编码层内均不提供随意切换按钮。
 */
import type { JSX } from "nsh";
import { ExpandableSegmented, type ExpandableSegmentedOption } from "../../ui/ExpandableSegmented";
import { activeDetailDepth, isCodeLayerOpen, maxWorkspaceDetailDepth, openCodeLayer, setActiveDetailDepth } from "../store";
import { GLYPH_LAYERS } from "./chrome-glyphs";
import { isLightPalette } from "./ui-tokens";

export function codeLayerAccentColor(light: boolean = isLightPalette()): string {
  return light ? "#d93025" : "#f05545";
}

export function detailLevelOptions(maxDepth: number, light: boolean = isLightPalette()): ExpandableSegmentedOption[] {
  const max = Math.max(1, maxDepth);
  const list: ExpandableSegmentedOption[] = [];
  for (let d = 1; d <= max; d++) {
    list.push({ value: String(d), label: "第" + String(d) + "层", glyph: GLYPH_LAYERS, testID: "detailLevel-" + String(d) });
  }
  const red = codeLayerAccentColor(light);
  list.push({ value: "code", label: "编码层", glyph: GLYPH_LAYERS, glyphColor: red, labelColor: red, testID: "detailLevel-code" });
  return list;
}

export function DetailLevelControl(): JSX.Element {
  return (
    <ExpandableSegmented
      testID="detailLevelControl"
      accessibilityLabel="描写层级"
      value={isCodeLayerOpen() ? "code" : String(activeDetailDepth())}
      options={detailLevelOptions(maxWorkspaceDetailDepth())}
      onChange={(value) => {
        if (value === "code") openCodeLayer();
        else setActiveDetailDepth(Number(value));
      }}
    />
  );
}