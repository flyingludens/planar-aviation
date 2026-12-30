/**
 * 日间/深色主题切换的玻璃交叉淡化编排：
 * 旧配色先按加速曲线淡出 → 完全透明时一次性应用调色板并重挂窗口内内容 → 新配色按玻璃缓动曲线淡入。
 * 连点时用序号作废上一轮过渡（旧 Promise 完成后不再触碰透明度或配色），并兜底恢复 opacity=1，
 * 保证任何时序下界面都不会卡在半透明。reduced motion 或启动恢复时立即切换不播动画。
 */
import { Animated, AnimatedValue, Easing, reduceMotion } from "nsh";

export const THEME_FADE_OUT_MS = 140;
export const THEME_FADE_IN_MS = 240;
const EASE_FADE_OUT = Easing.bezier(0.4, 0, 1, 1);
const EASE_FADE_IN = Easing.bezier(0.22, 1, 0.36, 1);

const themeFade = new AnimatedValue(1);
let switchSeq = 0;
let activeOut: { stop(): void } | null = null;
let safetyTimer: ReturnType<typeof setTimeout> | null = null;

export function themeFadeValue(): AnimatedValue {
  return themeFade;
}

export function animateThemeChange(commit: () => void, opts?: { immediate?: boolean }): void {
  const seq = ++switchSeq;
  activeOut?.stop();
  activeOut = null;
  if (safetyTimer !== null) {
    clearTimeout(safetyTimer);
    safetyTimer = null;
  }
  if (opts?.immediate === true || reduceMotion()) {
    commit();
    themeFade.set(1);
    return;
  }

  safetyTimer = setTimeout(() => {
    if (seq === switchSeq) {
      safetyTimer = null;
      themeFade.set(1);
    }
  }, THEME_FADE_OUT_MS + THEME_FADE_IN_MS + 260);

  const out = Animated.timing(themeFade, {
    toValue: 0,
    duration: THEME_FADE_OUT_MS,
    easing: EASE_FADE_OUT,
  });
  activeOut = out;
  void out.start().then(() => {
    if (seq !== switchSeq) return;
    activeOut = null;
    commit();
    themeFade.set(0);
    void Animated.timing(themeFade, {
      toValue: 1,
      duration: THEME_FADE_IN_MS,
      easing: EASE_FADE_IN,
    }).start().then(() => {
      if (seq === switchSeq) themeFade.set(1);
    }).catch(() => {
      if (seq === switchSeq) themeFade.set(1);
    });
  }).catch(() => {
    if (seq !== switchSeq) return;
    commit();
    themeFade.set(1);
  });
}
