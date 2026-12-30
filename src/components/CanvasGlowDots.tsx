/**
 * 鼠标周围的圆点提亮层（原版 .st-canvas::before）：
 * 原版是整页 24px 点阵（色 rgba(242,242,243,0.45)）套 radial-gradient(circle 160px at x y, #000, transparent) 遮罩。
 * 因为 GPUI 不绘制 maskImage，这里只画指针周围 160px 内的格点（圆心严格落在原版 12+24k 网格上，绝不漂移），
 * 每颗点的透明度按到指针中心的距离线性衰减（0–160 对应 1–0，等价原版 linear 径向遮罩）。
 * 补丁块 368×368 跟随指针整数像素移动，SVG 只含 160px 圆内的约 130 个点，开销极小。
 */
import type { JSX } from "nsh";
import { Image } from "nsh";
import { svgUri } from "./canvas-svgs";
import { glyphPointer } from "./GlyphField";
import {
  CANVAS_DOT_BRIGHT,
  CANVAS_DOT_RADIUS,
  CANVAS_GLOW_RADIUS,
  CANVAS_GRID,
} from "./ui-tokens";

/** 补丁半边长：提亮半径 160 + 一个网格步长余量（24）= 184，整边 368。 */
const PATCH_HALF = CANVAS_GLOW_RADIUS + CANVAS_GRID;
const PATCH_SIZE = PATCH_HALF * 2;

interface ParsedColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

function parseRgba(color: string): ParsedColor {
  const m = color.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
  if (m === null) return { r: 242, g: 242, b: 243, a: 0.45 };
  return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
}

function buildGlowPatchSvg(px: number, py: number, originX: number, originY: number): string {
  const left = Math.round(px) - PATCH_HALF;
  const top = Math.round(py) - PATCH_HALF;
  // 格点在欢迎页坐标系中的圆心为 origin + CANVAS_GRID * k（底层 SVG origin 为 12,12）。
  const firstCol = Math.ceil((px - CANVAS_GLOW_RADIUS - originX) / CANVAS_GRID);
  const lastCol = Math.floor((px + CANVAS_GLOW_RADIUS - originX) / CANVAS_GRID);
  const firstRow = Math.ceil((py - CANVAS_GLOW_RADIUS - originY) / CANVAS_GRID);
  const lastRow = Math.floor((py + CANVAS_GLOW_RADIUS - originY) / CANVAS_GRID);
  const bright = parseRgba(CANVAS_DOT_BRIGHT);
  const circles: string[] = [];
  for (let row = firstRow; row <= lastRow; row += 1) {
    for (let col = firstCol; col <= lastCol; col += 1) {
      const gx = originX + col * CANVAS_GRID;
      const gy = originY + row * CANVAS_GRID;
      const dist = Math.hypot(gx - px, gy - py);
      if (dist >= CANVAS_GLOW_RADIUS) continue;
      const alpha = bright.a * (1 - dist / CANVAS_GLOW_RADIUS);
      circles.push(
        `<circle cx="${(gx - left).toFixed(2)}" cy="${(gy - top).toFixed(2)}" r="${CANVAS_DOT_RADIUS}" fill="rgba(${bright.r},${bright.g},${bright.b},${alpha.toFixed(4)})"/>`,
      );
    }
  }
  return svgUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PATCH_SIZE} ${PATCH_SIZE}" width="${PATCH_SIZE}" height="${PATCH_SIZE}">${circles.join("")}</svg>`,
  );
}

export interface CanvasGlowDotsProps {
  /** 底层点阵 SVG 的格点起点偏移（dotGridUri 默认 originX=originY=12）。 */
  originX?: number;
  /** 网格垂直原点。 */
  originY?: number;
}

export function CanvasGlowDots(props: CanvasGlowDotsProps): JSX.Element {
  const ox = props.originX ?? CANVAS_GRID / 2;
  const oy = props.originY ?? CANVAS_GRID / 2;
  return (
    <If when={glyphPointer()}>
      {(pt) => (
        <Image accessibilityElementsHidden
          testID="canvasGlowDots"
          src={buildGlowPatchSvg(pt().x, pt().y, ox, oy)}
          style={{
            position: "absolute",
            left: Math.round(pt().x) - PATCH_HALF,
            top: Math.round(pt().y) - PATCH_HALF,
            width: PATCH_SIZE,
            height: PATCH_SIZE,
            pointerEvents: "none",
            zIndex: 0,
          }}
        />
      )}
    </If>
  );
}
