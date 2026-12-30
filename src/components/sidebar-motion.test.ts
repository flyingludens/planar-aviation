import { expect, test } from "nsh/test";
import { Easing } from "nsh";
import { sidebarEaseOut } from "./sidebar-motion";

test("侧栏展开与收起共用 easeOut 曲线：起终值精确、先快后慢且单调、不同于旧 ease-out cubic", () => {
  expect(sidebarEaseOut(0)).toBeCloseTo(0, 6);
  expect(sidebarEaseOut(1)).toBeCloseTo(1, 6);
  expect(sidebarEaseOut(-0.5)).toBe(0);
  expect(sidebarEaseOut(2)).toBe(1);

  // 与原生 Easing.sample("easeOut") 同一条曲线（误差仅来自 256 段线性插值），且不是旧的 1-(1-t)^3。
  const nativeSamples = Easing.sample("easeOut", 5);
  for (let i = 0; i < nativeSamples.length; i += 1) {
    const t = i / 4;
    expect(Math.abs(sidebarEaseOut(t) - nativeSamples[i])).toBeLessThan(0.005);
  }
  expect(Math.abs(sidebarEaseOut(0.5) - 0.875)).toBeGreaterThan(0.03);

  // ease-out 性质：增量逐段递减（减速），前半程进度超过一半，后半程继续收敛到 1。
  const quarter = sidebarEaseOut(0.25);
  const half = sidebarEaseOut(0.5);
  const threeQuarter = sidebarEaseOut(0.75);
  expect(half).toBeGreaterThan(0.5);
  expect(quarter).toBeGreaterThan(sidebarEaseOut(0));
  const d1 = quarter - sidebarEaseOut(0);
  const d2 = half - quarter;
  const d3 = threeQuarter - half;
  expect(d1).toBeGreaterThan(d2);
  expect(d2).toBeGreaterThan(d3);
});
