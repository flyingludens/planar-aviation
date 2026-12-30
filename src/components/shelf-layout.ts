import { GRAY_0, GRAY_2, GRAY_3, GRAY_4, GRAY_5, GRAY_7 } from "./ui-tokens";
import { registerPaletteUpdater, type UiPaletteMode } from "./ui-tokens";
/**
 * 书架几何与配色常量：数值取自原版 src/client/panel/shelf.css.js、
 * src/client/shared/scale-tokens.js 与 orig-shelf.png 实测（1280×860 视口）。
 *
 * 原版书卡宽 184、封面高 230（1.25 倍宽）、底栏高 34，总高 264；
 * 书脊宽为卡宽的 0.035（6.44pt），顶栏左右留 28pt、底线在 y=63、网格顶在 y=80。
 */
export const SHELF_CARD_W = 184;
export const SHELF_COVER_H = 230;
export const SHELF_FOOT_H = 34;
export const SHELF_CARD_H = SHELF_COVER_H + SHELF_FOOT_H;
export const SHELF_SPINE_W = 6.44;
export const SHELF_RADIUS = 16;
export const SHELF_GAP = 12;
export const SHELF_INSET_X = 28;
export const SHELF_HEAD_TOP = 8;
export const SHELF_HEAD_H = 55.7;
export const SHELF_HEAD_BOTTOM_GAP = 16;

export let SHELF_PAGE_BG = GRAY_0;
export let SHELF_COVER_BG = "#371e20";
export let SHELF_SPINE_BG = "#7d1c1f";
export let SHELF_SPINE_INK = "rgba(195,39,43,0.55)";
export let SHELF_SURFACE = GRAY_2;
export let SHELF_INK = "#ffffff";
export let SHELF_INK_SUB = "#ffffff";
export let SHELF_INK_DIM = "#8e8e93";
export let SHELF_EDGE = "rgba(242,242,243,0.14)";
export let SHELF_ACCENT = "#c3272b";

const DARK_LOCAL: Record<string, string> = {
  SHELF_PAGE_BG,
  SHELF_COVER_BG,
  SHELF_SPINE_BG,
  SHELF_SPINE_INK,
  SHELF_SURFACE,
  SHELF_INK,
  SHELF_INK_SUB,
  SHELF_INK_DIM,
  SHELF_EDGE,
  SHELF_ACCENT,
};
registerPaletteUpdater((mode: UiPaletteMode): void => {
  if (mode === "light") {
    SHELF_PAGE_BG = "#fafafa";
    SHELF_COVER_BG = "rgba(255,255,255,0.80)";
    SHELF_SPINE_BG = "#c3272b";
    SHELF_SPINE_INK = "rgba(195,39,43,0.35)";
    SHELF_SURFACE = "rgba(255,255,255,0.90)";
    SHELF_INK = "#1a1718";
    SHELF_INK_SUB = "#373737";
    SHELF_INK_DIM = "#7a7a7a";
    SHELF_EDGE = "rgba(26,23,24,0.12)";
    SHELF_ACCENT = "#c3272b";
  } else {
    SHELF_PAGE_BG = DARK_LOCAL.SHELF_PAGE_BG;
    SHELF_COVER_BG = DARK_LOCAL.SHELF_COVER_BG;
    SHELF_SPINE_BG = DARK_LOCAL.SHELF_SPINE_BG;
    SHELF_SPINE_INK = DARK_LOCAL.SHELF_SPINE_INK;
    SHELF_SURFACE = DARK_LOCAL.SHELF_SURFACE;
    SHELF_INK = DARK_LOCAL.SHELF_INK;
    SHELF_INK_SUB = DARK_LOCAL.SHELF_INK_SUB;
    SHELF_INK_DIM = DARK_LOCAL.SHELF_INK_DIM;
    SHELF_EDGE = DARK_LOCAL.SHELF_EDGE;
    SHELF_ACCENT = DARK_LOCAL.SHELF_ACCENT;
  }
});
