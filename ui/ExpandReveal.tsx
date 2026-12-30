/**
 * 原地展开共享动效：内容挂载时从 opacity 0、上移 -4px 过渡到正常位置（200ms 玻璃缓出曲线）。
 * 各列表/详情行共用同一展开组件保证动效一致；reduceMotion 直接到位、过渡时长 0。
 */
import type { JSX } from "nsh";
import { View, cleanup, effect, reduceMotion, signal } from "nsh";
import { EASE_GLASS_STANDARD } from "../src/components/ui-tokens";

export const EXPAND_DURATION_MS = 200;

export function ExpandReveal(props: { testID?: string; children?: JSX.Element }): JSX.Element {
  const entered = signal(reduceMotion());
  let timer: ReturnType<typeof setTimeout> | null = null;
  effect(() => {
    if (reduceMotion()) {
      entered.set(true);
      return;
    }
    timer = setTimeout(() => {
      timer = null;
      entered.set(true);
    }, 16);
  });
  cleanup(() => {
    if (timer !== null) clearTimeout(timer);
  });
  return (
    <View
      testID={props.testID}
      style={{
        opacity: entered() ? 1 : 0,
        transform: [{ translateY: entered() ? 0 : -4 }],
        transitionProperty: "opacity, transform",
        transitionDuration: reduceMotion() ? 0 : EXPAND_DURATION_MS,
        transitionTimingFunction: EASE_GLASS_STANDARD,
      }}
    >
      {props.children}
    </View>
  );
}
