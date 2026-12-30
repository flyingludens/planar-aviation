/** 测试夹具：直接驱动被挤开卡片的位置缓动引擎并记录每帧实际位置（host.params.fixture = "board-spot-motion"）。 */
import type { JSX } from "nsh";
import { Text, View, effect, signal, untracked } from "nsh";
import { createBoardSpotMotion } from "../components/board/board-spot-motion";

export function BoardSpotMotionFixturePage(): JSX.Element {
  const target = signal({ x: 20, y: 20 });
  const draggingSelf = signal(false);
  const pos = createBoardSpotMotion(() => target(), () => draggingSelf());
  const log = signal<number[]>([]);
  effect(() => {
    const x = pos().x;
    untracked(() => { log.set([...log(), Math.round(x * 1000) / 1000]); });
  });
  const step = (): void => target.set({ x: target().x + 120, y: target().y + 40 });
  return (
    <View style={{ width: 500, height: 400 }}>
      <View testID="spotStepTarget" role="button" accessibilityLabel="步进目标位置" onPress={step} style={{ width: 40, height: 24 }} />
      <View
        testID="spotToggleDrag"
        role="button"
        accessibilityLabel="切换拖拽跟随"
        onPress={() => draggingSelf.set(!draggingSelf())}
        style={{ width: 40, height: 24 }}
      />
      <View testID="spotBox" style={{ position: "absolute", left: pos().x, top: pos().y, width: 40, height: 40 }} />
      <Text testID="spotLog">{log().join(",")}</Text>
    </View>
  );
}
