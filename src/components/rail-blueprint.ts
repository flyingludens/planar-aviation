/**
 * 日间侧边栏工业图纸底纸（克制直角版）：左 18px 细实斜剖面带 + 右缘实线竖基准 + 顶部全宽横向虚线。
 * 竖线与顶虚线以 90° 直角平头相交（无圆角弯管、无端点圆头外凸），不在任何行或按钮上画线。
 */
import {
  RAIL_BLUEPRINT_HATCH_LINE_LIGHT,
  RAIL_BLUEPRINT_HATCH_STEP,
  RAIL_BLUEPRINT_HATCH_TOP,
  RAIL_BLUEPRINT_HATCH_W,
  RAIL_BLUEPRINT_PAPER_LIGHT,
  RAIL_BLUEPRINT_RULE_LIGHT,
} from "./ui-tokens";
import { svgUri } from "./canvas-svgs";

const fmt = (n: number): string => String(Math.round(n * 100) / 100);

export const RAIL_BLUEPRINT_DATUM_X = RAIL_BLUEPRINT_HATCH_W - 0.5;

/** 45° 细实斜剖面子路径（左下→右上），落在左带内宽与 [top, h] 内。 */
export function railBlueprintHatchPath(w: number, h: number, top: number = RAIL_BLUEPRINT_HATCH_TOP, step: number = RAIL_BLUEPRINT_HATCH_STEP): string {
  const innerW = Math.max(0, w - 1);
  const hh = Math.max(0, h - top);
  const segs: string[] = [];
  for (let c = step; c < innerW + hh; c += step) {
    const x1 = Math.max(0, c - hh);
    const y1 = top + Math.min(hh, c);
    const x2 = Math.min(innerW, c);
    const y2 = top + Math.max(0, c - innerW);
    segs.push("M" + fmt(x1) + " " + fmt(y1) + "L" + fmt(x2) + " " + fmt(y2));
  }
  return segs.join("");
}

/** 左缘实线竖基准：从侧栏顶 0 到侧栏底 h 整条贯穿的直线（穿过顶部横虚线与横向分隔线，无弯曲）。 */
export function railBlueprintDatumSolidPath(h: number): string {
  return "M" + fmt(RAIL_BLUEPRINT_DATUM_X) + " 0L" + fmt(RAIL_BLUEPRINT_DATUM_X) + " " + fmt(Math.max(0, h));
}

/** 顶部全宽横向虚线路径：贯穿 0..w 全宽，与左竖基准成直角相交。 */
export function railBlueprintTopDashPath(w: number, top: number = RAIL_BLUEPRINT_HATCH_TOP): string {
  const ww = Math.max(0, w);
  return "M0 " + fmt(top) + "L" + fmt(ww) + " " + fmt(top);
}

export function railBlueprintSheetSvg(w: number, h: number): string {
  const ww = Math.max(0, w);
  const hh = Math.max(0, h);
  const stripW = RAIL_BLUEPRINT_HATCH_W;
  const top = RAIL_BLUEPRINT_HATCH_TOP;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ww}" height="${hh}" viewBox="0 0 ${ww} ${hh}" fill="none">`
    + `<rect x="0" y="${top}" width="${stripW}" height="${Math.max(0, hh - top)}" fill="${RAIL_BLUEPRINT_PAPER_LIGHT}"/>`
    + `<path d="${railBlueprintHatchPath(stripW, hh)}" stroke="${RAIL_BLUEPRINT_HATCH_LINE_LIGHT}" stroke-width="1" stroke-linecap="butt"/>`
    + `<path d="${railBlueprintDatumSolidPath(hh)}" stroke="${RAIL_BLUEPRINT_RULE_LIGHT}" stroke-width="1" stroke-linecap="butt"/>`
    + `<path d="${railBlueprintTopDashPath(ww)}" stroke="${RAIL_BLUEPRINT_RULE_LIGHT}" stroke-width="1" stroke-dasharray="4 3" stroke-linecap="butt"/>`
    + `</svg>`;
}

export function railBlueprintHatchDataUri(w: number, h: number): string {
  return svgUri(railBlueprintSheetSvg(w, h));
}