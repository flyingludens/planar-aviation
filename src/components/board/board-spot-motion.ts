/**
 * 关系网卡片位置过渡（原版 cards.css.js .st-mosaic-card 的 left/top transition 语义）：
 * 被挤开的卡片在 DURATION_QUICK（150ms）内沿 EASE_DECELERATE_SOFT（cubic-bezier(0.05,0.7,0.1,1)）滑到新格；
 * 正被拖拽的那张卡直接跟随目标位置、不做过渡，避免鼠标拖出残影；松手落格也走同一段短缓动吸附到网格。
 * 用原生 requestAnimationFrame 与帧时间戳推进，同目标移动不重启动画；开启系统「减少动态效果」时立即落位。
 */
import { Easing, cleanup, effect, reduceMotion, signal, untracked } from "nsh";
import { DURATION_QUICK, EASE_DECELERATE_SOFT } from "../ui-tokens";

export interface SpotPoint {
  x: number;
  y: number;
}

// EASE_DECELERATE_SOFT 形如 "cubic-bezier(0.05, 0.7, 0.1, 1)"；取出四个控制点交给原生 Easing.sample 采样一次。
const BEZIER_COEFFS = (EASE_DECELERATE_SOFT.match(/-?\d+(?:\.\d+)?/g) ?? [0.05, 0.7, 0.1, 1]).map(Number) as [number, number, number, number];
const CURVE_SAMPLES = Easing.sample(BEZIER_COEFFS, 65);

/** 过渡进度 [0,1] 对应的缓动后进度；用于测试与逐帧插值。 */
export function boardSpotEase(progress: number): number {
  const p = Math.min(1, Math.max(0, progress));
  const pos = p * (CURVE_SAMPLES.length - 1);
  const i = Math.min(CURVE_SAMPLES.length - 2, Math.floor(pos));
  const frac = pos - i;
  return CURVE_SAMPLES[i] + (CURVE_SAMPLES[i + 1] - CURVE_SAMPLES[i]) * frac;
}

/**
 * 为一张卡创建平滑位置读取器：target() 坐标变化时从当前显示位置缓动到新坐标，isDraggingSelf() 时立即跟随。
 * 返回的函数是响应式信号读取器，卡片/图钉/连线读取它会自动订阅更新。
 */
export function createBoardSpotMotion(target: () => SpotPoint, isDraggingSelf: () => boolean): () => SpotPoint {
  const initial = target();
  const pos = signal<SpotPoint>({ x: initial.x, y: initial.y });
  let cur: SpotPoint = { x: initial.x, y: initial.y };
  let lastTo: SpotPoint | null = null;
  let raf: number | null = null;
  const stop = (): void => {
    if (raf !== null) {
      cancelAnimationFrame(raf);
      raf = null;
    }
  };
  cleanup(stop);

  effect(() => {
    const next = target();
    const selfDrag = isDraggingSelf();
    const reduced = reduceMotion();
    untracked(() => {
      const changed = lastTo === null || next.x !== lastTo.x || next.y !== lastTo.y;
      if (!changed && raf === null) return;
      stop();
      lastTo = { x: next.x, y: next.y };
      if (selfDrag || reduced || Math.hypot(next.x - cur.x, next.y - cur.y) < 0.5) {
        cur = { x: next.x, y: next.y };
        pos.set({ ...cur });
        return;
      }
      const from = { ...cur };
      const to = { x: next.x, y: next.y };
      let startTime: number | null = null;
      const frame = (time: number): void => {
        if (startTime === null) startTime = time;
        const p = Math.min(1, (time - startTime) / DURATION_QUICK);
        const eased = boardSpotEase(p);
        cur = { x: from.x + (to.x - from.x) * eased, y: from.y + (to.y - from.y) * eased };
        pos.set({ ...cur });
        if (p < 1) raf = requestAnimationFrame(frame);
        else raf = null;
      };
      raf = requestAnimationFrame(frame);
    });
  });

  return pos;
}
