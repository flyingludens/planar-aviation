/** 模型档位轴组件测试夹具：由 App.tsx 按启动参数挂载，避免测试再建第二个 mount 入口。 */
import type { JSX } from "nsh";
import { View, signal } from "nsh";
import { ModelEffortAxis } from "../components/ModelEffortAxis";

export function ModelEffortFixturePage(): JSX.Element {
  const value = signal("");
  return (
    <View testID="probeRoot" style={{ padding: 20, width: 340 }}>
      <ModelEffortAxis
        testID="probeEffort"
        levels={() => [
          { id: "low", name: "低" },
          { id: "high", name: "高" },
        ]}
        valueOf={() => value()}
        onPick={({ id }) => value.set(id)}
      />
    </View>
  );
}
