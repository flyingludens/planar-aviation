/**
 * 侧栏宽度展开/收起的共享动效。
 * NSH 的布局模型不接受把 AnimatedValue 直接绑定到 width，因此用短时缓动逐帧更新宽度，
 * 同时把内容保持固定设计宽度并裁切，避免动画过程中文字换行重排。
 * 动画结束后才卸载侧栏；减少动态效果开启时直接切到终态。
 */
import { Easing, cleanup, effect, reduceMotion, signal, untracked } from "nsh";
import type { Signal } from "nsh";
import { SIDEBAR_SLIDE_MS } from "./ui-tokens";

// 直接采样 NSH 原生实现的 "easeOut" 曲线（一次采样、逐段线性插值），展开与收起共用同一条过渡曲线。
const EASE_OUT_SAMPLES = Easing.sample("easeOut", 257);

/** easeOut 曲线在 [0,1] 上的进度值；超出范围先夹到 0/1。 */
export function sidebarEaseOut(progress: number): number {
  const p = Math.min(1, Math.max(0, progress));
  const pos = p * (EASE_OUT_SAMPLES.length - 1);
  const i = Math.min(EASE_OUT_SAMPLES.length - 2, Math.floor(pos));
  const frac = pos - i;
  return EASE_OUT_SAMPLES[i] + (EASE_OUT_SAMPLES[i + 1] - EASE_OUT_SAMPLES[i]) * frac;
}

export interface SidebarMotion {
  width: Signal<number>;
  mounted: Signal<boolean>;
  /** 展开/收起缓动进行中；用于忽略受控尺寸动画触发的 onResize 回调。 */
  animating: Signal<boolean>;
}

export function createSidebarMotion(
  open: () => boolean,
  expandedWidth: number | (() => number),
): SidebarMotion {
  const expanded = (): number => (typeof expandedWidth === "function" ? expandedWidth() : expandedWidth);
  const width = signal(open() ? expanded() : 0);
  const mounted = signal(open());
  const animating = signal(false);
  let timer: ReturnType<typeof setInterval> | null = null;
  let from = width();
  let to = from;
  let startedAt = 0;
  let onDone: (() => void) | null = null;

  const stop = (): void => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  const animateTo = (target: number, done?: () => void): void => {
    stop();
    const current = width();
    if (reduceMotion() || Math.abs(current - target) < 0.5) {
      animating.set(false);
      width.set(target);
      if (done !== undefined) done();
      return;
    }
    animating.set(true);
    from = current;
    to = target;
    startedAt = Date.now();
    onDone = done ?? null;
    const tick = (): void => {
      const progress = Math.min(1, (Date.now() - startedAt) / SIDEBAR_SLIDE_MS);
      const eased = sidebarEaseOut(progress);
      width.set(from + (to - from) * eased);
      if (progress >= 1) {
        stop();
        animating.set(false);
        const finish = onDone;
        onDone = null;
        if (finish !== null) finish();
      }
    };
    timer = setInterval(tick, 16);
    tick();
  };

  effect(() => {
    const isOpen = open();
    // 让 reduceMotion 成为依赖：系统偏好变化时立即落到终态。
    const reduced = reduceMotion();
    untracked(() => {
      if (isOpen) {
        mounted.set(true);
        animateTo(expanded());
      } else {
        animateTo(0, () => {
          if (!open()) mounted.set(false);
        });
      }
    });
  });

  cleanup(() => {
    stop();
  });

  return { width, mounted, animating };
}
