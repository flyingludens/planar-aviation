/**
 * 鼠标周围汉字点阵（原版 src/client/panel/glyph-field.js + glyph-field.css.js）：
 * - 24px 网格上半径 130 内的格子，按稳定哈希 (col*73856093)^(row*19349663) 决定字符（含原版第 60 项 'translate'）、
 *   三档墨色（accent n%16===0 / primary n%4===0 / secondary 其余）、倾斜角 ry=(n%20)-10、rx=((n>>>4)%10)-5、延迟 (n%5)*24ms；
 *   n%3===0 的格子留空。
 * - 固定 220 槽位池：active Map + idle 栈，与原版分配/释放顺序完全一致。
 * - 原版 CSS 行为拆解：
 *   打开（data-on=true）→ 播放 st-glyph-flip（380ms cubic-bezier(.2,.7,.2,1)，both 填充，延迟 --st-glyph-delay），
 *   从 rotateX(rx+18) rotateY(ry-100) scale(.7) opacity 0 到 rotateX(rx) rotateY(ry) scale(1) opacity 1。
 *   关闭（data-on=false）→ CSS transition 只声明了 opacity 380ms ease，transform 不在 transition 列表里，
 *   所以角度与缩放「瞬间」回到 rotateX(rx) rotateY(ry-82) scale(.72)，只有 opacity 在 380ms 内淡出。
 *   这里用 activeFlag（0/1 瞬时 set）在「打开姿态」与「关闭姿态」之间切换，progress 跑 380ms 翻转，fade 跑透明度。
 * - 原版外层的 radial-gradient mask（0–70% 不透明，70–100% 透明）在 GPUI 上不绘制 maskImage，
 *   改为把同一衰减系数乘到每个 24×24 槽位外框的 opacity 上（外框含清底背景与字形，与原版 mask 作用于整层等价）；
 *   槽位下方的清底盘 .st-glyph-field::before 用一块 260×260 跟手 radial-gradient View 实现，opacity 100ms 过渡。
 */
import type { JSX } from "nsh";
import { AnimatedValue, Easing, Image, Text, View, cleanup, effect, signal } from "nsh";
import type { Signal } from "nsh";
import { svgUri } from "./canvas-svgs";
import {
  BG_PAGE,
  CANVAS_GRID,
  DURATION_FAST,
  EASE_STANDARD,
  GLYPH_BLUR,
  GLYPH_CONTENT_PAD,
  GLYPH_DEPTH,
  GLYPH_DEPTH_Y,
  GLYPH_FLIP_MS,
  GLYPH_INK,
  GLYPH_INK_ACCENT,
  GLYPH_INK_PRIMARY,
  GLYPH_LINE_HEIGHT,
  GLYPH_PERSPECTIVE,
  GLYPH_RADIUS,
  GLYPH_SIZE,
  GLYPH_SLOT_COUNT,
  GLYPH_Z,
} from "./ui-tokens";
import { SERIF_FONT } from "./serif-font";

/** 原版 glyph-field.js:11-16 原样数组（第 60 项确实就是字符串 'translate'，改动会让 n % length 全部错位）。 */
export const GLYPHS: readonly string[] = [
  '位', '面', '飞', '行', '山', '川', '风', '月', '云', '雨', '灯', '书', '纸', '墨',
  '夜', '星', '海', '舟', '花', '木', '光', '影', '梦', '路', '门', '窗',
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'K', 'M', 'N', 'R', 'S', 'T', 'W', 'X', 'Y', 'Z',
  'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'k', 'm', 'n', 'r', 's', 'translate', 'w', 'x', 'y', 'z',
];

export interface GlyphBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GlyphPointer {
  x: number;
  y: number;
}

type GlyphTone = "secondary" | "primary" | "accent";

interface SlotSpec {
  on: boolean;
  /** 每次槽位被新格子占用时递增，用于区分「新占用重播翻转」与「同格只更新模糊状态」。 */
  seq: number;
  key: string;
  x: number;
  y: number;
  char: string;
  tone: GlyphTone;
  rx: number;
  ry: number;
  delay: number;
  content: boolean;
}

const pointerSig = signal<GlyphPointer | null>(null);
/** 当前指针位置（相对欢迎页左上角），供局部提亮圆点层读取。 */
export const glyphPointer = pointerSig;

const GLYPH_CLEAR_DISC_URI = (() => {
  const r = GLYPH_RADIUS;
  const stops: string[] = [];
  for (let i = 0; i <= 20; i += 1) {
    const f = 0.7 + (i / 20) * 0.3;
    const op = 1 - i / 20;
    stops.push(`<stop offset="${(f * 100).toFixed(1)}%" stop-color="#000000" stop-opacity="${op.toFixed(3)}"/>`);
  }
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r * 2} ${r * 2}" width="${r * 2}" height="${r * 2}"><defs><radialGradient id="g">${stops.join("")}</radialGradient></defs><circle cx="${r}" cy="${r}" r="${r}" fill="url(#g)"/></svg>`);
})();

const clearVisibleSig = signal(false);
const contentBoxesSig = signal<readonly GlyphBox[]>([]);

/** 指针移动入口：WelcomePage 的 onMouseMove / onMouseLeave 与离屏测试探针共用同一入口。 */
export function setGlyphPointer(point: GlyphPointer | null): void {
  pointerSig.set(point);
  clearVisibleSig.set(point !== null);
  if (point === null) {
    if (scheduledFrame !== null) {
      clearTimeout(scheduledFrame);
      scheduledFrame = null;
    }
    releaseAll();
    return;
  }
  scheduleDraw();
}

export function setGlyphContentBoxes(boxes: readonly GlyphBox[]): void {
  contentBoxesSig.set(boxes.map((b) => ({ ...b })));
  if (pointerSig() !== null) scheduleDraw();
}

/** 原版 hashCell(col, row)：稳定无符号 32 位哈希。 */
export function hashGlyphCell(col: number, row: number): number {
  let value = (col * 73856093) ^ (row * 19349663);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return value >>> 0;
}

/** 原版遮罩衰减：circle 130px，0–70% 为 1，70–100% 线性降到 0。 */
function featherAtDistance(dist: number): number {
  const inner = GLYPH_RADIUS * 0.7;
  if (dist <= inner) return 1;
  if (dist >= GLYPH_RADIUS) return 0;
  return (GLYPH_RADIUS - dist) / (GLYPH_RADIUS - inner);
}

function contentUnder(x: number, y: number, boxes: readonly GlyphBox[]): boolean {
  return boxes.some((box) => {
    const left = box.x - GLYPH_CONTENT_PAD;
    const right = box.x + box.width + GLYPH_CONTENT_PAD;
    const top = box.y - GLYPH_CONTENT_PAD;
    const bottom = box.y + box.height + GLYPH_CONTENT_PAD;
    return x >= left && x <= right && y >= top && y <= bottom;
  });
}

interface PoolEntry {
  spec: SlotSpec;
  sig: Signal<SlotSpec>;
}

const makeEmptySpec = (): SlotSpec => ({
  on: false,
  seq: 0,
  key: "",
  x: -999,
  y: -999,
  char: "",
  tone: "secondary",
  rx: 0,
  ry: 0,
  delay: 0,
  content: false,
});

const pool: PoolEntry[] = [];
for (let slotIndex = 0; slotIndex < GLYPH_SLOT_COUNT; slotIndex += 1) {
  const spec = makeEmptySpec();
  pool.push({ spec, sig: signal(spec) });
}
const activeMap = new Map<string, PoolEntry>();
const idleStack: PoolEntry[] = [...pool].reverse();
let seqCounter = 0;
let scheduledFrame: ReturnType<typeof setTimeout> | null = null;

function releaseEntry(entry: PoolEntry): void {
  if (activeMap.get(entry.spec.key) !== entry) return;
  activeMap.delete(entry.spec.key);
  entry.spec = { ...entry.spec, on: false };
  entry.sig.set(entry.spec);
  idleStack.push(entry);
}

function releaseAll(): void {
  for (const entry of [...activeMap.values()]) releaseEntry(entry);
}

function drawNow(): void {
  scheduledFrame = null;
  const pt = pointerSig();
  if (pt === null) return;
  const cell = CANVAS_GRID;
  const radius = GLYPH_RADIUS;
  const boxes = contentBoxesSig();
  const firstCol = Math.floor((pt.x - radius) / cell);
  const lastCol = Math.floor((pt.x + radius) / cell);
  const firstRow = Math.floor((pt.y - radius) / cell);
  const lastRow = Math.floor((pt.y + radius) / cell);
  const wanted = new Set<string>();

  for (let row = firstRow; row <= lastRow; row += 1) {
    for (let col = firstCol; col <= lastCol; col += 1) {
      const cx = (col + 0.5) * cell;
      const cy = (row + 0.5) * cell;
      if ((cx - pt.x) ** 2 + (cy - pt.y) ** 2 > radius ** 2) continue;
      const key = `${col}:${row}`;
      wanted.add(key);
      const existing = activeMap.get(key);
      if (existing !== undefined) {
        const content = contentUnder(cx, cy, boxes);
        if (existing.spec.content !== content) {
          existing.spec = { ...existing.spec, content };
          existing.sig.set(existing.spec);
        }
        continue;
      }
      const n = hashGlyphCell(col, row);
      if (n % 3 === 0) continue;
      const entry = idleStack.pop();
      if (entry === undefined) continue;
      const next: SlotSpec = {
        on: true,
        seq: (seqCounter += 1),
        key,
        x: Math.round(col * cell),
        y: Math.round(row * cell),
        char: GLYPHS[n % GLYPHS.length],
        tone: n % 16 === 0 ? "accent" : n % 4 === 0 ? "primary" : "secondary",
        rx: ((n >>> 4) % 10) - 5,
        ry: (n % 20) - 10,
        delay: (n % 5) * 24,
        content: contentUnder(cx, cy, boxes),
      };
      entry.spec = next;
      activeMap.set(key, entry);
      entry.sig.set(next);
    }
  }

  for (const [key, entry] of [...activeMap]) {
    if (!wanted.has(key)) releaseEntry(entry);
  }
}

function scheduleDraw(): void {
  if (scheduledFrame !== null) return;
  scheduledFrame = setTimeout(drawNow, 16);
}

function toneColor(tone: GlyphTone): string {
  if (tone === "accent") return GLYPH_INK_ACCENT;
  if (tone === "primary") return GLYPH_INK_PRIMARY;
  return GLYPH_INK;
}

function GlyphSlotView(props: { poolIndex: number }): JSX.Element {
  const entry = pool[props.poolIndex];
  let lastRenderedOn = false;
  let lastSeq = -1;

  const activeFlag = new AnimatedValue(0);
  const progress = new AnimatedValue(0);
  const fade = new AnimatedValue(0);
  const rxBase = new AnimatedValue(0);
  const ryBase = new AnimatedValue(0);

  // activeFlag=1 时角度走 progress 插值；activeFlag 跳回 0（瞬时）时角度立即落回收起姿态 rx / ry-82 / scale .72。
  const invFlag = activeFlag.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const openRxOffset = progress.interpolate({ inputRange: [0, 1], outputRange: [18, 0] });
  const openRyOffset = progress.interpolate({ inputRange: [0, 1], outputRange: [-100, 0] });
  const openScale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] });

  const rxExpr = rxBase.add(openRxOffset.mul(activeFlag));
  const ryExpr = ryBase.add(openRyOffset.mul(activeFlag)).add(invFlag.mul(-82));
  const scaleExpr = openScale.mul(activeFlag).add(invFlag.mul(0.72));

  const stopAll = (): void => {
    void progress.stop();
    void fade.stop();
  };

  effect(() => {
    const spec = entry.sig();
    const ptNow = pointerSig();
    const distNow = ptNow === null ? Number.POSITIVE_INFINITY : Math.hypot(spec.x + CANVAS_GRID * 0.5 - ptNow.x, spec.y + CANVAS_GRID * 0.5 - ptNow.y);
    outerOpacity.set(ptNow === null ? 0 : featherAtDistance(distNow));
    const isOpen = spec.on;
    const freshAssign = isOpen && (spec.seq !== lastSeq || !lastRenderedOn);
    lastRenderedOn = isOpen;
    lastSeq = spec.seq;

    if (isOpen) {
      if (freshAssign) {
        stopAll();
        rxBase.set(spec.rx);
        ryBase.set(spec.ry);
        activeFlag.set(1);
        progress.set(0);
        fade.set(0);
        void progress.timing(1, {
          duration: GLYPH_FLIP_MS,
          delay: spec.delay,
          easing: Easing.bezier(0.2, 0.7, 0.2, 1),
        });
        void fade.timing(1, {
          duration: GLYPH_FLIP_MS,
          delay: spec.delay,
          easing: Easing.bezier(0.2, 0.7, 0.2, 1),
        });
      } else {
        rxBase.set(spec.rx);
        ryBase.set(spec.ry);
      }
    } else {
      // 失活：activeFlag 立即归 0（角度瞬间回到 rx / ry-82 / scale .72），只有 fade 在 380ms ease 淡出。
      stopAll();
      rxBase.set(spec.rx);
      ryBase.set(spec.ry);
      activeFlag.set(0);
      void fade.timing(0, { duration: GLYPH_FLIP_MS, easing: Easing.ease });
    }
  });

  cleanup(stopAll);

  // 每个槽位的边缘羽化系数也放进信号：指针移动时只更新 220 个小数字信号，style 里直接读信号即可响应。
  const outerOpacity = new AnimatedValue(0);

  return (
    <View
      testID={`glyphSlot-${props.poolIndex}`}
      style={{
        position: "absolute",
        left: entry.sig().x,
        top: entry.sig().y,
        width: CANVAS_GRID,
        height: CANVAS_GRID,
        backgroundColor: entry.sig().on ? BG_PAGE : "transparent",
        opacity: outerOpacity,
        pointerEvents: "none",
      }}
    >
      <View
        style={{
          position: "absolute",
          left: -GLYPH_BLUR * 2,
          top: -GLYPH_BLUR * 2,
          width: CANVAS_GRID + GLYPH_BLUR * 4,
          height: CANVAS_GRID + GLYPH_BLUR * 4,
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "none",
        }}
      >
        <Text
          testID={`glyphFace-${props.poolIndex}`}
          style={{
            width: CANVAS_GRID + GLYPH_BLUR * 4,
            height: CANVAS_GRID + GLYPH_BLUR * 4,
            textAlign: "center",
            fontFamily: SERIF_FONT,
            fontSmoothing: "antialiased",
            fontSize: GLYPH_SIZE,
            lineHeight: GLYPH_LINE_HEIGHT,
            fontWeight: 400,
            color: toneColor(entry.sig().tone),
            textShadow: [{ x: 0, y: GLYPH_DEPTH_Y, blur: 0, color: GLYPH_DEPTH }],
            opacity: fade,
            filter: entry.sig().content ? `blur(${GLYPH_BLUR}px)` : "none",
            transform: [
              { perspective: GLYPH_PERSPECTIVE },
              { rotateX: rxExpr },
              { rotateY: ryExpr },
              { scale: scaleExpr },
            ],
          }}
        >
          {entry.sig().char}
        </Text>
      </View>
    </View>
  );
}


/** 只读导出当前处于点亮状态（data-on=true）的槽位快照，供探针与测试直接断言，不依赖透明度或文本扫描。 */
export interface ActiveGlyphSlot {
  key: string;
  x: number;
  y: number;
  char: string;
  tone: GlyphTone;
  content: boolean;
}

export function getActiveGlyphSlots(): ActiveGlyphSlot[] {
  return [...activeMap.values()].map((entry) => ({
    key: entry.spec.key,
    x: entry.spec.x,
    y: entry.spec.y,
    char: entry.spec.char,
    tone: entry.spec.tone,
    content: entry.spec.content,
  }));
}

export function GlyphField(): JSX.Element {
  return (
    <View
      testID="glyphField"
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
        overflow: "hidden",
        zIndex: GLYPH_Z,
        pointerEvents: "none",
      }}
    >
      {/* 清底盘（对应 .st-glyph-field::before）：260×260 跟手径向渐变，0–70% 盖实底 #000000，100ms 淡入淡出。 */}
      <View
        testID="glyphClearDisc"
        style={{
          position: "absolute",
          left: (pointerSig()?.x ?? -999) - GLYPH_RADIUS,
          top: (pointerSig()?.y ?? -999) - GLYPH_RADIUS,
          width: GLYPH_RADIUS * 2,
          height: GLYPH_RADIUS * 2,
          opacity: clearVisibleSig() ? 1 : 0,
          transitionProperty: "opacity",
          transitionDuration: DURATION_FAST,
          transitionTimingFunction: EASE_STANDARD,
          pointerEvents: "none",
        }}
      >
        <Image accessibilityElementsHidden src={GLYPH_CLEAR_DISC_URI} style={{ width: GLYPH_RADIUS * 2, height: GLYPH_RADIUS * 2 }} />
      </View>
      <Each of={pool} key="index">
        {(item, index) => <GlyphSlotView poolIndex={index()} />}
      </Each>
    </View>
  );
}
