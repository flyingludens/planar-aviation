import { GRAY_2, GRAY_3, GRAY_5, GRAY_7 } from "../ui-tokens";
import { registerPaletteUpdater, type UiPaletteMode } from "../ui-tokens";
/**
 * 调查板外框、右侧书签轨与关系网钉画布的共享常量与纯函数。
 *
 * 数值与算法移植自原版：
 * - src/client/mosaic/geometry.js（CARD_W/H、PIN_Y、GRID_ORIGIN、snapToGrid、assignSpots、visibleMidpoint）
 * - src/client/mosaic/relations.js（pinPos、标签底板偏移、箭头位置）
 * - src/client/mosaic/board.css.js（书签轨宽、书签尺寸与间距、画布墙底色）
 * 在 1280×860 视口下与 orig-board-relations.png 实测坐标一致。
 */

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  id?: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const BOARD_CARD_TOP = 84;
export const BOARD_DOCK_CLEARANCE = 150;
export const BOARD_INSET = 16;
export const BOARD_BODY_PAD_X = 16;
export const BOARD_BODY_PAD_Y = 12;
export const BOARD_HEAD_H = 40;
export const BOARD_HEAD_GAP = 8;

/** 右侧书签轨：紧凑单行（13/18 500、28 高），按钮零间距铺满整条轨道，无圆角与外层留白。 */
export const BOARD_TAB_RAIL_W = 56;
export const TAB_ITEM_H = 44;
export const TAB_BOOKMARK_POP = 5;
export const TAB_BOOKMARK_COLLAPSED_W = 14;
export const TAB_BOOKMARK_EXPANDED_W = 46;
export const TAB_RAIL_GAP = 10;
export const TAB_RAIL_PAD_Y = 8;

export const CARD_W = 120;
export const CARD_H = 168;
export const PIN_Y = 12;
export const PIN_SIZE = 14;
export const CARD_STEP_X = 144;
export const CARD_STEP_Y = 232;
/** 无边画布视觉点阵间距（与卡牌吸附步长解耦）：32pt 一格，疏朗不密。 */
export const BOARD_DOT_STEP = 32;
export const GRID_ORIGIN = 24;
export const GRID_COLS = 12;

/** 画布在 1280×860 下的精确尺寸（原版 .st-mosaic-canvas 实测 1180.5×569）。 */
export const BOARD_CANVAS_W = 1180.5;
export const BOARD_CANVAS_H = 569;
export const BOARD_DRAG_THRESHOLD = 3;
export const BOARD_ZOOM_MIN = 0.25;
export const BOARD_ZOOM_MAX = 2.5;
/** 点阵和连线图层覆盖的可平移范围，超出画布后滚轮或拖空白仍能到达。 */
export const BOARD_WORLD_W = 3200;
export const BOARD_WORLD_H = 2400;

export let BOARD_SHEET_BG = GRAY_2;
export let BOARD_SHEET_EDGE = "rgba(242,242,243,0.14)";
export let BOARD_WALL_BG = "#000000";
export let BOARD_DOT_COLOR = "rgba(242,242,243,0.26)";
export let BOARD_CARD_BG = GRAY_2;
export let BOARD_CARD_EDGE = "rgba(242,242,243,0.14)";
export const BOARD_CARD_RADIUS = 6;
export let BOARD_THREAD_COLOR = "#f2f2f3";
export let BOARD_THREAD_SELECTED_COLOR = "#d24b4b";
export const BOARD_THREAD_W = 2;
export const BOARD_THREAD_PICKED_W = 3;
export let TAB_RAIL_BG = "rgba(242,242,243,0.03)";

// ---- 画布卡片（关系网墙上的卡）：照片铺满整卡，简介压在底部半高 ----
/** 卡面底 --st-surface。 */
export let CANVAS_CARD_BG = GRAY_2;
/** 卡边线 --st-border-hair / --st-ink-edge。 */
export let CANVAS_CARD_EDGE = "rgba(242,242,243,0.14)";
/** 墙上卡圆角 --md-sys-shape-corner-small（实测 8）。 */
export const CANVAS_CARD_RADIUS = 8;
/** 无照片时首字母色 --st-ink-faint（墨白 45%）。 */
export let CANVAS_INITIAL_COLOR = "#ffffff";
/** 悬停才出现的 ⋯ 菜单点色（常态灰、悬停亮）。 */
export let CARD_MENU_IDLE = "#8e8e93";
export let CARD_MENU_HOVER = "#f2f2f3";

// ---- 画廊卡（世界观/角色/物品页）：原版是「拍立得」实体相纸，非面板表面 ----
/** 相纸底 --st-print-paper。 */
export const PRINT_PAPER = "#f4f1ea";
/** 相纸描边 --st-print-paper-edge。 */
export const PRINT_PAPER_EDGE = "#d9d4c8";
/** 相纸上的墨字 --st-print-ink。 */
export const PRINT_INK = "#2a2724";
/** 相纸上较淡的副行 --st-print-ink-soft。 */
export const PRINT_INK_SOFT = "#7a736a";
/** 未曝光的取景窗 --st-print-well（比纸略暖的浅米）。 */
export const PRINT_WELL = "#ded8ca";
/** 拍立得近直角 --st-print-corner。 */
export const PRINT_CORNER = 3;
/** 相纸外框留白 --st-print-edge（宽度的 5.114%，184 下 ≈9.41）。 */
export const PRINT_EDGE = 9.41;
/** 下巴高度 --st-print-chin（宽度的 26.705%，184 下 ≈49.14）。 */
export const PRINT_CHIN = 49.14;
/** 画廊卡宽 --st-gallery-w。 */
export const GALLERY_CARD_W = 184;
/** 画廊网格间距 --st-board-gap。 */
export const GALLERY_GAP = 12;
/** 取景窗 inset 阴影：上缘压暗 + 下缘亮唇（深底用黑基投影在相纸内可见）。 */
export const PRINT_WELL_SHADOW: any[] = [
  { x: 0, y: 1, blur: 2, spread: 0, color: "rgba(0,0,0,0.18)" },
];
/** 相纸投影 --st-print-shadow：接触影 + 环境影。 */
export const PRINT_SHADOW: any[] = [
  { x: 0, y: 3, blur: 12, spread: -3, color: "rgba(0,0,0,0.14)" },
  { x: 0, y: 10, blur: 28, spread: -6, color: "rgba(0,0,0,0.12)" },
];
/** 相纸悬停投影：统一柔和扩散低透明阴影。 */
export const PRINT_SHADOW_LIFT: any[] = [
  { x: 0, y: 4, blur: 14, spread: -2, color: "rgba(0,0,0,0.16)" },
  { x: 0, y: 16, blur: 36, spread: -8, color: "rgba(0,0,0,0.14)" },
];

// ---- 概览/提案/版本/流派 共用的分栏骨架 ----
/** 选中列表行底 --st-selected-fill。 */
export let ROW_SELECTED_BG = GRAY_7;
/** 列表行悬停底 --st-hover-fill。 */
export let ROW_HOVER_BG = GRAY_5;
/** 右侧详情面板底（#1c1c1e 原值）。 */
export let DETAIL_PANEL_BG = GRAY_3;
/** 详情面板圆角 --md-sys-shape-corner-medium。 */
export const DETAIL_PANEL_RADIUS = 12;
/** 梗概标签列宽 --st-overview-label-w。 */
export const OVERVIEW_LABEL_W = 72;
/** 详情页短字段标签列最小宽 --st-fact-label-w-compact。 */
export const FACT_LABEL_MIN_W = 44;
/** 提案证据块底色 --st-hover-fill。 */
export let EVIDENCE_BG = GRAY_5;
/** 空态文案色 --st-ink-tertiary。 */
export let EMPTY_INK = "#8e8e93";

export function snapToGrid(x: number, y: number): Point {
  return {
    x: Math.round((x - GRID_ORIGIN) / CARD_STEP_X) * CARD_STEP_X + GRID_ORIGIN,
    y: Math.round((y - GRID_ORIGIN) / CARD_STEP_Y) * CARD_STEP_Y + GRID_ORIGIN,
  };
}

/** 聚焦时的树形摆位：中心在第一列，邻居在下排居中对齐；其余卡片停到视野外，不改写原位置。 */
export function treeSpots(focusId: string, entities: any[], edges: any[]): Map<string, Point> {
  const spots = new Map<string, Point>();
  if (focusId === "") return spots;
  const byId = new Map(entities.map((entity) => [String(entity?.id ?? ""), entity]));
  if (!byId.has(focusId)) return spots;
  const neighbours: string[] = [];
  const seen = new Set([focusId]);
  for (const edge of edges) {
    if (edge?.retired === true) continue;
    const from = String(edge?.from ?? "");
    const to = String(edge?.to ?? "");
    const other = from === focusId ? to : to === focusId ? from : "";
    if (other === "" || seen.has(other) || !byId.has(other)) continue;
    seen.add(other);
    neighbours.push(other);
  }
  const centreX = GRID_ORIGIN;
  spots.set(focusId, { x: centreX, y: GRID_ORIGIN });
  if (neighbours.length === 0) return spots;
  let parked = 0;
  for (const entity of entities) {
    const id = String(entity?.id ?? "");
    if (seen.has(id)) continue;
    spots.set(id, { x: GRID_ORIGIN + parked * CARD_STEP_X, y: GRID_ORIGIN + CARD_STEP_Y * 4 });
    parked += 1;
  }
  const rowWidth = (neighbours.length - 1) * CARD_STEP_X + CARD_W;
  const idealFirst = centreX + (CARD_W - rowWidth) / 2;
  const firstX = Math.max(GRID_ORIGIN, idealFirst);
  spots.set(focusId, { x: Math.round(centreX + firstX - idealFirst), y: GRID_ORIGIN });
  neighbours.forEach((id, index) => {
    spots.set(id, { x: Math.round(firstX + index * CARD_STEP_X), y: GRID_ORIGIN + CARD_STEP_Y });
  });
  return spots;
}

/** 离 from 最近、且不与已占格子重叠的位置；先在六圈内找，满了再向下堆。 */
export function nearestFreeCell(from: Point, taken: Box[]): Point {
  const overlaps = (x: number, y: number): boolean => taken.some((box) =>
    x < box.x + box.w && x + CARD_W > box.x && y < box.y + box.h && y + CARD_H > box.y);
  if (!overlaps(from.x, from.y)) return { x: from.x, y: from.y };
  const col0 = Math.round((from.x - GRID_ORIGIN) / CARD_STEP_X);
  const row0 = Math.round((from.y - GRID_ORIGIN) / CARD_STEP_Y);
  for (let radius = 1; radius <= 6; radius += 1) {
    let best: Point | null = null;
    let bestDistance = Infinity;
    for (let dRow = -radius; dRow <= radius; dRow += 1) {
      for (let dCol = -radius; dCol <= radius; dCol += 1) {
        if (Math.max(Math.abs(dRow), Math.abs(dCol)) !== radius) continue;
        const x = (col0 + dCol) * CARD_STEP_X + GRID_ORIGIN;
        const y = (row0 + dRow) * CARD_STEP_Y + GRID_ORIGIN;
        if (overlaps(x, y)) continue;
        const distance = Math.hypot(x - from.x, y - from.y);
        if (distance < bestDistance) { bestDistance = distance; best = { x, y }; }
      }
    }
    if (best !== null) return best;
  }
  return { x: from.x, y: from.y + CARD_STEP_Y * 7 };
}

/**
 * 落点被占时，谁让位、让到哪。渲染预览和松手写入共用这一份结果，否则卡片会在放手时跳走。
 * resting 是每张卡在没有任何推挤时所在的格子（已吸附）。被拖的卡不参与推挤。
 */
export function resolveDisplacement(options: {
  entities: any[];
  claimantId: string;
  landing: Point;
  resting: Map<string, Point>;
}): Map<string, Point> {
  const { entities, claimantId, landing, resting } = options;
  const moves = new Map<string, Point>();
  const claimed: Box[] = [{ x: landing.x, y: landing.y, w: CARD_W, h: CARD_H }];
  const overlaps = (a: Box, b: Box): boolean =>
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const others = entities
    .filter((entity) => String(entity?.id ?? "") !== claimantId)
    .map((entity) => ({
      id: String(entity.id),
      at: resting.get(String(entity.id)) ?? { x: GRID_ORIGIN, y: GRID_ORIGIN },
    }))
    .sort((a, b) => Math.hypot(a.at.x - landing.x, a.at.y - landing.y)
      - Math.hypot(b.at.x - landing.x, b.at.y - landing.y));
  for (const { id, at } of others) {
    const own = { x: at.x, y: at.y, w: CARD_W, h: CARD_H };
    if (!claimed.some((box) => overlaps(own, box))) {
      claimed.push(own);
      continue;
    }
    const spot = nearestFreeCell(at, claimed);
    moves.set(id, spot);
    claimed.push({ x: spot.x, y: spot.y, w: CARD_W, h: CARD_H });
  }
  return moves;
}

/**
 * 与原版 assignSpots 同一规则：有 layout 的占格，没存 layout 的按顺序放进第一个不重叠的格子。
 * 三张未摆位的人物卡因此落在 (24,24)、(168,24)、(312,24)。
 */
export function boardSpots(entities: any[]): Map<string, Point> {
  const list = Array.isArray(entities) ? entities : [];
  const taken: Box[] = list
    .filter((entity) => entity?.layout != null && Number.isFinite(entity.layout.x) && Number.isFinite(entity.layout.y))
    .map((entity) => ({ x: entity.layout.x, y: entity.layout.y, w: CARD_W, h: CARD_H }));
  const map = new Map<string, Point>();
  for (const entity of list) {
    const id = String(entity?.id ?? "");
    if (entity?.layout != null && Number.isFinite(entity.layout.x) && Number.isFinite(entity.layout.y)) {
      map.set(id, { x: entity.layout.x, y: entity.layout.y });
      continue;
    }
    const spot = freeSpot(taken);
    taken.push({ x: spot.x, y: spot.y, w: CARD_W, h: CARD_H });
    map.set(id, spot);
  }
  return map;
}

function freeSpot(boxes: Box[]): Point {
  const overlaps = (x: number, y: number, box: Box): boolean =>
    x < box.x + box.w && x + CARD_W > box.x && y < box.y + box.h && y + CARD_H > box.y;
  for (let row = 0; row < 40; row += 1) {
    for (let col = 0; col < GRID_COLS; col += 1) {
      const x = GRID_ORIGIN + col * CARD_STEP_X;
      const y = GRID_ORIGIN + row * CARD_STEP_Y;
      if (!boxes.some((box) => overlaps(x, y, box))) return { x, y };
    }
  }
  return { x: GRID_ORIGIN, y: GRID_ORIGIN + 40 * CARD_STEP_Y };
}

function segmentBoxInterval(start: Point, dx: number, dy: number, box: Box): [number, number] | null {
  let t0 = 0;
  let t1 = 1;
  if (dx === 0) {
    if (start.x < box.x || start.x > box.x + box.w) return null;
  } else {
    const inv = 1 / dx;
    let a = (box.x - start.x) * inv;
    let b = (box.x + box.w - start.x) * inv;
    if (a > b) { const swap = a; a = b; b = swap; }
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }
  if (dy === 0) {
    if (start.y < box.y || start.y > box.y + box.h) return null;
  } else {
    const inv = 1 / dy;
    let a = (box.y - start.y) * inv;
    let b = (box.y + box.h - start.y) * inv;
    if (a > b) { const swap = a; a = b; b = swap; }
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }
  return [t0, t1];
}

/** 线段不被卡片遮住的部分（t 区间列表）。 */
export function visibleIntervals(start: Point, end: Point, boxes: Box[]): [number, number][] {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const covered: [number, number][] = [];
  for (const box of boxes) {
    const span = segmentBoxInterval(start, dx, dy, box);
    if (span !== null) covered.push(span);
  }
  if (covered.length === 0) return [[0, 1]];
  covered.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [from, to] of covered) {
    if (merged.length === 0 || from > merged[merged.length - 1][1]) merged.push([from, to]);
    else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], to);
  }
  const visible: [number, number][] = [];
  let cursor = 0;
  for (const [from, to] of merged) {
    if (from > cursor) visible.push([cursor, from]);
    cursor = Math.max(cursor, to);
    if (cursor >= 1) break;
  }
  if (cursor < 1) visible.push([cursor, 1]);
  return visible.filter(([from, to]) => to - from > 1e-6);
}

/** 线段被卡片盖住的部分（画在卡片上方点状虚线层用，与原版 hiddenIntervals 一致）。 */
export function hiddenIntervals(start: Point, end: Point, boxes: Box[]): [number, number][] {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const covered: [number, number][] = [];
  for (const box of boxes) {
    const span = segmentBoxInterval(start, dx, dy, box);
    if (span !== null) covered.push(span);
  }
  if (covered.length === 0) return [];
  covered.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [from, to] of covered) {
    if (merged.length === 0 || from > merged[merged.length - 1][1]) merged.push([from, to]);
    else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], to);
  }
  return merged
    .map(([from, to]) => [Math.max(0, from), Math.min(1, to)] as [number, number])
    .filter(([from, to]) => to - from > 1e-6);
}

export function visibleMidpoint(
  start: Point,
  end: Point,
  boxes: Box[],
): { x: number; y: number; length: number; span: [number, number] } {
  const spans = visibleIntervals(start, end, boxes);
  const total = Math.hypot(end.x - start.x, end.y - start.y);
  if (spans.length === 0) {
    return { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2, length: 0, span: [0, 1] };
  }
  let best = spans[0];
  for (const span of spans) if (span[1] - span[0] > best[1] - best[0]) best = span;
  const t = (best[0] + best[1]) / 2;
  return {
    x: start.x + (end.x - start.x) * t,
    y: start.y + (end.y - start.y) * t,
    length: (best[1] - best[0]) * total,
    span: best,
  };
}

export interface EdgeDrawSpec {
  key: string;
  start: Point;
  end: Point;
  angle: number;
  arrowX: number;
  arrowY: number;
  label: string;
  plateLeft: number;
  plateTop: number;
  plateW: number;
  plateH: number;
  arrowPoints: string;
  hiddenSpans: { x1: number; y1: number; x2: number; y2: number }[];
  /** 完全暴露在卡片外的实线段（不穿到任何卡片底下画，避免半透明卡面透出正常遮挡线）。 */
  wireSegments: { i: number; x1: number; y1: number; x2: number; y2: number; length: number; angle: number }[];
}

function subtractIntervals(base: [number, number][], cut: [number, number][]): [number, number][] {
  let out = base.map((r) => [r[0], r[1]] as [number, number]);
  for (const [c0, c1] of cut) {
    const next: [number, number][] = [];
    for (const [a0, a1] of out) {
      if (c1 <= a0 || c0 >= a1) { next.push([a0, a1]); continue; }
      if (c0 > a0) next.push([a0, c0]);
      if (c1 < a1) next.push([c1, a1]);
    }
    out = next;
  }
  return out.filter(([a, b]) => b - a > 1e-6);
}

/** 按原版 relations.js 的规则算出一组边的实线、箭头、标签底板与穿卡虚线段。 */
export function computeEdgeSpecs(
  edges: { key: string; start: Point; end: Point; label: string; fromId?: string; toId?: string }[],
  boxes: Box[],
): EdgeDrawSpec[] {
  const specs: EdgeDrawSpec[] = [];
  for (const edge of edges) {
    const { start, end } = edge;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    const anchor = visibleMidpoint(start, end, boxes);
    const plateW = Math.max(32, edge.label.length * 14);
    const plateH = 18;
    const unitX = length === 0 ? 1 : dx / length;
    const unitY = length === 0 ? 0 : dy / length;
    const normalX = -unitY;
    const normalY = unitX;
    const reach = Math.abs(normalX) * plateW / 2 + Math.abs(normalY) * plateH / 2;
    const clear = reach + 3;
    const labelX = anchor.x + normalX * clear;
    const labelY = anchor.y + normalY * clear;
    const arrowSpan = anchor.span ?? [0, 1];
    const arrowT = (arrowSpan[0] + arrowSpan[1]) / 2;
    const arrowX = start.x + dx * arrowT;
    const arrowY = start.y + dy * arrowT;
    const arrowPoints = length === 0
      ? ""
      : [
          `${arrowX + unitX * 8},${arrowY + unitY * 8}`,
          `${arrowX - unitX * 3 + normalX * 4},${arrowY - unitY * 3 + normalY * 4}`,
          `${arrowX - unitX * 3 - normalX * 4},${arrowY - unitY * 3 - normalY * 4}`,
        ].join(" ");
    // 虚线只画「被非两端卡片的第三方卡片遮挡」的区段；源卡/目标卡自身正常遮挡的部分不画虚线。
    const occluders = boxes.filter(
      (box) => box.id === undefined || (box.id !== edge.fromId && box.id !== edge.toId),
    );
    const endpointBoxes = boxes.filter(
      (box) => box.id !== undefined && (box.id === edge.fromId || box.id === edge.toId),
    );
    const onlyThirdParty = subtractIntervals(
      hiddenIntervals(start, end, occluders),
      hiddenIntervals(start, end, endpointBoxes),
    );
    const hiddenSpans = onlyThirdParty.map(([from, to]) => ({
      x1: start.x + dx * from,
      y1: start.y + dy * from,
      x2: start.x + dx * to,
      y2: start.y + dy * to,
    }));
    const wireSegments = visibleIntervals(start, end, boxes).map(([from, to], i) => ({
      i,
      x1: start.x + dx * from,
      y1: start.y + dy * from,
      x2: start.x + dx * to,
      y2: start.y + dy * to,
      length: (to - from) * length,
      angle: length === 0 ? 0 : (Math.atan2(dy, dx) * 180) / Math.PI,
    }));
    specs.push({
      key: edge.key,
      start,
      end,
      angle: length === 0 ? 0 : (Math.atan2(dy, dx) * 180) / Math.PI,
      arrowX,
      arrowY,
      label: edge.label,
      plateLeft: labelX - plateW / 2,
      plateTop: labelY - plateH / 2,
      plateW,
      plateH,
      arrowPoints,
      hiddenSpans,
      wireSegments,
    });
  }
  return specs;
}

export interface BoardViewport {
  x: number;
  y: number;
  zoom: number;
}

/** 原版 canvas-viewport.js 恢复规则：三个分量任一非有限数值即整体回默认，缩放夹在 0.25–2.5。 */
export function normalizeBoardViewport(raw: unknown): BoardViewport {
  const fallback: BoardViewport = { x: 0, y: 0, zoom: 1 };
  if (raw === null || typeof raw !== "object") return fallback;
  const row = raw as Record<string, unknown>;
  const num = (v: unknown): number => (v === null || v === "" || v === undefined ? NaN : Number(v));
  const zoom = num(row.zoom);
  const x = num(row.x);
  const y = num(row.y);
  if (!Number.isFinite(zoom) || !Number.isFinite(x) || !Number.isFinite(y)) return fallback;
  return { x, y, zoom: Math.min(BOARD_ZOOM_MAX, Math.max(BOARD_ZOOM_MIN, zoom)) };
}

export interface DashBar {
  key: string;
  cx: number;
  cy: number;
  length: number;
  angle: number;
}

/** 原版 .st-mosaic-edge-hidden（stroke-dasharray="2 6"）的逐段圆头短划，用原生 View 画而不用每帧重编码 SVG 图片。 */
export function hiddenDashBars(specs: EdgeDrawSpec[]): DashBar[] {
  const bars: DashBar[] = [];
  for (const spec of specs) {
    for (let s = 0; s < spec.hiddenSpans.length; s += 1) {
      const seg = spec.hiddenSpans[s];
      const dx = seg.x2 - seg.x1;
      const dy = seg.y2 - seg.y1;
      const length = Math.hypot(dx, dy);
      if (length <= 0) continue;
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      const ux = dx / length;
      const uy = dy / length;
      for (let t = 0, d = 0; t < length; t += 8, d += 1) {
        const dashLength = Math.min(2, length - t);
        if (dashLength <= 0.05) break;
        const mid = t + dashLength / 2;
        bars.push({
          key: `${spec.key}-h${s}-d${d}`,
          cx: seg.x1 + ux * mid,
          cy: seg.y1 + uy * mid,
          length: dashLength,
          angle,
        });
      }
    }
  }
  return bars;
}

/** 滚轮平移：内容跟随滚轮反方向移动；不写书。 */
export function panBoardViewport(vp: BoardViewport, dx: number, dy: number): BoardViewport {
  return { ...vp, x: vp.x - dx, y: vp.y - dy };
}

/** 以画布内一点为锚缩放，锚点在世界中的位置保持不动；滚轮单位已换算为像素。 */
export interface BoardZoomOptions {
  viewport: BoardViewport;
  pointerX: number;
  pointerY: number;
  deltaY: number;
  zoomMin?: number;
  zoomMax?: number;
}

/** 按倍数缩放（触控板捏合 delta 为 1 + e.delta）：以画布内一点为锚，倍率先夹在 [zoomMin, zoomMax] 内。 */
export function scaleBoardViewport(options: {
  viewport: BoardViewport;
  pointerX: number;
  pointerY: number;
  factor: number;
  zoomMin?: number;
  zoomMax?: number;
}): BoardViewport {
  const { viewport: vp, pointerX, pointerY, factor, zoomMin = BOARD_ZOOM_MIN, zoomMax = BOARD_ZOOM_MAX } = options;
  const zoom = Math.min(zoomMax, Math.max(zoomMin, vp.zoom * factor));
  const scale = zoom / vp.zoom;
  return {
    zoom,
    x: pointerX - (pointerX - vp.x) * scale,
    y: pointerY - (pointerY - vp.y) * scale,
  };
}

export function zoomBoardViewport(options: BoardZoomOptions): BoardViewport {
  const { viewport: vp, pointerX, pointerY, deltaY, zoomMin, zoomMax } = options;
  return scaleBoardViewport({
    viewport: vp,
    pointerX,
    pointerY,
    factor: Math.exp(-deltaY * 0.0065),
    zoomMin,
    zoomMax,
  });
}

const DARK_LOCAL: Record<string, string> = {
  BOARD_SHEET_BG,
  BOARD_SHEET_EDGE,
  BOARD_WALL_BG,
  BOARD_DOT_COLOR,
  BOARD_CARD_BG,
  BOARD_CARD_EDGE,
  BOARD_THREAD_COLOR,
  BOARD_THREAD_SELECTED_COLOR,
  TAB_RAIL_BG,
  CANVAS_CARD_BG,
  CANVAS_CARD_EDGE,
  CANVAS_INITIAL_COLOR,
  CARD_MENU_IDLE,
  CARD_MENU_HOVER,
  ROW_SELECTED_BG,
  ROW_HOVER_BG,
  DETAIL_PANEL_BG,
  EVIDENCE_BG,
  EMPTY_INK,
};
registerPaletteUpdater((mode: UiPaletteMode): void => {
  if (mode === "light") {
    BOARD_SHEET_BG = "rgba(255,255,255,0.74)";
    BOARD_SHEET_EDGE = "rgba(26,23,24,0.09)";
    BOARD_WALL_BG = "#f3f2f3";
    BOARD_DOT_COLOR = "rgba(26,23,24,0.22)";
    BOARD_CARD_BG = "rgba(255,255,255,0.90)";
    BOARD_CARD_EDGE = "rgba(26,23,24,0.12)";
    BOARD_THREAD_COLOR = "#373737";
    BOARD_THREAD_SELECTED_COLOR = "#c3272b";
    TAB_RAIL_BG = "rgba(26,23,24,0.04)";
    CANVAS_CARD_BG = "rgba(255,255,255,0.92)";
    CANVAS_CARD_EDGE = "rgba(26,23,24,0.12)";
    CANVAS_INITIAL_COLOR = "#1a1718";
    CARD_MENU_IDLE = "#7a7a7a";
    CARD_MENU_HOVER = "#1a1718";
    ROW_SELECTED_BG = "rgba(195,39,43,0.12)";
    ROW_HOVER_BG = "#f3f2f3";
    DETAIL_PANEL_BG = "#ffffff";
    EVIDENCE_BG = "#f3f2f3";
    EMPTY_INK = "#7a7a7a";
  } else {
    BOARD_SHEET_BG = DARK_LOCAL.BOARD_SHEET_BG;
    BOARD_SHEET_EDGE = DARK_LOCAL.BOARD_SHEET_EDGE;
    BOARD_WALL_BG = DARK_LOCAL.BOARD_WALL_BG;
    BOARD_DOT_COLOR = DARK_LOCAL.BOARD_DOT_COLOR;
    BOARD_CARD_BG = DARK_LOCAL.BOARD_CARD_BG;
    BOARD_CARD_EDGE = DARK_LOCAL.BOARD_CARD_EDGE;
    BOARD_THREAD_COLOR = DARK_LOCAL.BOARD_THREAD_COLOR;
    BOARD_THREAD_SELECTED_COLOR = DARK_LOCAL.BOARD_THREAD_SELECTED_COLOR;
    TAB_RAIL_BG = DARK_LOCAL.TAB_RAIL_BG;
    CANVAS_CARD_BG = DARK_LOCAL.CANVAS_CARD_BG;
    CANVAS_CARD_EDGE = DARK_LOCAL.CANVAS_CARD_EDGE;
    CANVAS_INITIAL_COLOR = DARK_LOCAL.CANVAS_INITIAL_COLOR;
    CARD_MENU_IDLE = DARK_LOCAL.CARD_MENU_IDLE;
    CARD_MENU_HOVER = DARK_LOCAL.CARD_MENU_HOVER;
    ROW_SELECTED_BG = DARK_LOCAL.ROW_SELECTED_BG;
    ROW_HOVER_BG = DARK_LOCAL.ROW_HOVER_BG;
    DETAIL_PANEL_BG = DARK_LOCAL.DETAIL_PANEL_BG;
    EVIDENCE_BG = DARK_LOCAL.EVIDENCE_BG;
    EMPTY_INK = DARK_LOCAL.EMPTY_INK;
  }
});
