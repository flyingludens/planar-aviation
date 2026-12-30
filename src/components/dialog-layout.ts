import { GRAY_3, GRAY_4, GRAY_5 } from "./ui-tokens";
import { registerPaletteUpdater, type UiPaletteMode } from "./ui-tokens";
/**
 * 随笔与上下文弹窗的视觉常量：全部取自原版弹窗动画播完后的静止态实测
 * （1280×860 视口下 notes-settled 与 context-settled 的 DOM 几何与像素扫描），
 * 配色对应原版令牌 --st-surface-container、--st-ink-*、--st-accent 与 --st-seg-0..7。
 */
export const DIALOG_RADIUS = 28;
export let DIALOG_BG = GRAY_5;
export let DIALOG_BACKDROP = "rgba(0,0,0,0.4)";
/** 外框底部空操作栏上方的 1px 分隔线颜色（--st-ink-outline，像素实测 rgb(74,74,74)）。 */
export let DIALOG_DIVIDER = "#4a4a4a";
/** 卡内半像素发丝线（--st-ink-hair 叠 --st-ink-surface）。 */
export let HAIRLINE = "rgba(242,242,243,0.08)";

export let INK_PRIMARY = "#ffffff";
export let INK_SECONDARY = "#ffffff";
export let INK_TERTIARY = "#8e8e93";
export let ACCENT = "#c3272b";
export let ROW_ACTIVE_BG = "rgba(242,242,243,0.18)";
export const ROW_RADIUS = 8;

export let INNER_CARD_BG = GRAY_3;
export let INNER_CARD_EDGE = "#4a4a4a";
export const INNER_CARD_RADIUS = 12;

export const HEAD_H = 76;
export const HEAD_PAD_TOP = 24;
export const HEAD_PAD_BOTTOM = 16;
export const HEAD_PAD_X = 24;
export const HEAD_TITLE_SIZE = 24;
export const HEAD_TITLE_LH = 32;
export const CLOSE_BUTTON_SIZE = 36;
export const CLOSE_GLYPH_SIZE = 15;
export const PILL_RADIUS = 9999;

/** 随笔弹窗：620×480 居中（1280×860 下 x=330, y=190）。 */
export const NOTES_W = 620;
export const NOTES_H = 480;
/** 原版右侧留出 24px 内距加 15px 原生滚动条，内容列右缘落在 x=911、宽 557。 */
export const NOTES_PAD_X = 24;
export const NOTES_SCROLLBAR_W = 15;
export const NOTES_CONTENT_W = NOTES_W - NOTES_PAD_X * 2 - NOTES_SCROLLBAR_W;
export const NOTES_CONTENT_PT = 8;
export const NOTES_FRAME_H = 348;
export const NOTES_STACK_GAP = 12;
export const NOTES_INPUT_H = 120;
export let NOTES_INPUT_BG = GRAY_4;
export const NOTES_INPUT_RADIUS = 8;
export const NOTES_INPUT_PAD_V = 8;
export const NOTES_INPUT_PAD_H = 12;
export const NOTES_INPUT_FONT = 13;
export const NOTES_INPUT_LH = 20;
export let NOTES_PLACEHOLDER = "#8e8e93";
export const NOTES_ROW_H = 56;
export const NOTES_ROW_PAD_V = 8;
export const NOTES_ROW_PAD_H = 12;
export const NOTES_ROW_GAP = 2;
export const NOTES_ROW_TITLE_SIZE = 13;
export const NOTES_ROW_TITLE_LH = 20;
export const NOTES_ROW_TIME_SIZE = 12;
export const NOTES_ROW_TIME_LH = 18;
export const NOTES_ACTIONS_H = 48;
export const NOTES_ACTIONS_PT = 8;
export const NOTES_BUTTON_HEIGHT = 40;
export const NOTES_CANCEL_W = 64;
export const NOTES_SAVE_W = 74;
export const NOTES_BUTTON_FONT_SIZE = 13;
export const NOTES_BUTTON_LINE_HEIGHT = 18;
export let NOTES_DISABLED_BG = "rgba(242,242,243,0.12)";
export let NOTES_DISABLED_INK = "rgba(242,242,243,0.45)";

/** 上下文弹窗：980×560 居中（1280×860 下 x=150, y=150）。 */
export const CONTEXT_W = 980;
export const CONTEXT_H = 560;
export const CONTEXT_PAD_X = 24;
export const CONTEXT_SCROLLBAR_W = 15;
export const CONTEXT_BODY_TOP = HEAD_H + 8;
export const CONTEXT_CONTENT_W = CONTEXT_W - CONTEXT_PAD_X * 2 - CONTEXT_SCROLLBAR_W;
export const CONTEXT_LEFT_W = 220;
export const CONTEXT_GAP = 12;
export const CONTEXT_RIGHT_W = CONTEXT_CONTENT_W - CONTEXT_LEFT_W - CONTEXT_GAP;
/** 底部空操作栏顶边距外框顶 520（全局 y=670），分隔线画在该处。 */
export const CONTEXT_DIVIDER_Y = 520;
export const CONTEXT_ACTIONS_H = 40;
export const CONTEXT_VISIBLE_H = CONTEXT_DIVIDER_Y - CONTEXT_BODY_TOP;
export const CONTEXT_SCENE_ROW_H = 48;
export const CONTEXT_SCENE_PAD_V = 8;
export const CONTEXT_SCENE_PAD_H = 12;
export const CONTEXT_SCENE_TITLE_SIZE = 13;
export const CONTEXT_SCENE_TITLE_LH = 20;
export const CONTEXT_SCENE_META_SIZE = 12;
export const CONTEXT_SCENE_META_LH = 18;

export const CTX_HEAD_INNER_PT = 12;
export const CTX_HEAD_INNER_PX = 16;
export const CTX_DETAIL_TITLE_SIZE = 16;
export const CTX_DETAIL_TITLE_LH = 24;
export const CTX_DETAIL_META_SIZE = 12;
export const CTX_DETAIL_META_LH = 18;
/** 内卡头总高：上下 12 + 标题行 24 + 底部 0.5 发丝线。 */
export const CTX_DETAIL_HEAD_H = 48.5;
export const CTX_SEG_BAR_MT = 12;
export const CTX_SEG_BAR_MX = 16;
export const CTX_SEG_BAR_H = 28;
export const CTX_SEG_GAP = 2;
export const CTX_SEG_RADIUS = 4;
export const CTX_SEG_PAD_H = 4;
export const CTX_SEG_FONT = 13;
export const CTX_SEG_RING = 2;
/** 胶囊可用宽：内卡宽减 0.5px 边框与左右 16 内距。 */
export const CTX_SEG_BAR_W = CONTEXT_RIGHT_W - 1 - CTX_SEG_BAR_MX * 2;

export const CTX_ZONE_PAD = 16;
export const CTX_ZONE_GAP = 8;
export const CTX_LABEL_SIZE = 13;
export const CTX_LABEL_LH = 18;
export const CTX_BODY_FONT = 13;
export const CTX_BODY_LH = 20;
/** 我的版本固定在右内卡底部、完整露在底部分隔线上方，保证所有操作按钮可点。 */
export const CTX_MINE_H = 190;
export const CTX_MINE_PAD = 12;
export const CTX_MINE_GAP = 6;
export const CTX_MINE_HEAD_H = 28;
export const CTX_MINE_HEAD_PAD_V = 4;
export const CONTEXT_SMALL_BUTTON_HEIGHT = 24;
export const CONTEXT_SMALL_BUTTON_PADDING_X = 10;
export const CONTEXT_SMALL_BUTTON_FONT_SIZE = 12;
export const CTX_VERSION_ROW_H = 56;
export const CTX_VERSION_LIST_W = 252;
export const CTX_VERSION_TITLE_SIZE = 13;
export const CTX_VERSION_TITLE_LH = 20;
export const CTX_VERSION_TIME_SIZE = 12;
export const CTX_VERSION_TIME_LH = 18;

/** 胶囊低饱和色组：与原版 styles.js 的 --st-seg-0..7 完全一致。 */
export const SEG_PALETTE = [
  "#6f7f95",
  "#8f7552",
  "#5f7f68",
  "#7f6278",
  "#54727f",
  "#7f7956",
  "#726394",
  "#8f6565",
];

/** 与原版 context.js 的 toneOf 同一哈希：按字符码累加对 7 取模再加 1，得到 1..7。 */
export const segTone = (key: string): number => {
  let sum = 0;
  for (const ch of key) sum = (sum + ch.charCodeAt(0)) % 7;
  return sum + 1;
};

/** 右侧抽屉自画头部高度（抽屉正文顶在 y=68，头部占 68..128）。 */
export const DRAWER_HEAD_H = 60;

const DARK_LOCAL: Record<string, string> = {
  DIALOG_BG,
  DIALOG_BACKDROP,
  DIALOG_DIVIDER,
  HAIRLINE,
  INK_PRIMARY,
  INK_SECONDARY,
  INK_TERTIARY,
  ACCENT,
  ROW_ACTIVE_BG,
  INNER_CARD_BG,
  INNER_CARD_EDGE,
  NOTES_INPUT_BG,
  NOTES_PLACEHOLDER,
  NOTES_DISABLED_BG,
  NOTES_DISABLED_INK,
};
registerPaletteUpdater((mode: UiPaletteMode): void => {
  if (mode === "light") {
    DIALOG_BG = "#ffffff";
    DIALOG_BACKDROP = "rgba(26,23,24,0.22)";
    DIALOG_DIVIDER = "#e5e5e5";
    HAIRLINE = "rgba(26,23,24,0.08)";
    INK_PRIMARY = "#1a1718";
    INK_SECONDARY = "#373737";
    INK_TERTIARY = "#7a7a7a";
    ACCENT = "#c3272b";
    ROW_ACTIVE_BG = "rgba(195,39,43,0.12)";
    INNER_CARD_BG = "#ffffff";
    NOTES_INPUT_BG = "#f3f2f3";
    INNER_CARD_EDGE = "#e5e5e5";
    NOTES_PLACEHOLDER = "#7a7a7a";
    NOTES_DISABLED_BG = "rgba(26,23,24,0.06)";
    NOTES_DISABLED_INK = "rgba(26,23,24,0.38)";
  } else {
    DIALOG_BG = DARK_LOCAL.DIALOG_BG;
    DIALOG_BACKDROP = DARK_LOCAL.DIALOG_BACKDROP;
    DIALOG_DIVIDER = DARK_LOCAL.DIALOG_DIVIDER;
    HAIRLINE = DARK_LOCAL.HAIRLINE;
    INK_PRIMARY = DARK_LOCAL.INK_PRIMARY;
    INK_SECONDARY = DARK_LOCAL.INK_SECONDARY;
    INK_TERTIARY = DARK_LOCAL.INK_TERTIARY;
    ACCENT = DARK_LOCAL.ACCENT;
    ROW_ACTIVE_BG = DARK_LOCAL.ROW_ACTIVE_BG;
    INNER_CARD_BG = DARK_LOCAL.INNER_CARD_BG;
    NOTES_INPUT_BG = DARK_LOCAL.NOTES_INPUT_BG;
    INNER_CARD_EDGE = DARK_LOCAL.INNER_CARD_EDGE;
    NOTES_PLACEHOLDER = DARK_LOCAL.NOTES_PLACEHOLDER;
    NOTES_DISABLED_BG = DARK_LOCAL.NOTES_DISABLED_BG;
    NOTES_DISABLED_INK = DARK_LOCAL.NOTES_DISABLED_INK;
  }
});
