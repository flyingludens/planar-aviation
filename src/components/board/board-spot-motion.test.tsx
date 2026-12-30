import { expect, open, test } from "nsh/test";
import { boardSpotEase } from "./board-spot-motion";

test("卡片位置缓动曲线：起终值精确、减速递增且符合 emphasized-decelerate 特征", () => {
  expect(boardSpotEase(0)).toBeCloseTo(0, 6);
  expect(boardSpotEase(1)).toBeCloseTo(1, 6);
  expect(boardSpotEase(0.5)).toBeGreaterThan(0.75);
  expect(boardSpotEase(0.5)).toBeLessThan(1);
});

test("被挤开卡片按多帧插值滑到新格而非瞬间跳变，拖拽中的卡立即跟手", async () => {
  const app = await open("../../../App.tsx", {
    width: 500, height: 400, platform: "macos", clock: {},
    host: { params: { fixture: "board-spot-motion" } },
  });
  await app.waitFor("id:spotBox");
  const readLog = (): number[] => (app.texts("id:spotLog")[0] ?? "").split(",").filter(Boolean).map(Number);
  // 去掉首帧重复，只保留实际渲染值序列。
  const distinct = (arr: number[]): number[] => arr.filter((v, i) => i === 0 || v !== arr[i - 1]);

  await app.press("id:spotStepTarget");
  const seq = distinct(readLog());
  expect(seq.length).toBeGreaterThan(3);
  expect(seq[0]).toBeCloseTo(20, 1);
  for (let i = 1; i < seq.length; i += 1) expect(seq[i]).toBeGreaterThanOrEqual(seq[i - 1]);
  // 存在严格落在起点与终点之间的中间位置帧。
  expect(seq.slice(1, -1).some((v) => v > 20 && v < 140)).toBe(true);
  expect(seq[seq.length - 1]).toBeCloseTo(140, 1);

  // 切换为拖拽中的卡：再步进一次立即跳到新目标 260，中间不产生插值帧。
  await app.press("id:spotToggleDrag");
  const before = distinct(readLog()).length;
  await app.press("id:spotStepTarget");
  const afterSeq = distinct(readLog()).slice(before);
  expect(afterSeq).toEqual([260]);
});
