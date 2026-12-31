/**
 * 用内嵌 SVG data URI 交给 <Image> 绘制的底纹与图形（nsh 无 Canvas/SVG DOM 原语）。
 * 只画纯几何（点阵、图钉、红楔、连线与箭头）；中文标签一律用原生 <View> + <Text>，保证字体清晰。
 */
import { BOARD_THREAD_COLOR, BOARD_THREAD_SELECTED_COLOR } from "./board/board-layout";

export function svgUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** 与原版 --st-canvas-grid:24px、--st-canvas-dot-size:1px 一致的点阵（圆心在各格中心）。 */
export interface DotGridOptions {
  width: number;
  height: number;
  step?: number;
  color?: string;
  radius?: number;
  originX?: number;
  originY?: number;
}

/** 把 rgba(r,g,b,a) 拆成 hex + stroke-opacity，避免部分原生 SVG 解析器不识别 rgba() 函数式描边导致整层点阵不绘制。 */
export function svgStrokeAttrs(color: string): string {
  const m = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/.exec(color.trim());
  if (!m) return `stroke="${color}"`;
  const hex = (n: string): string => Number(n).toString(16).padStart(2, "0");
  return `stroke="#${hex(m[1])}${hex(m[2])}${hex(m[3])}" stroke-opacity="${m[4]}"`;
}

export function dotGridUri(options: DotGridOptions): string {
  const {
    width,
    height,
    step = 24,
    color = "rgba(242,242,243,0.14)",
    radius = 1,
    originX = 12,
    originY = 12,
  } = options;
  const parts: string[] = [];
  for (let y = originY; y <= height; y += step) {
    for (let x = originX; x <= width; x += step) {
      parts.push(`M${x} ${y}h0.01`);
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><path d="${parts.join(" ")}" ${svgStrokeAttrs(color)} stroke-width="${radius * 2}" stroke-linecap="round" fill="none"/></svg>`;
  return svgUri(svg);
}

/** 欢迎页与书架页共用的 1280×860 底纹点阵（与原版 --st-canvas-* 同参数）。 */
export const DOT_GRID_URI = dotGridUri({ width: 1280, height: 860 });

/**
 * 欢迎页右下角红楔（原版 .st-welcome::after）：
 * 135deg 渐变方向与三角形斜边垂直，等色线平行于斜边，沿斜边法线从右上往左下淡入。
 */
export const WELCOME_WEDGE_URI = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="wg" x1="0.8536" y1="0.1464" x2="0.2929" y2="0.7071" gradientUnits="objectBoundingBox"><stop offset="0.18" stop-color="#c3272b" stop-opacity="0"/><stop offset="0.78" stop-color="#c3272b" stop-opacity="0.121"/><stop offset="1" stop-color="#c3272b" stop-opacity="0.121"/></linearGradient></defs><polygon points="100,0 100,100 0,100" fill="url(#wg)"/></svg>`,
);

/** 图钉（原版 --st-pin-metal 径向渐变：32% 28% 高光，14pt 直径）。 */
export const PIN_URI = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14" width="14" height="14"><defs><radialGradient id="p" cx="32%" cy="28%" r="99%"><stop offset="0%" stop-color="#ffffff"/><stop offset="28%" stop-color="#d8d8d8"/><stop offset="66%" stop-color="#8a8a8a"/><stop offset="100%" stop-color="#4a4a4a"/></radialGradient></defs><circle cx="7" cy="7.8" r="6.6" fill="rgba(0,0,0,0.35)"/><circle cx="7" cy="7" r="6.5" fill="url(#p)"/></svg>`,
);

/**
 * 固定箭头小图（原版 polygon 几何：顶点 +8、底边 -3±4，以 20×20 中心 (10,10) 为原点）。
 * src 恒定只解码一次，外层 <View> 按位置与角度旋转摆放，避免大画布 SVG 每帧换 src 导致原生图片丢线/画旧帧。
 */
const ARROW_URI_FOR = (fill: string): string =>
  svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" width="20" height="20"><polygon points="18,10 7,14 7,6" fill="${fill}"/></svg>`);

export function arrowSvgUri(fill: string): string { return ARROW_URI_FOR(fill); }
export function resolveBoardArrowUri(picked: boolean): string {
  return ARROW_URI_FOR(picked ? BOARD_THREAD_SELECTED_COLOR : BOARD_THREAD_COLOR);
}

export const ARROW_URI = ARROW_URI_FOR(BOARD_THREAD_COLOR);
export const ARROW_SELECTED_URI = ARROW_URI_FOR(BOARD_THREAD_SELECTED_COLOR);
