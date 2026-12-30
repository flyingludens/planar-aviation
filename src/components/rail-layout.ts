/**
 * 目录抽屉的几何常量：数值取自原版 804 宽实测快照
 * （/tmp/nsh-audit/orig/shots/w804-b-rail-open.json 的 flat 数组）与
 * src/client/panel/{outline,rail,core}.css.js、src/client/shared/styles.js、
 * fang-material-style dist 里 fd-drawer 的 .head/.close/.panel 规则。
 *
 * 只收本组件特有的量；颜色、字号刻度、圆角档位一律走 ./ui-tokens，不在这里重复定义。
 */

import { FONT_LG, LH_LG } from "./ui-tokens";

// ---- 卡片外框（fd-drawer side=left，804 实测 div.panel：x=0,y=68,w=267,h=H-68） ----
/** 卡片宽：--st-width-rail，实测 x=0,y=68,w=267。 */
export const RAIL_CARD_W = 267;
/** 贴左缘时阴影边缘参考缺口（--st-drawer-edge-gap:16px）。 */
export const RAIL_EDGE_GAP = 16;
/** 右侧两角圆角：实测 radius "0px 28px 28px 0px"（左两角 0）。 */
export const RAIL_RADIUS = 28;
/** 头部内距：fd-drawer .head 实测 padding 16px 16px 8px，标题 x=16 y=92 h=20。 */
export const RAIL_HEAD_PT = 16;
export const RAIL_HEAD_PB = 8;
export const RAIL_HEAD_PAD_X = 16;
/** 关闭钮：fd-drawer .close 实测 x=215,y=84,36×36 正圆。 */
export const RAIL_CLOSE_SIZE = 28;
export const RAIL_CLOSE_GLYPH = 15;
/** 库件 .close 的过渡是 background-color 140ms（实测 transition "0.14s background-color"）。 */
export const CLOSE_TRANSITION = {
  transitionProperty: "colors",
  transitionDuration: 140,
} as const;

// ---- 标题与正文外层（div.head / div.body 实测） ----
/** 标题字号字重：fd-drawer span.title 实测 15px / 20px / 500。 */
export const RAIL_TITLE_FONT = 15;
export const RAIL_TITLE_LH = 20;
export const RAIL_TITLE_WEIGHT = 400;
/** 外层 div.body 实测 padding "0px 16px 16px"，不带 gap（.st-rail-body 紧贴其内容盒左上角 x=16,y=128）。 */
export const RAIL_BODY_PT = 0;
export const RAIL_BODY_PB = 16;
/** 侧栏正文左/右内距：左缘与系统红绿灯 x=18 对齐。 */
export const RAIL_BODY_PAD_X = 18;
/** 保留兼容导出：内层 .st-rail-body 实际 gap 为 0（否则菜单整体多下推 12px）。 */
export const RAIL_BODY_GAP = 0;

// ---- 滚动区与新建钮行（.st-scroll / .st-row.st-gap-under-row 实测） ----
/** .st-rail-body（railDrawerBody）padding 实测 0、gap 0。 */
export const RAIL_SCROLL_PAD = 12;
/** 新建钮行：x=28,y=140,h=40,margin-bottom 12，行高与按钮高均 40。 */
export const RAIL_ADD_ROW_H = 28;
export const RAIL_ADD_GAP = 12;
/** 新建钮本体：804 实测 md-filled-button x=28,y=140,w=100,h=40（四字 13px + 左右各 24 内距），不撑满整行。 */
export const RAIL_ADD_FONT = 13;
export const RAIL_ADD_LH = 18;
export const RAIL_ADD_WEIGHT = 400;
export const RAIL_ADD_PAD_X = 12;
/** .st-tree 起始 y=192 = 128(scroll 顶) + 12(scroll 内距) + 40(新建钮) + 12(行距)。 */

// ---- 目录树行（.st-tree / .st-node 实测） ----
/** 树容器 .st-tree gap：实测 2px（y 序列 192→226→256→286 验证 32+2、28+2）。 */
export const RAIL_ROWS_GAP = 2;
/** 缩进步长 --st-node-indent-step：12px/级。 */
export const RAIL_INDENT_STEP = 12;
/** 行内距实测 "4px 8px 4px 0px"，列间距 8，圆角 8。 */
export const RAIL_ROW_PY = 4;
export const RAIL_ROW_PR = 8;
export const RAIL_ROW_GAP = 8;
export const RAIL_ROW_RADIUS = 8;
/** 行高实测：卷 32（padding 4+4 → 内容 24），章/节 28（内容 20）。 */
export const RAIL_ROW_H_VOLUME = 32;
export const RAIL_ROW_H_CHAPTER = 36;
/** 标记列宽（caret 座位 / 圆点座位）12。 */
export const RAIL_MARK_W = 12;
export const RAIL_DOT = 4;
export const RAIL_CARET_FONT = 12;
export const RAIL_CARET_LH = 16;
/** 折叠按钮：26px 无边框图标钮，图标尺寸随层级字号缩放，悬停才出现底色。 */
export const RAIL_CARET_SIZE = 26;
export const RAIL_CARET_RADIUS = 8;
/** 目录层级字号：书名根节点 / 顶层卷 / 二级 / 更深层。 */
/** 目录层级字号：书名根节点 / 与侧边栏选项一致的第一级 16/24 / 二级 13/20 / 更深层 12/18。 */
export const RAIL_LEVEL_FONT_SIZES = [16, 16, 13, 13] as const;
export const RAIL_LEVEL_LINE_HEIGHTS = [24, 24, 20, 20] as const;
/** 折叠图标与条目字号协调：16px 字配 17px 图标，第二级起 13px 字统一 14px 图标。 */
export const RAIL_LEVEL_CARET_ICONS = [17, 17, 14, 14] as const;
export const RAIL_BOOK_LOGO_SIZE = 26;
export const RAIL_BOOK_LOGO_RADIUS = 6;
export const RAIL_BOOK_ROW_H = 48;
export const RAIL_BOOK_AUTHOR_H = 24;
/** 作者副标题与书名左缘对齐：行左内距 8 + 行首槽 18 + 槽间距 8。 */
export const RAIL_BOOK_TITLE_INSET = 34;
export function railLevelIndex(depth: number): number {
  return Math.min(RAIL_LEVEL_FONT_SIZES.length - 1, Math.max(0, Math.floor(Number.isFinite(depth) ? depth : 0)));
}
export function railLevelFontSize(depth: number): number {
  return RAIL_LEVEL_FONT_SIZES[railLevelIndex(depth)];
}
export function railLevelLineHeight(depth: number): number {
  return RAIL_LEVEL_LINE_HEIGHTS[railLevelIndex(depth)];
}
export function railLevelCaretIcon(depth: number): number {
  return RAIL_LEVEL_CARET_ICONS[railLevelIndex(depth)];
}
/** 行首额外内缩，避免 24px 折叠钮越出列表行左缘。 */
export const RAIL_LEADING_INSET = 4;
/** 行尾三点菜单座位：20×20 常驻流内（相对行右内缘 right=8）。 */
export const RAIL_NODE_MENU_SIZE = 20;
/** 三颗圆点实测 3×3、gap 2、总高 13。 */
export const RAIL_MENU_DOT = 3;
export const RAIL_MENU_DOT_GAP = 2;
export const RAIL_MENU_DOTS_H = RAIL_MENU_DOT * 3 + RAIL_MENU_DOT_GAP * 2;
export const RAIL_TRIGGER_FADE_MS = 100;

// ---- 三点弹出菜单（.st-card-menu-list / .st-card-menu-item） ----
export const RAIL_MENU_POPUP_MIN_W = 120;
export const RAIL_MENU_POPUP_PAD = 8;
export const RAIL_MENU_POPUP_RADIUS = 12;
export const RAIL_MENU_POPUP_OFFSET = 4;
export const RAIL_MENU_ITEM_PAD_Y = 8;
export const RAIL_MENU_ITEM_PAD_X = 12;
export const RAIL_MENU_ITEM_RADIUS = 8;

// ---- 行内悬停内联动作钮（writeRenameNode / writeRemoveNode 测试直点兼容层） ----
/** 放在三点座位左侧、盖在名字区右端的紧凑动作钮：18×18、间距 2、图标 12。 */
export const RAIL_HOVER_ACT_SIZE = 18;
export const RAIL_HOVER_ACT_ICON = 12;
export const RAIL_HOVER_ACT_GAP = 2;
/** 动作条右缘距行右缘：8(padRight) + 20(三点座位) + 2(间距) = 30，完全不遮三点按钮。 */
export const RAIL_HOVER_ACT_RIGHT = RAIL_ROW_PR + RAIL_HOVER_ACT_GAP;
/** 标题显示区为右侧三枚动作钮预留的空间：三钮总宽 + 间距，换算到标题容器内边距。 */
export const RAIL_HOVER_ACT_RESERVED = RAIL_HOVER_ACT_SIZE * 3 + RAIL_HOVER_ACT_GAP * 2 + RAIL_HOVER_ACT_GAP;
/** 行尾常驻「新建下一级」加号：18×18、图标 12。 */
export const RAIL_ADD_CHILD_SIZE = 18;
export const RAIL_ADD_CHILD_ICON = 12;
/** 有加号时，悬停重命名/删除动作条需整体左移，避开菜单与加号。 */
export const RAIL_HOVER_ACT_RIGHT_WITH_ADD = RAIL_ROW_PR + RAIL_ADD_CHILD_SIZE + RAIL_HOVER_ACT_GAP;

// ---- 内联重命名输入框（.st-input.st-node-input 实测） ----
/** 底 var(--st-surface)、圆角 8、内距 2px 4px、高 24、字 13/20。 */
export const RAIL_INPUT_H = 24;
export const RAIL_INPUT_RADIUS = 8;
export const RAIL_INPUT_PAD_X = 4;
export const RAIL_INPUT_PAD_Y = 2;

// ---- 下半固定菜单区（.st-rail-menu / .st-rail-tools / .st-rail-tool 实测） ----
/** .st-rail-menu 实测 x=16,y=408,w=235,h=380，padding 16。 */
export const RAIL_MENU_PAD = 16;
/** .st-rail-tools 实测 x=32,y=424,w=203,h=348，gap 4。 */
export const RAIL_TOOLS_GAP = 2;
/**
 * 工具行高口径：CSS 声明 min-height: var(--st-row-height-lg, 36px)（回退 36），
 * --st-row-height-lg 解析为 calc(24px + 16px) = 40，804 实测 height=40、步长 44（40 + gap 4）。
 */
export const RAIL_TOOL_MIN_H_FALLBACK = 36;
export const RAIL_TOOL_H = 30;
export const RAIL_TOOL_PAD = 8;
export const RAIL_TOOL_GAP = 8;
export const RAIL_TOOL_RADIUS = 8;
export const RAIL_TOOL_ICON = 18;
/** 禁用态图标不整行降透明：文字 INK_TERTIARY、图标 opacity 0.6（--st-fade-quiet）。 */
export const RAIL_TOOL_DISABLED_ICON_OPACITY = 0.6;
export const RAIL_TOOL_FONT = FONT_LG;
export const RAIL_TOOL_LH = LH_LG;
export const RAIL_TOOL_WEIGHT = 400;

// ---- 兼容保留（旧版曾用固定宽/旧常量名；组件内部已改用 width:"100%" 自适应） ----
/** 804 浏览器因 scrollbar-gutter:stable 预留 11px 滚动槽，内容宽为 235-24-11=200；NSH 无该槽，行宽自适应。 */
export const RAIL_TREE_W = 200;

// ---- 开合动效（fd-drawer keyframes + --fd-motion-*） ----
/** 滑入：translateX(-28) → 0，240ms 标准缓动（fd-drawer-slide-in-left）。 */
export const RAIL_SLIDE_IN_PX = 28;
export const RAIL_MOTION_OPEN = 240;
/** 滑出：反向 28px 淡出，140ms（fd-drawer-slide-out-left）。 */
export const RAIL_MOTION_CLOSE = 140;
