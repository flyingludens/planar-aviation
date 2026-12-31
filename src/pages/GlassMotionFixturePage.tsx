/** 测试夹具：在手动时钟下用内部定时器制造真正重叠的主题切换，并记录每次实际换色提交与同步换色结果（fixture = "glass-motion"）。 */
import type { JSX } from "nsh";
import { Text, View, effect, signal, untracked } from "nsh";
import { appearanceMode, paletteEpoch, setAppearanceMode } from "../store/ui";
import { BG_PAGE } from "../components/ui-tokens";

export function GlassMotionFixturePage(): JSX.Element {
  const commits = signal<string[]>([]);
  const immediateBg = signal("");

  // 每次调色板真正提交（paletteEpoch 变化）时记录当时的页面底色：能抓出连点时旧请求插队造成的错误中间换色。
  effect(() => {
    paletteEpoch();
    untracked(() => { commits.set([...commits(), BG_PAGE.toLowerCase()]); });
  });

  const runOverlappingSwitches = (): void => {
    commits.set([]);
    setAppearanceMode("light");
    setTimeout(() => setAppearanceMode("dark"), 40);
    setTimeout(() => setAppearanceMode("light"), 80);
  };

  const runSingleSwitchSyncProbe = (): void => {
    setAppearanceMode("light");
    // 同步读下一行：若走了异步淡出分支，此处仍是旧深色；只有立即分支已把 BG_PAGE 更新为浅色。
    immediateBg.set(BG_PAGE.toLowerCase());
  };

  return (
    <View style={{ width: 360, height: 240, backgroundColor: BG_PAGE }}>
      <View testID="fxRapidRace" role="button" accessibilityLabel="连续重叠切换" onPress={runOverlappingSwitches} style={{ width: 60, height: 24 }} />
      <View testID="fxSyncProbe" role="button" accessibilityLabel="单次切换同步探针" onPress={runSingleSwitchSyncProbe} style={{ width: 60, height: 24 }} />
      <Text testID="fxCommits">{commits().join(",")}</Text>
      <Text testID="fxImmediateBg">{immediateBg()}</Text>
      <Text testID="fxMode">{appearanceMode()}</Text>
    </View>
  );
}
