import { expect, test } from "nsh/test";
import {
  GLYPH_FONT_LG, GLYPH_FONT_MD, GLYPH_FONT_SM, GLYPH_FONT_XL,
  GLYPH_SPACING_LOOSE, GLYPH_SPACING_STANDARD, GLYPH_SPACING_TIGHT,
  fontGlyphHeightForSize, spacingLineYs,
} from "./chrome-glyphs";
import { fontGlyphForSize } from "./TypographyControls";

test("文字大小四档图标各不相同且 A 字高度逐档递增", () => {
  const g14 = fontGlyphForSize(14);
  const g16 = fontGlyphForSize(16);
  const g18 = fontGlyphForSize(18);
  const g20 = fontGlyphForSize(20);
  expect(new Set([g14, g16, g18, g20]).size).toBe(4);
  expect(g14).toBe(GLYPH_FONT_SM);
  expect(g16).toBe(GLYPH_FONT_MD);
  expect(g18).toBe(GLYPH_FONT_LG);
  expect(g20).toBe(GLYPH_FONT_XL);
  const hs = [fontGlyphHeightForSize(14), fontGlyphHeightForSize(16), fontGlyphHeightForSize(18), fontGlyphHeightForSize(20)];
  expect(hs[1]).toBeGreaterThan(hs[0]);
  expect(hs[2]).toBeGreaterThan(hs[1]);
  expect(hs[3]).toBeGreaterThan(hs[2]);
});

test("段落间距紧/标准/松图标各不相同：三条横线间距与箭头跨度逐档拉开，松档不再是双竖条矩形", () => {
  expect(new Set([GLYPH_SPACING_TIGHT, GLYPH_SPACING_STANDARD, GLYPH_SPACING_LOOSE]).size).toBe(3);
  const tight = spacingLineYs("tight");
  const std = spacingLineYs("standard");
  const loose = spacingLineYs("loose");
  expect(tight[1] - tight[0]).toBeLessThan(std[1] - std[0]);
  expect(std[1] - std[0]).toBeLessThan(loose[1] - loose[0]);
  expect(GLYPH_SPACING_LOOSE.includes("<rect")).toBe(false);
  expect(GLYPH_SPACING_TIGHT).toContain("M3.2 7V17");
  expect(GLYPH_SPACING_LOOSE).toContain("M3.2 3V21");
});