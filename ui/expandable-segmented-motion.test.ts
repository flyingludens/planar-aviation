import { expect, test } from "nsh/test";
import { COLLAPSE_STYLE_RESET_MS, collapsePhaseDurations, collapsedShiftForIndex, collapsedIconOffsetInButton, expandableLabelWidth } from "./ExpandableSegmented";

test("选中项标签宽度紧凑：第2层宽度明显小于旧83px且大于文字内容宽，中文按13px足量保留不裁切", () => {
  const wMixed = expandableLabelWidth("第2层");
  expect(wMixed).toBeLessThan(75);
  expect(wMixed).toBeGreaterThan(56);
  expect(expandableLabelWidth("编码层")).toBe(73); // 34 基础 + 3*13 中文 = 73（含左右各 8px 内距）
});

test("收起胶囊两阶段参数与图标终位对齐：先撤选中样式再收回宽度；收尾与静态图标同坐标零跳动；reduceMotion 归零", () => {
  const normal = collapsePhaseDurations(false);
  expect(normal.styleResetMs).toBe(COLLAPSE_STYLE_RESET_MS);
  expect(normal.styleResetMs).toBeGreaterThan(0);
  expect(normal.collapseMs).toBeGreaterThan(0);
  expect(collapsePhaseDurations(true).styleResetMs).toBe(0);
  expect(collapsePhaseDurations(true).collapseMs).toBe(0);

  // 展开收尾时选中图标左缘（左内距 2 + 前面项占 26/项 + iconPad 5 + shift）与静态收起图标左缘完全相等
  const collapsedLeft = collapsedIconOffsetInButton();
  for (const idx of [0, 1, 2, 3, 4]) {
    const endLeft = 2 + idx * 26 + 5 + collapsedShiftForIndex(idx, 28);
    expect(endLeft).toBeCloseTo(collapsedLeft, 4);
  }
});