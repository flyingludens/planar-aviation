/**
 * 按钮区的版式快捷控件：文字大小与段落间距。
 * 档位直接复用设置页的 TYPE_PRESETS 固定档位，选中立即写入 store 并实时应用到编辑器。
 */
import type { JSX } from "nsh";
import { ExpandableSegmented, type ExpandableSegmentedOption } from "../../ui/ExpandableSegmented";
import { TYPE_PRESETS } from "../store/base";
import { setDisplayFontSizeOverride, setDisplayLineHeightOverride, setTypography, typography, typographyStep } from "../store/ui";
import {
  GLYPH_FONT_LG,
  GLYPH_FONT_MD,
  GLYPH_FONT_SM,
  GLYPH_FONT_XL,
  GLYPH_SPACING_LOOSE,
  GLYPH_SPACING_STANDARD,
  GLYPH_SPACING_TIGHT,
} from "./chrome-glyphs";

export function fontGlyphForSize(size: number): string {
  return FONT_GLYPHS[String(size)] ?? GLYPH_FONT_MD;
}

const FONT_GLYPHS: Record<string, string> = {
  "14": GLYPH_FONT_SM,
  "16": GLYPH_FONT_MD,
  "18": GLYPH_FONT_LG,
  "20": GLYPH_FONT_XL,
};

const SPACING_GLYPHS: Record<string, string> = {
  "1.7": GLYPH_SPACING_TIGHT,
  "1.9": GLYPH_SPACING_STANDARD,
  "2.1": GLYPH_SPACING_LOOSE,
};

const FONT_OPTIONS: readonly ExpandableSegmentedOption[] = TYPE_PRESETS.fontSize.map((option) => ({
  value: String(option.value),
  label: option.label,
  glyph: FONT_GLYPHS[String(option.value)] ?? GLYPH_FONT_MD,
  testID: "fontSize-" + String(option.value),
}));

const SPACING_OPTIONS: readonly ExpandableSegmentedOption[] = TYPE_PRESETS.lineHeight.map((option) => ({
  value: String(option.value),
  label: option.label,
  glyph: SPACING_GLYPHS[String(option.value)] ?? GLYPH_SPACING_STANDARD,
  testID: "lineHeight-" + String(option.value),
}));

export function TextSizeControl(): JSX.Element {
  return (
    <ExpandableSegmented
      testID="fontSizeControl"
      accessibilityLabel="文字大小"
      value={String(typographyStep("fontSize"))}
      options={FONT_OPTIONS}
      onChange={(value) => { const v = Number(value); setTypography({ ...typography(), fontSize: v }); setDisplayFontSizeOverride(v); }}
    />
  );
}

export function ParagraphSpacingControl(): JSX.Element {
  return (
    <ExpandableSegmented
      testID="paragraphSpacingControl"
      accessibilityLabel="段落间距"
      value={String(typographyStep("lineHeight"))}
      options={SPACING_OPTIONS}
      onChange={(value) => { const v = Number(value); setTypography({ ...typography(), lineHeight: v }); setDisplayLineHeightOverride(v); }}
    />
  );
}
