/**
 * 跨页面共用的视觉与动效令牌：数值全部来自原版生产 Electron 实测
 * （src/client/shared/scale-tokens.js、styles.js、theme-tokens.js 与 1280×860 探针计算样式）。
 * 页面与组件里不在两处重复写同一个视觉量：新增通用颜色、间距、圆角、时长一律先在这里取名。
 */
import { titleBar } from "nsh/desktop";
import type { BoxShadowLayer, StyleProp, ViewStyle, TextStyle } from "nsh";

// ---- 固定灰度阶梯（所有灰度只能落在这九档上，不再新增散值） ----
/** 0：主面板/主背景纯黑。 */
export let GRAY_0 = "#000000";
/** 1：最深的次级底。 */
export let GRAY_1 = "#0b0b0c";
/** 2：卡面与列表表面。 */
export let GRAY_2 = "#171719";
/** 3：侧边面板/内卡面。 */
export let GRAY_3 = "#1c1c1e";
/** 4：输入与次级填充。 */
export let GRAY_4 = "#232324";
/** 5：弹层/悬停表面。 */
export let GRAY_5 = "#2b2b2d";
/** 6：按下填充。 */
export let GRAY_6 = "#363637";
/** 7：选中填充。 */
export let GRAY_7 = "#3f3f40";
/** 8：选中悬停填充。 */
export let GRAY_8 = "#4a4a4c";

// ---- 底色与表面 ----
/** 主面板与页面底：纯黑 GRAY_0。 */
export let BG_PAGE = GRAY_0;
/** 卡面/列表行表面。 */
export let SURFACE = GRAY_2;
/** 抽屉/侧边面板底。 */
export let SURFACE_PANEL = GRAY_3;
/** 弹窗与下拉浮层底。 */
export let SURFACE_POPOVER = GRAY_5;
/** 输入框/次级控件填充。 */
export let SURFACE_HIGH = GRAY_4;
/** 下拉触发器与次级填充钮。 */
export let FILL_CONTAINER = GRAY_5;

// ---- 交互填充 ----
/** 悬停填充。 */
export let FILL_HOVER = GRAY_5;
/** 按下填充。 */
export let FILL_ACTIVE = GRAY_6;
/** 选中填充。 */
export let FILL_SELECTED = GRAY_7;
/** 选中项在悬停时提亮一档。 */
export let FILL_SELECTED_HOVER = GRAY_8;
/** 展开后的胶囊内部背景：比纯黑主面板抬亮的固定灰度。 */
export let CAPSULE_EXPANDED_BG = GRAY_4;

// ---- 分段控件 ----
export let SEG_TRACK_BG = GRAY_2;
export let SEG_THUMB_BG = GRAY_7;

// ---- 墨色（文字） ----
export let INK_PRIMARY = "#ffffff";
export let INK_SECONDARY = "#ffffff";
/** 唯一允许非纯白的文字色：二级注释、提示、占位、空态说明与元数据。 */
export let INK_TERTIARY = "#8e8e93";
export let INK_DIMMED = "#7d7d82";
/** 禁用文字：墨白 38%（Material 禁用标签实测）。 */
export let INK_DISABLED = "rgba(242,242,243,0.38)";

// ---- 朱红与状态色 ----
export let ACCENT = "#c3272b";
/** 填充钮悬停：8% 亮墨叠在朱红上（实测 --md-filled-button-hover-state-layer-opacity 0.08）。 */
export let ACCENT_HOVER = "#c7373b";
/** 填充钮按下：12% 亮墨叠在朱红上（实测 0.12）。 */
export let ACCENT_ACTIVE = "#c93f43";
/** 填充钮禁用底：墨白 12%。 */
export let FILL_DISABLED = "rgba(242,242,243,0.12)";
/** 输入框禁用底。 */
export let INPUT_DISABLED_BG = "rgba(242,242,243,0.06)";
export let ERROR = "#ff6b6b";
export let WARN = "#f5b942";
export let POSITIVE = "#22c55e";
/** 危险菜单项悬停字色（深底红字反白）。 */
export let ERROR_INK = "#ff6b6b";
export let ON_ACCENT = "#ffffff";

// ---- 边线与分隔 ----
export const HAIRLINE_W = 0.5;
/** --st-border-l2 #ffffff14。 */
export let BORDER_HAIR = "#ffffff14";
/** --st-border-l3 / --st-border-edge #ffffff1f（顶栏底线、书卡底栏顶线）。 */
export let BORDER_EDGE = "#ffffff1f";
/** --st-ink-edge（14% 墨白，卡片与输入框边）。 */
export let BORDER_INK = "rgba(242,242,243,0.14)";
/** 弹窗底部分隔线（原版 --st-ink-outline，实测 rgb(74,74,74)）。 */
export let BORDER_DIVIDER = "#4a4a4a";
/** 浮层/提示描边（白 16%）。 */
export let BORDER_POPOVER = "rgba(255,255,255,0.16)";
/** 朱红低透明底（标签/提示）。 */
export let ACCENT_TINT = "rgba(195,39,43,0.14)";
/** 朱红中透明底（录制态）。 */
export let ACCENT_TINT_STRONG = "rgba(195,39,43,0.22)";
/** 浮层中的浅色标签底。 */
export let TAG_BG = "rgba(255,255,255,0.12)";
/** 画布浮层底。 */
export let CANVAS_POPOVER_BG = "rgba(23,23,25,0.96)";
/** 画布铭牌底。 */
export let CANVAS_PLATE_BG = "rgba(25,19,18,0.92)";
/** 聚焦描边 --st-focus-ink（墨白 45%）。 */
export let FOCUS_INK = "rgba(242,242,243,0.45)";
/** 聚焦外圈宽度 --st-focus-ring-width（2px，不加 border 宽避免位移）。 */
export const FOCUS_RING_W = 2;

// ---- 控件高度刻度（--st-btn-height-* / --st-kbd-h） ----
export const BUTTON_HEIGHT_XL = 32;
export const BUTTON_HEIGHT_LG = 28;
export const BUTTON_HEIGHT_MD = 28;
export const BUTTON_HEIGHT_SM = 22;
export const KBD_H = 24;
export const KBD_MIN_W = 32;
export const MONOSPACE_FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

// ---- 全局统一柔和阴影配方：负扩散柔边 + 大模糊低不透明度，避免硬接触黑影 ----
export function cardRestShadow(): BoxShadowLayer[] {
  if (isLightPalette()) {
    return [
      { x: 0, y: 2, blur: 10, spread: -2, color: "rgba(26,23,24,0.06)" },
      { x: 0, y: 10, blur: 28, spread: -6, color: "rgba(26,25,24,0.07)" },
    ];
  }
  return [
    { x: 0, y: 3, blur: 12, spread: -3, color: "rgba(0,0,0,0.24)" },
    { x: 0, y: 12, blur: 32, spread: -8, color: "rgba(0,0,0,0.22)" },
  ];
}

export function cardLiftSoftShadow(): BoxShadowLayer[] {
  if (isLightPalette()) {
    return [
      { x: 0, y: 4, blur: 14, spread: -2, color: "rgba(26,23,24,0.08)" },
      { x: 0, y: 16, blur: 36, spread: -8, color: "rgba(26,23,24,0.10)" },
    ];
  }
  return [
    { x: 0, y: 4, blur: 14, spread: -3, color: "rgba(0,0,0,0.26)" },
    { x: 0, y: 16, blur: 38, spread: -8, color: "rgba(0,0,0,0.24)" },
  ];
}

export const SHADOW_CARD: BoxShadowLayer[] = [
  { x: 0, y: 2, blur: 10, spread: -2, color: "rgba(0,0,0,0.10)" },
  { x: 0, y: 10, blur: 28, spread: -6, color: "rgba(0,0,0,0.10)" },
];
export const SHADOW_CARD_LIFT: BoxShadowLayer[] = [
  { x: 0, y: 4, blur: 14, spread: -2, color: "rgba(0,0,0,0.14)" },
  { x: 0, y: 16, blur: 36, spread: -8, color: "rgba(0,0,0,0.14)" },
];
export const SHADOW_MENU: BoxShadowLayer[] = [
  { x: 0, y: 0, blur: 0, spread: 0.5, color: "rgba(255,255,255,0.16)" },
  { x: 0, y: 12, blur: 32, spread: 0, color: "rgba(0,0,0,0.45)" },
];
export const SHADOW_DIALOG: BoxShadowLayer[] = [
  { x: 0, y: 0, blur: 0, spread: 0.5, color: "rgba(255,255,255,0.14)" },
  { x: 0, y: 12, blur: 32, spread: 0, color: "rgba(0,0,0,0.5)" },
];
/** 右侧抽屉阴影：向左投，带亮基外圈（--st-sheet-shadow 同源）。 */
export const SHADOW_DRAWER_RIGHT: BoxShadowLayer[] = [
  { x: 0, y: 0, blur: 0, spread: 1, color: "rgba(255,255,255,0.16)" },
  { x: -6, y: 0, blur: 24, spread: 0, color: "rgba(255,255,255,0.05)" },
  { x: -12, y: 0, blur: 32, spread: 0, color: "rgba(0,0,0,0.2)" },
];

// ---- 字号与行高 ----
export const FONT_SM = 12;
export const LH_SM = 18;
export const FONT_MD = 13;
export const LH_MD = 20;
export const LH_MD_LOOSE = 20.8;
export const FONT_LG = 16;
export const LH_LG = 24;
export const FONT_XL = 24;
export const LH_XL = 32;
export const FONT_TITLEBAR_LABEL = 12;

// 系统统一字阶（全应用只用这五级；不要新增 14/15/18/20 等零散字号）
export const LABEL_FONT = FONT_MD;
export const LABEL_LH = LH_SM;
export const LABEL_WEIGHT = 400;
export const BRAND_TITLE_FONT = 32;
export const BRAND_TITLE_LH = 40;
export const BRAND_TITLE_WEIGHT = 400;
export const SECTION_TITLE_FONT = FONT_LG;
export const SECTION_TITLE_LH = LH_LG;
export const SECTION_TITLE_WEIGHT = 400;
export const PAGE_TITLE_FONT = FONT_XL;
export const PAGE_TITLE_LH = LH_XL;
export const PAGE_TITLE_WEIGHT = 400;

// ---- 圆角 ----
export const RADIUS_XS = 4;
export const RADIUS_SM = 8;
export const RADIUS_MD = 12;
export const RADIUS_LG = 16;
export const RADIUS_PANEL = 28;
/** 胶囊圆角。 */
export const RADIUS_PILL = 999;

// ---- 间距刻度（2 / 4 / 8 / 12 / 16 / 24 / 28） ----
export const SPACE_1 = 2;
export const SPACE_2 = 4;
export const SPACE_3 = 8;
export const SPACE_4 = 12;
export const SPACE_5 = 16;
export const SPACE_6 = 24;
export const GUTTER = 28;

// ---- 动效 ----
export const EASE_STANDARD = "cubic-bezier(0.2, 0, 0, 1)";
export const EASE_DECELERATE = "cubic-bezier(0, 0, 0, 1)";
export const DURATION_FAST = 100;
export const DURATION_STATE = 100;
export const DURATION_QUICK = 150;
export const DURATION_OPEN = 200;
export const DURATION_CLOSE = 150;
/** 主窗口与设置窗口侧栏展开/收起的宽度缓动（见 sidebar-motion.ts）。 */
export const SIDEBAR_SLIDE_MS = 220;
/** 原版 --st-ease-emphasized-decelerate（卡片上抬、表面展开用）。 */
export const EASE_DECELERATE_SOFT = "cubic-bezier(0.05, 0.7, 0.1, 1)";

/** 普通按钮/行的状态过渡（原版 --st-motion-state：100ms cubic-bezier(0.2,0,0,1)，只过渡颜色/底色/描边/阴影/透明度，不含 transform）。 */
export const STATE_TRANSITION: ViewStyle = {
  transitionProperty: "background-color, border-color, color, box-shadow, opacity",
  transitionDuration: DURATION_STATE,
  transitionTimingFunction: EASE_STANDARD,
};

/** 书卡悬停过渡（原版 --st-card-motion：box-shadow/border-color 100ms standard，transform 150ms emphasized-decelerate）。 */
export const CARD_TRANSITION: ViewStyle = {
  transitionProperty: "box-shadow, border-color, transform",
  transitionDuration: DURATION_QUICK,
  transitionTimingFunction: EASE_DECELERATE_SOFT,
};

export const POINTER_STYLE: ViewStyle = {
  cursor: "pointer",
};

// ---- 窗口红绿灯让位与抽屉/弹窗公共几何 ----
export const TITLEBAR_CLEARANCE = 100;
export const TRAFFIC_LIGHT_ZONE_W = 86;
/** 原版 .st-titlebar 的左内距：max(16, 红绿灯让位 + 8)。 */
export function leadingPad(): number {
  // 原版独立窗口恒让位 108px（--dsh-frame-leading-clearance:100px + 8）；titleBar().left 在无头下可能为 0，兜底按 100 处理，避免压住交通灯。
  const clearance = titleBar().left > 0 ? titleBar().left : TITLEBAR_CLEARANCE;
  return Math.max(SPACE_5, clearance + SPACE_3);
}
/** 欢迎页返回钮与正文的边距：max(clamp(28, 6vw, 96), 红绿灯让位 + 8)，1280 下 6vw = 76.8。 */
export function welcomeGutter(): number {
  const clearance = titleBar().left > 0 ? titleBar().left : TITLEBAR_CLEARANCE;
  return Math.max(76.8, clearance + SPACE_3);
}

export let DIALOG_BG = SURFACE_POPOVER;
export let DIALOG_BACKDROP = "rgba(0,0,0,0.4)";
export const DIALOG_RADIUS = RADIUS_PANEL;
export const DIALOG_PAD_X = SPACE_6;
export const DIALOG_HEAD_H = 76;

// ---- 欢迎页与画布点阵（原版 welcome.css.js / library.css.js / glyph-field.css.js / styles.js:98-135） ----
/** 画布网格步长 --st-canvas-grid:24px，格点在 (12, 12) + 24k。 */
export const CANVAS_GRID = 24;
/** 底层暗点色 --st-canvas-dot（墨白 14%）。 */
export let CANVAS_DOT_COLOR = "rgba(242,242,243,0.14)";
/** 鼠标周围提亮色 --st-canvas-dot-bright（墨白 45%）。 */
export let CANVAS_DOT_BRIGHT = "rgba(242,242,243,0.45)";
/** 提亮半径 --st-canvas-glow:160px。 */
export const CANVAS_GLOW_RADIUS = 160;
/** 提亮圆点半径 --st-canvas-dot-size:1px（直径 2）。 */
export const CANVAS_DOT_RADIUS = 1;

/** 汉字点亮半径 --st-glyph-radius:130px。 */
export const GLYPH_RADIUS = 130;
/** 汉字字号 --st-glyph-size:17px，行高 --st-tight-leading:1。 */
export const GLYPH_SIZE = 17;
export const GLYPH_LINE_HEIGHT = 17;
/** 3D 透视 --st-glyph-perspective:120px。 */
export const GLYPH_PERSPECTIVE = 120;
/** 翻转时长 --st-glyph-flip:380ms。 */
export const GLYPH_FLIP_MS = 380;
/** 内容区模糊 --st-glyph-blur:4px 与内容外扩 --st-glyph-content-pad:6px。 */
export const GLYPH_BLUR = 4;
export const GLYPH_CONTENT_PAD = 6;
/** 池容量 --st-glyph 固定 220 槽位（glyph-field.js SLOT_COUNT）。 */
export const GLYPH_SLOT_COUNT = 220;
/** 三档墨色（color-mix 实测等价 rgba）：次要墨 45%、主墨 26%、朱红 35%。 */
export let GLYPH_INK = "rgba(142,142,147,0.45)";
export let GLYPH_INK_PRIMARY = "rgba(242,242,243,0.26)";
export let GLYPH_INK_ACCENT = "rgba(195,39,43,0.35)";
/** 汉字投影 --st-glyph-depth（墨白 18%）与偏移。 */
export let GLYPH_DEPTH = "rgba(242,242,243,0.18)";
export const GLYPH_DEPTH_Y = 1;
/** 汉字层 z 序 --st-glyph-z:1、主内容 z 序 --st-welcome-main-z:2、返回钮 z 序 --st-welcome-back-z:3。 */
export const GLYPH_Z = 1;
export const WELCOME_MAIN_Z = 2;
export const WELCOME_BACK_Z = 3;

/** 欢迎页版心 --st-welcome-measure:780px 与两侧留白 clamp(28px,6vw,96px)。 */
export const WELCOME_MEASURE = 780;
export const WELCOME_GUTTER_MIN = 28;
export const WELCOME_GUTTER_VW = 0.06;
export const WELCOME_GUTTER_MAX = 96;
/** 欢迎页主标题字阶：8.4vw（夹在 56–118），行距 0.9，字距 -0.035em（1280 下 107.52 / 96.768 / -3.7632）。 */
export const WELCOME_TITLE_MIN = 56;
export const WELCOME_TITLE_VW = 0.084;
export const WELCOME_TITLE_MAX = 76;
export const WELCOME_TITLE_LEADING = 0.9;
export const WELCOME_TITLE_TRACKING = -0.035;
/** 拉丁名字阶：clamp(34px,4vw,48px)，行距 1.15，字距 0.045em，左缩进 0.08em。 */
export const WELCOME_LATIN_MIN = 34;
export const WELCOME_LATIN_VW = 0.04;
export const WELCOME_LATIN_MAX = 48;
export const WELCOME_LATIN_LEADING = 1.15;
export const WELCOME_LATIN_TRACKING = 0.045;
export const WELCOME_LATIN_NUDGE = 0.08;
/** 导语字阶：clamp(18px,2.2vw,24px)，行距 --st-line-height-reading:1.65。 */
export const WELCOME_LEDE_MIN = 18;
export const WELCOME_LEDE_VW = 0.022;
export const WELCOME_LEDE_MAX = 24;
export const WELCOME_LEDE_LEADING = 1.65;

/** 红楔（原版 .st-welcome::after 尺寸比例与透明度；几何走 WELCOME_WEDGE_URI）。 */
export const WELCOME_WEDGE_W = 0.38;
export const WELCOME_WEDGE_H = 0.54;
export const WELCOME_WEDGE_ALPHA = 0.55;

/** 流光圆环按钮（--st-flow-border-w:1px、--st-flow-duration:4.5s；中段色为 color-mix(accent 38%, #fff)）。 */
export const FLOW_RING_BUTTON_HEIGHT = 40;
export const FLOW_RING_BORDER_W = 1;
export const FLOW_RING_DURATION = 4500;
export let FLOW_RING_MID = "#e8adad";
/** 流光环旋转层外接圆直径：需大于胶囊按钮对角线（76×40 对角约 81），取 160 保证任意角度覆盖整个胶囊。 */
export const FLOW_RING_ROTATOR_SIZE = 160;
export const DIALOG_HEAD_PT = SPACE_6;
export const DIALOG_HEAD_PB = SPACE_5;
export const DIALOG_TITLE_SIZE = FONT_XL;
export const DIALOG_TITLE_LH = LH_XL;
export const DIALOG_TITLE_WEIGHT = PAGE_TITLE_WEIGHT;
export const DIALOG_ACTION_PB = SPACE_6;
export const DIALOG_ACTION_PT = SPACE_3;

export const DRAWER_W = 400;
export const DRAWER_TOP = 68;
/** 贴边抽屉进出场位移（原版 fd-drawer-slide-in/out 的 28px；左右两侧共用）。 */
export const DRAWER_SLIDE_OFFSET = 28;
/** 贴边抽屉入场时长（原版 --fd-motion-open 默认 240ms）。 */
export const DRAWER_MOTION_OPEN_MS = 240;
/** 贴边抽屉退场时长（原版 useClosingAnimation / slide-out 默认 140ms）。 */
export const DRAWER_MOTION_CLOSE_MS = 140;
export const DRAWER_HEAD_H = 60;
export const DRAWER_TITLE_SIZE = SECTION_TITLE_FONT;
export const DRAWER_TITLE_LH = SECTION_TITLE_LH;

// ---- 四角十字虚线框按钮（调查板顶栏钮：截图里的 Plus 按钮样式，颜色取主题 ACCENT） ----
/** 紧凑高度：比 12/18 文字行高多 3px 上下留白（含 1px 描边），与相邻顶栏文字处于同一视觉高度。 */
export const PLUS_FRAME_HEIGHT = 24;
export const PLUS_FRAME_PAD_X = 8;
export const PLUS_FRAME_RADIUS = 2;
export const PLUS_FRAME_BORDER_W = 1;
export const PLUS_FRAME_MARK_SIZE = 4;
export const PLUS_FRAME_MARK_STROKE = 1;

export const MENU_ITEM_H = 26;
export const MENU_ITEM_PAD_X = SPACE_3;
export const MENU_MIN_W = 120;

export const TYPE_BUTTON_STYLE = (props: { fontSize: number; lineHeight: number; fontWeight?: number; color?: string }): StyleProp<TextStyle> => ({
  fontSize: props.fontSize,
  lineHeight: props.lineHeight,
  fontWeight: props.fontWeight ?? 400,
  color: props.color ?? INK_PRIMARY,
}) as TextStyle;

// ---- 底部问答 dock（原版 composer.css.js / frame.css.js / scan.css.js / styles.js，804 实测核对） ----
/** dock 底面 --st-specific-input-major = #2c2c2e（与 SURFACE_POPOVER 同值，独立命名防止与弹窗底混用漂移）。 */
export let DOCK_BG = GRAY_5;
/** 与系统组面板 radius-lg 一致的 16px 圆角（替代原先偏胶囊的 28px）。 */
export const DOCK_RADIUS = 16;
/** 外壳 marginBottom 4、padding 16/16/12；普通态 gap 12，chat/composer 态 gap 8。 */
export const DOCK_MARGIN_BOTTOM = 4;
export const DOCK_PAD_TOP = 16;
export const DOCK_PAD_X = 16;
export const DOCK_PAD_BOTTOM = 12;
export const DOCK_GAP = 12;
export const DOCK_CHAT_GAP = 8;
export const DOCK_SLOT_PT = 16;
/** 顶边朱红渐变细线：左右内缩 24、高 0.5、opacity 0.55。 */
export const DOCK_TOP_LINE_INSET = 24;
export const DOCK_TOP_LINE_H = 0.5;
export const DOCK_TOP_LINE_ALPHA = 0.55;
/** 入场动画 st-dock-in 0.18s ease-in-out 纯透明淡入。 */
export const DOCK_ENTER_MS = 180;
const SHADOW_DOCK_DARK: BoxShadowLayer[] = [
  { x: 0, y: 0, blur: 0, spread: 0.5, color: "rgba(255,255,255,0.12)" },
  { x: 0, y: 4, blur: 16, spread: 0, color: "rgba(0,0,0,0.28)" },
  { x: 0, y: 0, blur: 24, spread: 0, color: "rgba(0,0,0,0.3)" },
];
export let SHADOW_DOCK: BoxShadowLayer[] = SHADOW_DOCK_DARK;
const SHADOW_DOCK_LIGHT: BoxShadowLayer[] = [
  { x: 0, y: 2, blur: 8, spread: -2, color: "rgba(26,23,24,0.06)" },
  { x: 0, y: 8, blur: 22, spread: -6, color: "rgba(26,23,24,0.05)" },
];

/** 聊天输入框：16/24、padding 0、透明底、最大高度 336、不画聚焦环。 */
export const CHAT_INPUT_FONT = 16;
export const CHAT_INPUT_LH = 24;
export const CHAT_INPUT_MAX_H = 336;
export const CHAT_STACK_GAP = 10;

/** 模型胶囊 .st-seat-trigger：高 28、padding 0 4 0 8、圆角 8、字号 13/20 字重 400 色 #b8b8bd。 */
export const SEAT_TRIGGER_H = 24;
export const SEAT_TRIGGER_PAD_L = 6;
export const SEAT_TRIGGER_PAD_R = 2;
export const SEAT_TRIGGER_FONT = 13;
export const SEAT_TRIGGER_LH = 20;
export const SEAT_MENU_MIN_W = 240;
export const SEAT_MENU_MAX_W = 420;
export const SEAT_MENU_PAD = 4;
export const SEAT_MENU_RADIUS = 12;
/** 菜单底 --st-surface-high 实测近 #2c2c2e 混深底（json color-mix 0.136≈#232324，dark 下 fd popover 底用 #2c2c2e）。 */
export let SEAT_MENU_BG = GRAY_5;
export const SHADOW_SEAT_MENU: BoxShadowLayer[] = [
  { x: 0, y: 0, blur: 0, spread: 0.5, color: "rgba(255,255,255,0.12)" },
  { x: 0, y: 12, blur: 28, spread: 0, color: "rgba(0,0,0,0.45)" },
];

/** 发送钮 .st-chat-send：804 实测 36×36 正圆（x=944, y=722），朱红底，16×16 上箭头，disabled opacity .4，hover 朱红混黑 86%。 */
export const SEND_SIZE = 28;
export let SEND_HOVER_BG = "#a8252a";
export let SEND_ACTIVE_BG = "#962024";
export const SEND_ICON_SIZE = 16;
export const SEND_DISABLED_ALPHA = 0.4;

/** 发丝线 .st-hairline：min-height 22、宽 idle/kept 33.33% working 100%，线长高过渡 260ms ease-in-out，working 呼吸 0.9s 0.82↔1。 */
export const HAIRLINE_ROW_H = 22;
/** 发丝线思考行内行高与左右内边距：统一提示行复用同一坐标，提示与「正在想」落在同一位置。 */
export const NOTICE_LINE_H = 18;
export const NOTICE_TEXT_LH = 18;
export const NOTICE_LINE_PAD_X = 16;
export const HAIRLINE_REST_W = 0.3333;
export const HAIRLINE_GROW_MS = 260;
export const HAIRLINE_BREATHE_MS = 900;

/** thinking 行：spinner 12×12 边 1.5 accent 40% 弧顶色 accent 1s 一圈；四句 7.2s 轮换位移 3px。 */
export const THINKING_SPINNER_SIZE = 12;
export const THINKING_SPINNER_BORDER = 1.5;
export const THINKING_SPIN_MS = 1000;
export const THINKING_CYCLE_MS = 7200;
export const THINKING_SHIFT = 3;

/** 提案盒（AiDock / SteerBox）：动作钮 13/20 padding 4/12 圆角 8；primary 字色 accent 500；quiet marginLeft auto；键帽 24 高 12/18。 */
export const DOCK_ACT_H = 24;
export const DOCK_ACT_PAD_X = 8;
export const DOCK_ACT_PAD_Y = 2;
export const DOCK_ACT_FONT = 13;
export const DOCK_ACT_LH = 20;
export let DOCK_QUIET_INK = INK_PRIMARY;
export let DOCK_DIFF_DEL_BG = "rgba(255,107,107,0.22)";
export let DOCK_DIFF_ADD_BG = "rgba(16,52,30,1)";
export let DOCK_DIFF_DEL_INK = "#ff6b6b";
export let DOCK_DIFF_ADD_INK = "#4ade80";
export const DOCK_CTX_OPACITY = 0.34;
export const DOCK_CTX_CHARS = 4;
export const STEER_CHEVRON_MS = 120;

/** 目录树叶子圆点色：原版 --st-border-strong（即 --st-border-l4 = #ffffff29），不是文字墨色。 */
export let RAIL_DOT_INK = "#ffffff29";
/** 左侧目录抽屉（fd-drawer side=left）实测三层投影：1px 亮描边 + 白基环境晕 + 向下 12px 黑投影（区别于右抽屉 SHADOW_DRAWER_RIGHT）。 */
export const SHADOW_RAIL_LEFT: BoxShadowLayer[] = [
  { x: 0, y: 0, blur: 0, spread: 1, color: "rgba(255,255,255,0.16)" },
  { x: 0, y: 0, blur: 24, spread: 0, color: "rgba(255,255,255,0.05)" },
  { x: 0, y: 12, blur: 32, spread: 0, color: "rgba(0,0,0,0.2)" },
];

// ---- 顶栏 .st-titlebar（804 实测 x=0 y=8 w=1280 h=64.5，padding 16px 12px 8px 108px，margin 8px 0 16px） ----
export const TOPBAR_H = 72.5;
export const TOPBAR_MARGIN_TOP = 8;
export const TOPBAR_MARGIN_BOTTOM = 16;
export const TOPBAR_PAD_TOP = 16;
export const TOPBAR_PAD_BOTTOM = 8;
export const TOPBAR_PAD_RIGHT = 12;
export const TOPBAR_GAP = 8;
export const TOPBAR_TITLE_MR = 8;
export const TOPBAR_TITLE_FONT = 24;
export const TOPBAR_TITLE_LH = 32;

/** 写作页主区顶（顶栏占位结束）：marginTop 8 + 顶栏高 64.5 + marginBottom 16 = 88.5。 */
export const WRITE_MAIN_TOP = TOPBAR_MARGIN_TOP + TOPBAR_H + TOPBAR_MARGIN_BOTTOM;
/** 章头行（ChapterDesk 顶部 padding + 标题/按钮行高）；历史抽屉从它下缘展开，历史按钮才能再次点击收回。 */
export const CHAPTER_HEAD_PAD_TOP = 16;
export const CHAPTER_HEAD_H = 36;
export const CHAPTER_HEAD_BOTTOM = WRITE_MAIN_TOP + CHAPTER_HEAD_PAD_TOP + CHAPTER_HEAD_H;

// ---- 章头 .st-desk-head / .st-find / .st-count（804 实测：行 36 高 gap 12，润色/问答宿主 42 高 w82，历史 64×36） ----
/** 原版 .st-desk-head 的 flex gap 与 margin-bottom 均为 --fd-space-12 = 12。 */
export const DESK_HEAD_GAP = 12;
/** 原版 .st-desk-head 里 md-text-button 宿主高被压到 36 的按钮族里润色/问答实测宿主 42（y=101.5，上下各超 3）。 */
export const DESK_AI_BUTTON_HEIGHT = 28;
/** 顶栏带快捷键按钮：主标签/图标与快捷键文字的统一间距。 */
export const DESK_SHORTCUT_GAP = 6;
/** 键帽前纯文案的实测宽度（13px「润色」/「问答」宽 26，高 18）。 */
export const DESK_HEAD_LABEL_W = 26;
/** 原版 .st-find 的 gap 是 --fd-space-2 = 2px（注意 ui-tokens 的 SPACE_2 是 4，勿混用）。 */
export const DESK_FIND_GAP = 2;
/** 原版 --st-find-w:180px 与 --st-find-min-w:64px。 */
export const DESK_FIND_INPUT_W = 180;
export const DESK_FIND_INPUT_MIN_W = 64;
/** 原版查找框 input 实测 padding 0px 8px。 */
export const DESK_FIND_INPUT_PAD_X = 8;
/** 原版 .st-find-count 宽随文本、flex:none，常态空串仍占位一个 flex 项。 */
export const DESK_COUNT_PAD_X = 4;

// ---- 状态栏与模型浮卡（status.css.js + 804 实测） ----
export const STATUS_BAR_H = 30;
export const STATUS_BAR_PAD_X = 16;
export const STATUS_BAR_NOTICE_TOP = 6;
/** --fd-space-8 = 8，信息行内相邻项间距。 */
export const STATUS_RUN_GAP = 8;
/** 章名 .st-status-name 右侧与节号的间距（margin-right: 8px）。 */
export const STATUS_NAME_MR = 8;
/** 章名 .st-status-name 最大宽 34ch（NSH 按约 34 个汉字宽上限取 34*12，仅作上限）。 */
export const STATUS_NAME_MAX_W = 408;
/** .st-status-sep 的 opacity: .45（颜色仍取 --st-ink-tertiary）。 */
export const STATUS_SEP_OPACITY = 0.45;
/** .st-status-model 内距 0 4px、负外距 -4px、「模型」键与模型名间距 4px。 */
export const STATUS_MODEL_PAD_X = 4;
export const STATUS_MODEL_MARGIN_X = -4;
export const STATUS_KEY_MR = 4;
/** 保存落盘洗刷时长（原版 .st-status-flash 动画与 JS 移除 class 同为 1400ms）。 */
export const STATUS_FLASH_MS = 1400;
/** color-mix(in srgb, accent #c3272b 34%, transparent)。 */
export let STATUS_FLASH_BG = "rgba(195,39,43,0.34)";
/** 模型浮卡 .st-status-pop：bottom = 槽高 18 + 8 间距 = 26，min 240 / max 360，padding 12，行 gap 8，卡内纵向 gap 4。 */
export const STATUS_POP_BOTTOM = 26;
export const STATUS_POP_MIN_W = 240;
export const STATUS_POP_MAX_W = 360;
export const STATUS_POP_PAD = 12;
export const STATUS_POP_GAP = 4;
export const STATUS_POP_ROW_GAP = 8;
/** 原版 .st-status-pop 阴影：--st-shadow-lv3 三层外阴影 + inset 0 1px 0 0 --st-border-l2 (#ffffff14)。 */
export const SHADOW_STATUS_POP: BoxShadowLayer[] = [
  { x: 0, y: 0, blur: 1, spread: 0, color: "rgba(0,0,0,0.2)" },
  { x: 0, y: 0, blur: 4, spread: 0, color: "rgba(0,0,0,0.02)" },
  { x: 0, y: 12, blur: 32, spread: 0, color: "rgba(0,0,0,0.08)" },
  { x: 0, y: 1, blur: 0, spread: 0, color: "#ffffff14", inset: true },
];

// ---- 书架视觉补充（shelf.css.js + cards.css.js + 804 实测） ----
export const SHELF_PAGE_PAD_BOTTOM = 24;
export const SHELF_HEAD_PAD_TOP = 16;
export const SHELF_HEAD_PAD_BOTTOM = 8;
export const SHELF_HEAD_PAD_RIGHT = 12;
export const SHELF_HEAD_GAP = 8;
export const SHELF_HEAD_TITLE_FONT = PAGE_TITLE_FONT;
export const SHELF_HEAD_TITLE_LH = PAGE_TITLE_LH;
/** 书卡常态阴影 --st-card-shadow 804 实测：0.5px 6% 亮边 + 0 1px 2px 7% 亮晕。 */
export const SHELF_CARD_SHADOW: BoxShadowLayer[] = [
  { x: 0, y: 3, blur: 12, spread: -3, color: "rgba(0,0,0,0.12)" },
  { x: 0, y: 10, blur: 28, spread: -6, color: "rgba(0,0,0,0.12)" },
];
export const SHELF_CARD_SHADOW_LIFT: BoxShadowLayer[] = [
  { x: 0, y: 4, blur: 14, spread: -2, color: "rgba(0,0,0,0.14)" },
  { x: 0, y: 16, blur: 36, spread: -8, color: "rgba(0,0,0,0.14)" },
];
export const SHELF_HOVER_TRANSLATE = "translateY(-2px)";
export const SHELF_REST_TRANSLATE = "translateY(0px)";
export const SHELF_CARD_PAD_Y = 16;
export const SHELF_CARD_PAD_R = 12;
export const SHELF_TITLE_FONT = 16;
export const SHELF_TITLE_LH = 24;
export const SHELF_STAT_GAP = 4;
export const SHELF_FOOT_GAP = 16;
export const SHELF_SPINE_OPACITY = 0.55;
/** 菜单相对卡片右上角的 8px 内缩与 z 序（--st-shelf-z-menu:2，高于打开钮 0 与书脊/封面 1）。 */
export const SHELF_MENU_INSET = 8;
export const SHELF_MENU_Z = 3;
export const SHELF_OPEN_Z = 1;
export const SHELF_SPINE_Z = 2;
/** 「+ 新建一本书」展开时 2px 朱红 45% 外圈（outline 2px color-mix(accent 45%, transparent)）。 */
export const SHELF_NEW_OPEN_RING: BoxShadowLayer[] = [
  { x: 0, y: 0, blur: 0, spread: FOCUS_RING_W, color: "rgba(195,39,43,0.45)" },
];
export const SHELF_PLUS_FONT = 24;
export const SHELF_PLUS_LH = 24;
export const SHELF_NEW_GAP = 8;
export const SHELF_NEW_PAD = 16;
/** 内联重命名表单 .st-shelf-form 内距 16、纵向 gap 8、提示下距叠加 8（合计 16）、输入框 28 高 padding 4px 8px。 */
export const SHELF_FORM_PAD = 16;
export const SHELF_FORM_GAP = 8;
export const SHELF_FORM_HINT_MB = 8;
export const SHELF_FORM_INPUT_H = 28;
export const SHELF_FORM_INPUT_PAD_Y = 4;
export const SHELF_FORM_INPUT_PAD_X = 8;
export const SHELF_FORM_ROW_MT = 8;
export const SHELF_FORM_ROW_GAP = 8;
/** 删除确认 .st-check 行与提示的间距：label 行 gap 8，提示紧接 label 下方 gap 0。 */
export const SHELF_CHECK_GAP = 8;
export const SHELF_HINT_GAP = 0;

// ---- 调查板外壳与详情抽屉补充令牌（只追加） ----
/** 原版 --st-ease-emphasized-accelerate：退场加速曲线 cubic-bezier(0.3,0,0.8,0.15)。 */
export const EASE_EMPHASIZED_ACCELERATE = "cubic-bezier(0.3, 0, 0.8, 0.15)";
/** 原版 --st-duration-open（调查板外壳与实体详情页进场 200ms）。 */
export const DURATION_BOARD_OPEN = 200;
/** 原版 --st-duration-close / --st-page-exit（外壳与详情页退场 150ms）。 */
export const DURATION_BOARD_EXIT = 150;
/** 原版 --st-lift-sheet（调查板外壳进场起始上移量 -16px）。 */
export const BOARD_LIFT_SHEET = 16;
/** 调查板外壳阴影 --st-sheet-shadow：亮基外圈 + 亮基环境晕 + 落影。 */
export const SHADOW_MOSAIC_SHEET: BoxShadowLayer[] = [
  { x: 0, y: 0, blur: 0, spread: 1, color: "rgba(255,255,255,0.16)" },
  { x: 0, y: 0, blur: 24, spread: 0, color: "rgba(255,255,255,0.05)" },
  { x: 0, y: 6, blur: 16, spread: 0, color: "rgba(0,0,0,0.2)" },
];
/** 日间玻璃面板的浅色柔影：去掉深色模式用的白外圈光晕，保留柔落影（只改阴影色值不改布局尺寸）。 */
export const SHADOW_MOSAIC_SHEET_LIGHT: BoxShadowLayer[] = [
  { x: 0, y: 8, blur: 24, spread: -4, color: "rgba(26,23,24,0.08)" },
  { x: 0, y: 2, blur: 6, spread: 0, color: "rgba(26,23,24,0.04)" },
];

// ---- 玻璃分层动效令牌（adaption 签名曲线 cubic-bezier(0.22, 1, 0.36, 1)：透明度与位移分层时长） ----
export const EASE_GLASS_STANDARD = "cubic-bezier(0.22, 1, 0.36, 1)";
export const DURATION_GLASS_FADE = 220;
export const DURATION_GLASS_FLOAT = 300;
export const DURATION_GLASS_SHEET_EXIT = 180;
export const BOARD_GLASS_SCALE_FROM = 0.985;
export const BOARD_GLASS_EXIT_LIFT = -12;

// ---- 卡片悬停渐变边框（钢蓝 → 浅粉静态渐变细边，线宽固定不随悬停变化） ----
/** 夜间模式面板统一明确边框色（在黑底上清晰可辨，日间不使用）。 */
export const DARK_PANEL_BORDER = "rgba(242,242,243,0.34)";
/** 日间左侧栏工业图纸风：左缘窄斜向剖面线带与横向细分隔线（仅 isLightPalette 挂载，夜间不用）。 */
export const RAIL_BLUEPRINT_HATCH_W = 18;
export const RAIL_BLUEPRINT_SPEC_INK_LIGHT = "rgba(26,23,24,0.48)";
export const RAIL_BLUEPRINT_SPEC_FONT = 11;
export const RAIL_BLUEPRINT_HATCH_STEP = 7;

export const RAIL_BLUEPRINT_HATCH_TOP = 44;
export const RAIL_BLUEPRINT_PAPER_LIGHT = "rgba(26,23,24,0.03)";
export const RAIL_BLUEPRINT_HATCH_LINE_LIGHT = "rgba(26,23,24,0.17)";
export const RAIL_BLUEPRINT_RULE_LIGHT = "rgba(26,23,24,0.24)";
export const RAIL_BLUEPRINT_BEND_R = 8;
/** 独立原生窗口自带 12pt 连续曲率圆角遮罩，贴窗口最外缘的 1px 边框弧线会被裁掉外圈；内缩 2pt 并以 10pt 圆角同心绘制可完全避开。 */
export const DIALOG_WINDOW_BORDER_INSET = 2;
export const DIALOG_WINDOW_BORDER_RADIUS = 10;

/** 悬停渐变边框色：左端钢蓝 #648fb0 过渡到浅粉 #d29ab6（参考 flyingludens 蓝粉渐变），只改背景渐变不改线宽。 */
export function glassBorderStops(): [string, string, string] {
  return isLightPalette() ? ["#648fb0", "#a79dc0", "#d29ab6"] : ["#8fb1de", "#c2a6d2", "#e0a3bf"];
}

export function cardHoverBorderGradient(): string {
  const [s0, s1, s2] = glassBorderStops();
  return `linear-gradient(120deg, ${s0} 0%, ${s1} 50%, ${s2} 100%)`;
}

/** 悬停柔落影：只给干净的高度感，不叠彩色外晕环（彩色变化集中在边框本身）。 */
export function cardHoverShadow(): BoxShadowLayer[] {
  return cardLiftSoftShadow();
}
/** 实体详情页右缘投影 --st-panel-shadow-right：0.5px 亮基外圈 + 向左 20px 柔影。 */
export const SHADOW_PANEL_RIGHT: BoxShadowLayer[] = [
  { x: 0, y: 0, blur: 0, spread: 0.5, color: "rgba(242,242,243,0.08)" },
  { x: -6, y: 0, blur: 20, spread: 0, color: "rgba(0,0,0,0.28)" },
];
/** 墨色发丝分隔线 --st-ink-hair（墨白 8%，实测 rgba(242,242,243,0.08)）。 */
export let INK_HAIR = "rgba(242,242,243,0.08)";

// ---- 弹窗/抽屉对齐补充（原版 804 实测：medium 弹窗 60 高头、24/8 正文内距、48 高内嵌动作行） ----
/** 原版 medium 弹窗标题头高 60（padding 24px 24px 0，关闭钮 36×36 落在顶 24、内容区垂直居中）。 */
export const DIALOG_MEDIUM_HEAD_H = 60;
/** 原版 medium 弹窗 div.body 内距：24px 24px 8px。 */
export const DIALOG_BODY_PT = SPACE_6;
export const DIALOG_BODY_PB = SPACE_3;
/** 原版 .st-dialog-actions：放在 body 内部末尾，padding-top 8、无底部外内距，高 40+8=48。 */
export const DIALOG_INLINE_ACTIONS_H = 48;
/** 原版 fd-dialog 宽 620（medium）与 560（narrow），上下文弹窗宽 980，历史抽屉宽 720。 */
export const DIALOG_MEDIUM_W = 620;
export const DIALOG_NARROW_W = 560;
export const DIALOG_MAX_W = 980;
export const ANSWERS_DRAWER_W = 720;
/** 原版设置组间距 --fd-space-16 = 16，非首组顶发丝线 + 上内距 12。 */
export const SETTINGS_GROUP_GAP = SPACE_5;
/** 模型抽屉内设置列固定宽 340（抽屉宽 400 减左右 16 内距后留 12 余量，与原版一致）。 */
export const MODELS_SETTINGS_W = 340;
/** 模型抽屉类型行标签宽 52（「生图模型」四字宽），行高 32。 */
export const MODELS_TYPE_LABEL_W = 52;
export const MODELS_TYPE_ROW_H = 32;
/** 原版推理档位轴圆点直径 9，选中态朱红 22% 外晕。 */
export const EFFORT_DOT_SIZE = 9;
export const EFFORT_SELECTED_GLOW: BoxShadowLayer[] = [
  { x: 0, y: 0, blur: 0, spread: 3, color: "rgba(195,39,43,0.22)" },
  { x: 0, y: 0, blur: 0, spread: 0.5, color: ACCENT },
];
export const EFFORT_IDLE_RING: BoxShadowLayer[] = [
  { x: 0, y: 0, blur: 0, spread: 0.5, color: BORDER_INK },
];
/** 原版模型页保存提示停留 2200ms。 */
export const MODELS_FLASH_MS = 2200;
/** 服务商弹窗里已拉取模型 chip 列表的最大高度（原版 max-height:160px）。 */
export const MODELS_MODEL_LIST_MAX_H = 160;
/** 新建书衬线输入框：16/32 字阶，上下 8 内距 + 0.5 底线 = 48.5。 */
export const NEWBOOK_INPUT_H = 48.5;
export const NEWBOOK_INPUT_FONT = FONT_LG;
export const NEWBOOK_INPUT_LH = LH_XL;
export const NEWBOOK_INPUT_BORDER_FOCUS = 2;
/** 原版上下文弹窗内层容器高 min(68vh, 620)。 */
export const CTX_VH_RATIO = 0.68;
export const CTX_MAX_H = 620;
/** 原版随笔弹窗内层容器高 min(72vh, 348)。 */
export const NOTES_VH_RATIO = 0.72;
export const NOTES_FRAME_MAX_H = 348;
/** 原版导出弹窗两列网格：标签列宽 39（「保存为」三字 13px 实宽），列距 16，控件宽 425。 */
export const EXPORT_LABEL_W = 39;
export const EXPORT_CONTROL_W = 425;
export const EXPORT_INPUT_H = 35;
export let EXPORT_INPUT_BORDER = "rgba(138,138,138,0.6)";
/** 原版琥珀警示色 --st-state-warn-primary（导出弹窗 .st-dialog-error 用）。 */
export let EXPORT_ERROR_COLOR = WARN;
/** 原版推理档位光晕色与行内聚焦内圈发丝（随笔捕获框用 inset 0.5px）。 */
export const INPUT_INSET_FOCUS_SHADOW = [{ x: 0, y: 0, blur: 0, spread: 0.5, color: FOCUS_INK, inset: true }];
/** 原版链接与协议值色 --st-accent、关于行值 13/18、标签 12/18。 */
export let ABOUT_LINK_COLOR = INK_PRIMARY;
/** 原版上下文「我的版本」占右列 40%，其内版本列表再占 40%。 */
export const CTX_MINE_FLEX_BASIS = "40%";
export const CTX_MINE_LIST_W_PCT = "40%";
/** 原版上下文分区顶发丝线色 --st-ink-hair。 */
export let CTX_ZONE_EDGE = BORDER_HAIR;

/** 原版 UI 字体栈（Electron 实测 getComputedStyle(body).fontFamily 原样）：拉丁优先 Roboto，中文回落苹方。 */
export const UI_FONT = 'Roboto, "Roboto Flex", -apple-system, "system-ui", "PingFang SC", "Microsoft YaHei", sans-serif';

// ---- 工作区多级标题层级字号与颜色（字号取既有字阶令牌，颜色取既有语义色令牌，同层同色） ----
const WORKSPACE_LEVEL_SIZES: readonly number[] = [FONT_XL, FONT_LG, FONT_MD, FONT_SM];
const WORKSPACE_LEVEL_LHS: readonly number[] = [LH_XL, LH_LG, LH_MD, LH_SM];
export function workspaceLevelFontSize(level: number): number {
  const i = Math.max(1, Math.min(4, Math.trunc(level))) - 1;
  return WORKSPACE_LEVEL_SIZES[i];
}

export function workspaceLevelLineHeight(level: number): number {
  const i = Math.max(1, Math.min(4, Math.trunc(level))) - 1;
  return WORKSPACE_LEVEL_LHS[i];
}

export function workspaceLevelColor(level: number): string {
  const colors = [ACCENT, INK_PRIMARY, WARN, POSITIVE, ERROR];
  const i = Math.max(1, Math.min(colors.length, Math.trunc(level))) - 1;
  return colors[i];
}

// 标题横条导航轨道几何：取自 DSH TurnNavigator（TURN_SPACING_PX=10、RAIL_INSET_PX=6、frame 宽 28、条 20×2、scaleX 0.6/0.9/1、140ms ease）。
export const HEADING_RAIL_PITCH = 10;
export const HEADING_RAIL_INSET = 6;
export const HEADING_RAIL_FRAME_W = 28;
export const HEADING_RAIL_LEFT = 12;
export const HEADING_RAIL_MAX_H = 420;
export const HEADING_BAR_W = 20;
export const HEADING_BAR_H = 2;
export const HEADING_BAR_REST_SCALE = 0.6;
export const HEADING_BAR_HOVER_SCALE = 0.9;
export const HEADING_BAR_ACTIVE_SCALE = 1;
export const HEADING_BAR_TRANSITION_MS = 140;

// ---- 运行时深/浅调色板（仅改颜色字符串，不改尺寸/间距/圆角/字号/描边宽） ----
export type UiPaletteMode = "dark" | "light";
const DARK_COLOR_SNAPSHOT: Record<string, string> = {
  GRAY_0,
  GRAY_1,
  GRAY_2,
  GRAY_3,
  GRAY_4,
  GRAY_5,
  GRAY_6,
  GRAY_7,
  GRAY_8,
  BG_PAGE,
  SURFACE,
  SURFACE_PANEL,
  SURFACE_POPOVER,
  SURFACE_HIGH,
  FILL_CONTAINER,
  FILL_HOVER,
  FILL_ACTIVE,
  FILL_SELECTED,
  FILL_SELECTED_HOVER,
  CAPSULE_EXPANDED_BG,
  SEG_TRACK_BG,
  SEG_THUMB_BG,
  INK_PRIMARY,
  INK_SECONDARY,
  INK_TERTIARY,
  INK_DIMMED,
  INK_DISABLED,
  ACCENT,
  ACCENT_HOVER,
  ACCENT_ACTIVE,
  FILL_DISABLED,
  INPUT_DISABLED_BG,
  ERROR,
  WARN,
  POSITIVE,
  ERROR_INK,
  ON_ACCENT,
  BORDER_HAIR,
  BORDER_EDGE,
  BORDER_INK,
  BORDER_DIVIDER,
  BORDER_POPOVER,
  ACCENT_TINT,
  ACCENT_TINT_STRONG,
  TAG_BG,
  CANVAS_POPOVER_BG,
  CANVAS_PLATE_BG,
  FOCUS_INK,
  DIALOG_BG,
  DIALOG_BACKDROP,
  CANVAS_DOT_COLOR,
  CANVAS_DOT_BRIGHT,
  GLYPH_INK,
  GLYPH_INK_PRIMARY,
  GLYPH_INK_ACCENT,
  GLYPH_DEPTH,
  FLOW_RING_MID,
  DOCK_BG,
  SEAT_MENU_BG,
  SEND_HOVER_BG,
  SEND_ACTIVE_BG,
  DOCK_QUIET_INK,
  DOCK_DIFF_DEL_BG,
  DOCK_DIFF_ADD_BG,
  DOCK_DIFF_DEL_INK,
  DOCK_DIFF_ADD_INK,
  RAIL_DOT_INK,
  STATUS_FLASH_BG,
  INK_HAIR,
  EXPORT_INPUT_BORDER,
  EXPORT_ERROR_COLOR,
  ABOUT_LINK_COLOR,
  CTX_ZONE_EDGE,
};
const LIGHT_COLOR_OVERRIDES: Record<string, string> = {
  "GRAY_0": "#fafafa",
  "GRAY_1": "#f5f5f5",
  "GRAY_2": "#ffffff",
  "GRAY_3": "#f5f5f5",
  "GRAY_4": "#f3f2f3",
  "GRAY_5": "#f3f2f3",
  "GRAY_6": "#e5e5e5",
  "GRAY_7": "rgba(195,39,43,0.12)",
  "GRAY_8": "rgba(195,39,43,0.18)",
  "BG_PAGE": "#fafafa",
  "SURFACE": "rgba(255,255,255,0.80)",
  "SURFACE_PANEL": "rgba(250,250,250,0.90)",
  "SURFACE_POPOVER": "rgba(255,255,255,0.90)",
  "SURFACE_HIGH": "rgba(255,255,255,0.65)",
  "FILL_CONTAINER": "rgba(26,23,24,0.05)",
  "FILL_HOVER": "rgba(26,23,24,0.05)",
  "FILL_ACTIVE": "rgba(26,23,24,0.09)",
  "FILL_SELECTED": "rgba(195,39,43,0.12)",
  "FILL_SELECTED_HOVER": "rgba(195,39,43,0.18)",
  "CAPSULE_EXPANDED_BG": "#ffffff",
  "SEG_TRACK_BG": "rgba(26,23,24,0.06)",
  "SEG_THUMB_BG": "#f6dcdc",
  "INK_PRIMARY": "#1a1718",
  "INK_SECONDARY": "#373737",
  "INK_TERTIARY": "#7a7a7a",
  "INK_DIMMED": "#7a7a7a",
  "INK_DISABLED": "rgba(26,23,24,0.38)",
  "ACCENT": "#c3272b",
  "ACCENT_HOVER": "#c7373b",
  "ACCENT_ACTIVE": "#c93f43",
  "FILL_DISABLED": "rgba(26,23,24,0.10)",
  "INPUT_DISABLED_BG": "rgba(26,23,24,0.05)",
  "ERROR": "#f76666",
  "WARN": "#fcb723",
  "POSITIVE": "#4b9a75",
  "ERROR_INK": "#d93636",
  "ON_ACCENT": "#ffffff",
  "BORDER_HAIR": "rgba(26,23,24,0.06)",
  "BORDER_EDGE": "#e5e5e5",
  "BORDER_INK": "rgba(26,23,24,0.12)",
  "BORDER_DIVIDER": "#e5e5e5",
  "BORDER_POPOVER": "rgba(26,23,24,0.12)",
  "ACCENT_TINT": "rgba(195,39,43,0.10)",
  "ACCENT_TINT_STRONG": "rgba(195,39,43,0.20)",
  "TAG_BG": "rgba(70,165,216,0.10)",
  "CANVAS_POPOVER_BG": "rgba(255,255,255,0.97)",
  "CANVAS_PLATE_BG": "rgba(243,242,243,0.94)",
  "FOCUS_INK": "rgba(195,39,43,0.45)",
  "DIALOG_BG": "rgba(255,255,255,0.88)",
  "DIALOG_BACKDROP": "rgba(26,23,24,0.22)",
  "CANVAS_DOT_COLOR": "rgba(26,23,24,0.14)",
  "CANVAS_DOT_BRIGHT": "rgba(26,23,24,0.45)",
  "GLYPH_INK": "rgba(122,122,122,0.55)",
  "GLYPH_INK_PRIMARY": "rgba(26,23,24,0.22)",
  "GLYPH_INK_ACCENT": "rgba(195,39,43,0.30)",
  "GLYPH_DEPTH": "rgba(26,23,24,0.14)",
  "FLOW_RING_MID": "#e8adad",
  "DOCK_BG": "rgba(255,255,255,0.88)",
  "SEAT_MENU_BG": "rgba(255,255,255,0.90)",
  "SEND_HOVER_BG": "#c7373b",
  "SEND_ACTIVE_BG": "#c93f43",
  "DOCK_QUIET_INK": "#1a1718",
  "DOCK_DIFF_DEL_BG": "rgba(247,102,102,0.16)",
  "DOCK_DIFF_ADD_BG": "rgba(75,154,117,0.18)",
  "DOCK_DIFF_DEL_INK": "#d93636",
  "DOCK_DIFF_ADD_INK": "#2f7d5b",
  "RAIL_DOT_INK": "rgba(26,23,24,0.18)",
  "STATUS_FLASH_BG": "rgba(195,39,43,0.18)",
  "INK_HAIR": "rgba(26,23,24,0.08)",
  "EXPORT_INPUT_BORDER": "rgba(122,122,122,0.6)",
  "EXPORT_ERROR_COLOR": "#fcb723",
  "ABOUT_LINK_COLOR": "#c3272b",
  "CTX_ZONE_EDGE": "#e5e5e5",
};
let currentPaletteMode: UiPaletteMode = "dark";
export let SELECTION_BG: string = "rgba(242,242,243,0.28)";
const paletteUpdaters: Array<(mode: UiPaletteMode) => void> = [];
export function isLightPalette(): boolean { return currentPaletteMode === "light"; }
export function registerPaletteUpdater(fn: (mode: UiPaletteMode) => void): void { paletteUpdaters.push(fn); }
export function inkOverlayColor(alpha: number): string {
  return currentPaletteMode === "light" ? `rgba(26,23,24,${alpha})` : `rgba(255,255,255,${alpha})`;
}
export function applyUiPalette(mode: UiPaletteMode): void {
  currentPaletteMode = mode;
  SELECTION_BG = mode === "light" ? "rgba(195,39,43,0.20)" : "rgba(242,242,243,0.28)";
  SHADOW_DOCK = mode === "light" ? SHADOW_DOCK_LIGHT : SHADOW_DOCK_DARK;
    GRAY_0 = mode === "light" ? LIGHT_COLOR_OVERRIDES.GRAY_0 : DARK_COLOR_SNAPSHOT.GRAY_0;
    GRAY_1 = mode === "light" ? LIGHT_COLOR_OVERRIDES.GRAY_1 : DARK_COLOR_SNAPSHOT.GRAY_1;
    GRAY_2 = mode === "light" ? LIGHT_COLOR_OVERRIDES.GRAY_2 : DARK_COLOR_SNAPSHOT.GRAY_2;
    GRAY_3 = mode === "light" ? LIGHT_COLOR_OVERRIDES.GRAY_3 : DARK_COLOR_SNAPSHOT.GRAY_3;
    GRAY_4 = mode === "light" ? LIGHT_COLOR_OVERRIDES.GRAY_4 : DARK_COLOR_SNAPSHOT.GRAY_4;
    GRAY_5 = mode === "light" ? LIGHT_COLOR_OVERRIDES.GRAY_5 : DARK_COLOR_SNAPSHOT.GRAY_5;
    GRAY_6 = mode === "light" ? LIGHT_COLOR_OVERRIDES.GRAY_6 : DARK_COLOR_SNAPSHOT.GRAY_6;
    GRAY_7 = mode === "light" ? LIGHT_COLOR_OVERRIDES.GRAY_7 : DARK_COLOR_SNAPSHOT.GRAY_7;
    GRAY_8 = mode === "light" ? LIGHT_COLOR_OVERRIDES.GRAY_8 : DARK_COLOR_SNAPSHOT.GRAY_8;
    BG_PAGE = mode === "light" ? LIGHT_COLOR_OVERRIDES.BG_PAGE : DARK_COLOR_SNAPSHOT.BG_PAGE;
    SURFACE = mode === "light" ? LIGHT_COLOR_OVERRIDES.SURFACE : DARK_COLOR_SNAPSHOT.SURFACE;
    SURFACE_PANEL = mode === "light" ? LIGHT_COLOR_OVERRIDES.SURFACE_PANEL : DARK_COLOR_SNAPSHOT.SURFACE_PANEL;
    SURFACE_POPOVER = mode === "light" ? LIGHT_COLOR_OVERRIDES.SURFACE_POPOVER : DARK_COLOR_SNAPSHOT.SURFACE_POPOVER;
    SURFACE_HIGH = mode === "light" ? LIGHT_COLOR_OVERRIDES.SURFACE_HIGH : DARK_COLOR_SNAPSHOT.SURFACE_HIGH;
    FILL_CONTAINER = mode === "light" ? LIGHT_COLOR_OVERRIDES.FILL_CONTAINER : DARK_COLOR_SNAPSHOT.FILL_CONTAINER;
    FILL_HOVER = mode === "light" ? LIGHT_COLOR_OVERRIDES.FILL_HOVER : DARK_COLOR_SNAPSHOT.FILL_HOVER;
    FILL_ACTIVE = mode === "light" ? LIGHT_COLOR_OVERRIDES.FILL_ACTIVE : DARK_COLOR_SNAPSHOT.FILL_ACTIVE;
    FILL_SELECTED = mode === "light" ? LIGHT_COLOR_OVERRIDES.FILL_SELECTED : DARK_COLOR_SNAPSHOT.FILL_SELECTED;
    FILL_SELECTED_HOVER = mode === "light" ? LIGHT_COLOR_OVERRIDES.FILL_SELECTED_HOVER : DARK_COLOR_SNAPSHOT.FILL_SELECTED_HOVER;
    CAPSULE_EXPANDED_BG = mode === "light" ? LIGHT_COLOR_OVERRIDES.CAPSULE_EXPANDED_BG : DARK_COLOR_SNAPSHOT.CAPSULE_EXPANDED_BG;
    SEG_TRACK_BG = mode === "light" ? LIGHT_COLOR_OVERRIDES.SEG_TRACK_BG : DARK_COLOR_SNAPSHOT.SEG_TRACK_BG;
    SEG_THUMB_BG = mode === "light" ? LIGHT_COLOR_OVERRIDES.SEG_THUMB_BG : DARK_COLOR_SNAPSHOT.SEG_THUMB_BG;
    INK_PRIMARY = mode === "light" ? LIGHT_COLOR_OVERRIDES.INK_PRIMARY : DARK_COLOR_SNAPSHOT.INK_PRIMARY;
    INK_SECONDARY = mode === "light" ? LIGHT_COLOR_OVERRIDES.INK_SECONDARY : DARK_COLOR_SNAPSHOT.INK_SECONDARY;
    INK_TERTIARY = mode === "light" ? LIGHT_COLOR_OVERRIDES.INK_TERTIARY : DARK_COLOR_SNAPSHOT.INK_TERTIARY;
    INK_DIMMED = mode === "light" ? LIGHT_COLOR_OVERRIDES.INK_DIMMED : DARK_COLOR_SNAPSHOT.INK_DIMMED;
    INK_DISABLED = mode === "light" ? LIGHT_COLOR_OVERRIDES.INK_DISABLED : DARK_COLOR_SNAPSHOT.INK_DISABLED;
    ACCENT = mode === "light" ? LIGHT_COLOR_OVERRIDES.ACCENT : DARK_COLOR_SNAPSHOT.ACCENT;
    ACCENT_HOVER = mode === "light" ? LIGHT_COLOR_OVERRIDES.ACCENT_HOVER : DARK_COLOR_SNAPSHOT.ACCENT_HOVER;
    ACCENT_ACTIVE = mode === "light" ? LIGHT_COLOR_OVERRIDES.ACCENT_ACTIVE : DARK_COLOR_SNAPSHOT.ACCENT_ACTIVE;
    FILL_DISABLED = mode === "light" ? LIGHT_COLOR_OVERRIDES.FILL_DISABLED : DARK_COLOR_SNAPSHOT.FILL_DISABLED;
    INPUT_DISABLED_BG = mode === "light" ? LIGHT_COLOR_OVERRIDES.INPUT_DISABLED_BG : DARK_COLOR_SNAPSHOT.INPUT_DISABLED_BG;
    ERROR = mode === "light" ? LIGHT_COLOR_OVERRIDES.ERROR : DARK_COLOR_SNAPSHOT.ERROR;
    WARN = mode === "light" ? LIGHT_COLOR_OVERRIDES.WARN : DARK_COLOR_SNAPSHOT.WARN;
    POSITIVE = mode === "light" ? LIGHT_COLOR_OVERRIDES.POSITIVE : DARK_COLOR_SNAPSHOT.POSITIVE;
    ERROR_INK = mode === "light" ? LIGHT_COLOR_OVERRIDES.ERROR_INK : DARK_COLOR_SNAPSHOT.ERROR_INK;
    ON_ACCENT = mode === "light" ? LIGHT_COLOR_OVERRIDES.ON_ACCENT : DARK_COLOR_SNAPSHOT.ON_ACCENT;
    BORDER_HAIR = mode === "light" ? LIGHT_COLOR_OVERRIDES.BORDER_HAIR : DARK_COLOR_SNAPSHOT.BORDER_HAIR;
    BORDER_EDGE = mode === "light" ? LIGHT_COLOR_OVERRIDES.BORDER_EDGE : DARK_COLOR_SNAPSHOT.BORDER_EDGE;
    BORDER_INK = mode === "light" ? LIGHT_COLOR_OVERRIDES.BORDER_INK : DARK_COLOR_SNAPSHOT.BORDER_INK;
    BORDER_DIVIDER = mode === "light" ? LIGHT_COLOR_OVERRIDES.BORDER_DIVIDER : DARK_COLOR_SNAPSHOT.BORDER_DIVIDER;
    BORDER_POPOVER = mode === "light" ? LIGHT_COLOR_OVERRIDES.BORDER_POPOVER : DARK_COLOR_SNAPSHOT.BORDER_POPOVER;
    ACCENT_TINT = mode === "light" ? LIGHT_COLOR_OVERRIDES.ACCENT_TINT : DARK_COLOR_SNAPSHOT.ACCENT_TINT;
    ACCENT_TINT_STRONG = mode === "light" ? LIGHT_COLOR_OVERRIDES.ACCENT_TINT_STRONG : DARK_COLOR_SNAPSHOT.ACCENT_TINT_STRONG;
    TAG_BG = mode === "light" ? LIGHT_COLOR_OVERRIDES.TAG_BG : DARK_COLOR_SNAPSHOT.TAG_BG;
    CANVAS_POPOVER_BG = mode === "light" ? LIGHT_COLOR_OVERRIDES.CANVAS_POPOVER_BG : DARK_COLOR_SNAPSHOT.CANVAS_POPOVER_BG;
    CANVAS_PLATE_BG = mode === "light" ? LIGHT_COLOR_OVERRIDES.CANVAS_PLATE_BG : DARK_COLOR_SNAPSHOT.CANVAS_PLATE_BG;
    FOCUS_INK = mode === "light" ? LIGHT_COLOR_OVERRIDES.FOCUS_INK : DARK_COLOR_SNAPSHOT.FOCUS_INK;
    DIALOG_BG = mode === "light" ? LIGHT_COLOR_OVERRIDES.DIALOG_BG : DARK_COLOR_SNAPSHOT.DIALOG_BG;
    DIALOG_BACKDROP = mode === "light" ? LIGHT_COLOR_OVERRIDES.DIALOG_BACKDROP : DARK_COLOR_SNAPSHOT.DIALOG_BACKDROP;
    CANVAS_DOT_COLOR = mode === "light" ? LIGHT_COLOR_OVERRIDES.CANVAS_DOT_COLOR : DARK_COLOR_SNAPSHOT.CANVAS_DOT_COLOR;
    CANVAS_DOT_BRIGHT = mode === "light" ? LIGHT_COLOR_OVERRIDES.CANVAS_DOT_BRIGHT : DARK_COLOR_SNAPSHOT.CANVAS_DOT_BRIGHT;
    GLYPH_INK = mode === "light" ? LIGHT_COLOR_OVERRIDES.GLYPH_INK : DARK_COLOR_SNAPSHOT.GLYPH_INK;
    GLYPH_INK_PRIMARY = mode === "light" ? LIGHT_COLOR_OVERRIDES.GLYPH_INK_PRIMARY : DARK_COLOR_SNAPSHOT.GLYPH_INK_PRIMARY;
    GLYPH_INK_ACCENT = mode === "light" ? LIGHT_COLOR_OVERRIDES.GLYPH_INK_ACCENT : DARK_COLOR_SNAPSHOT.GLYPH_INK_ACCENT;
    GLYPH_DEPTH = mode === "light" ? LIGHT_COLOR_OVERRIDES.GLYPH_DEPTH : DARK_COLOR_SNAPSHOT.GLYPH_DEPTH;
    FLOW_RING_MID = mode === "light" ? LIGHT_COLOR_OVERRIDES.FLOW_RING_MID : DARK_COLOR_SNAPSHOT.FLOW_RING_MID;
    DOCK_BG = mode === "light" ? LIGHT_COLOR_OVERRIDES.DOCK_BG : DARK_COLOR_SNAPSHOT.DOCK_BG;
    SEAT_MENU_BG = mode === "light" ? LIGHT_COLOR_OVERRIDES.SEAT_MENU_BG : DARK_COLOR_SNAPSHOT.SEAT_MENU_BG;
    SEND_HOVER_BG = mode === "light" ? LIGHT_COLOR_OVERRIDES.SEND_HOVER_BG : DARK_COLOR_SNAPSHOT.SEND_HOVER_BG;
    SEND_ACTIVE_BG = mode === "light" ? LIGHT_COLOR_OVERRIDES.SEND_ACTIVE_BG : DARK_COLOR_SNAPSHOT.SEND_ACTIVE_BG;
    DOCK_QUIET_INK = mode === "light" ? LIGHT_COLOR_OVERRIDES.DOCK_QUIET_INK : DARK_COLOR_SNAPSHOT.DOCK_QUIET_INK;
    DOCK_DIFF_DEL_BG = mode === "light" ? LIGHT_COLOR_OVERRIDES.DOCK_DIFF_DEL_BG : DARK_COLOR_SNAPSHOT.DOCK_DIFF_DEL_BG;
    DOCK_DIFF_ADD_BG = mode === "light" ? LIGHT_COLOR_OVERRIDES.DOCK_DIFF_ADD_BG : DARK_COLOR_SNAPSHOT.DOCK_DIFF_ADD_BG;
    DOCK_DIFF_DEL_INK = mode === "light" ? LIGHT_COLOR_OVERRIDES.DOCK_DIFF_DEL_INK : DARK_COLOR_SNAPSHOT.DOCK_DIFF_DEL_INK;
    DOCK_DIFF_ADD_INK = mode === "light" ? LIGHT_COLOR_OVERRIDES.DOCK_DIFF_ADD_INK : DARK_COLOR_SNAPSHOT.DOCK_DIFF_ADD_INK;
    RAIL_DOT_INK = mode === "light" ? LIGHT_COLOR_OVERRIDES.RAIL_DOT_INK : DARK_COLOR_SNAPSHOT.RAIL_DOT_INK;
    STATUS_FLASH_BG = mode === "light" ? LIGHT_COLOR_OVERRIDES.STATUS_FLASH_BG : DARK_COLOR_SNAPSHOT.STATUS_FLASH_BG;
    INK_HAIR = mode === "light" ? LIGHT_COLOR_OVERRIDES.INK_HAIR : DARK_COLOR_SNAPSHOT.INK_HAIR;
    EXPORT_INPUT_BORDER = mode === "light" ? LIGHT_COLOR_OVERRIDES.EXPORT_INPUT_BORDER : DARK_COLOR_SNAPSHOT.EXPORT_INPUT_BORDER;
    EXPORT_ERROR_COLOR = mode === "light" ? LIGHT_COLOR_OVERRIDES.EXPORT_ERROR_COLOR : DARK_COLOR_SNAPSHOT.EXPORT_ERROR_COLOR;
    ABOUT_LINK_COLOR = mode === "light" ? LIGHT_COLOR_OVERRIDES.ABOUT_LINK_COLOR : DARK_COLOR_SNAPSHOT.ABOUT_LINK_COLOR;
    CTX_ZONE_EDGE = mode === "light" ? LIGHT_COLOR_OVERRIDES.CTX_ZONE_EDGE : DARK_COLOR_SNAPSHOT.CTX_ZONE_EDGE;
  for (const fn of paletteUpdaters) fn(mode);
}

/** 精细度层级片段底色（函数每次现算，不冻结调色板）：第 2 层浅蓝、第 3 层浅紫、第 4 层浅琥珀、第 5 层及以后浅粉。 */
export function detailLayerFieldBg(depth: number): string {
  const light = isLightPalette();
  if (depth <= 2) return light ? "rgba(100,143,176,0.22)" : "rgba(100,143,176,0.30)";
  if (depth === 3) return light ? "rgba(167,157,192,0.26)" : "rgba(167,157,192,0.32)";
  if (depth === 4) return light ? "rgba(214,175,106,0.26)" : "rgba(214,175,106,0.30)";
  return light ? "rgba(210,154,182,0.26)" : "rgba(210,154,182,0.30)";
}
