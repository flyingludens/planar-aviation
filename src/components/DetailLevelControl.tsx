/**
 * 层级胶囊（固定两层）：显示层 与 编码层（无新增层数、无第 N 层子层选项）。
 * 编码层与显示层共用图层图标，仅编码层标红。
 */
import type { JSX } from "nsh";
import { ExpandableSegmented, type ExpandableSegmentedOption } from "../../ui/ExpandableSegmented";
import { isCodeLayerOpen, openCodeLayer, setActiveDetailDepth } from "../store/ui";
import { GLYPH_LAYERS } from "./chrome-glyphs";
import { isLightPalette } from "./ui-tokens";

export function codeLayerAccentColor(light: boolean = isLightPalette()): string {
  return light ? "#d93025" : "#f05545";
}

export function detailLevelOptions(_maxDepth?: number, light: boolean = isLightPalette()): ExpandableSegmentedOption[] {
  const red = codeLayerAccentColor(light);
  return [
    { value: "1", label: "显示层", glyph: GLYPH_LAYERS, testID: "detailLevel-1" },
    { value: "code", label: "编码层", glyph: GLYPH_LAYERS, glyphColor: red, labelColor: red, testID: "detailLevel-code" },
  ];
}

export function DetailLevelControl(): JSX.Element {
  return (
    <ExpandableSegmented
      testID="detailLevelControl"
      accessibilityLabel="描写层级"
      value={isCodeLayerOpen() ? "code" : "1"}
      options={detailLevelOptions()}
      onChange={(value) => {
        if (value === "code") openCodeLayer();
        else setActiveDetailDepth(1);
      }}
    />
  );
}