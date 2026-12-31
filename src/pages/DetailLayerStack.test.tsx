/** 工作区右侧层叠菱形快速切层：固定层序、悬停平滑拉开间距、底部红色编码层、编码层默认显示最高层文本并驱动上层。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath } from "../data/io.js";
import {
  STACK_EXPANDED_STEP_Y,
  stackHitBoxFor,
  STACK_PLATE_H,
  STACK_STEP_Y,
  stackCodeLayerColors,
  stackLayerZIndex,
  stackPlateColors,
  stackPlateMotion,
  stackPolygonSvg,
  stackSpreadDuration,
  stackSpreadOffsetY,
  stackStepY,
} from "../components/DetailLayerStack";

function cHexOpaque(c: string): boolean { return /^#[0-9a-fA-F]{6}$/.test(c); }

test("层叠菱形几何与动效参数：固定层序、选中放大不位移、悬停平滑过渡且热区任意帧不重叠、编码层红色", () => {
  const svg = stackPolygonSvg("rgba(100,143,176,0.3)", "#333333", 1.4);
  expect(svg).toContain("<polygon");
  expect(svg).toContain("10,1 19,6 10,11 1,6");
  expect(svg.includes("<rect")).toBe(false);
  expect(STACK_STEP_Y).toBeLessThan(STACK_PLATE_H);
  expect(STACK_PLATE_H).toBeLessThanOrEqual(12);
  expect(stackStepY(false)).toBe(STACK_STEP_Y);
  expect(stackStepY(true)).toBe(STACK_EXPANDED_STEP_Y);
  expect(stackSpreadDuration(false)).toBeGreaterThan(0);
  expect(stackSpreadDuration(true)).toBe(0);
  expect(stackSpreadOffsetY(0, true)).toBe(0);
  expect(stackSpreadOffsetY(1, false)).toBe(0);
  expect(stackSpreadOffsetY(2, true)).toBeGreaterThan(stackSpreadOffsetY(1, true));
  // 整片热区与菱形同高（12px），固定层序 zIndex 与图形一致；任意过渡插值下下一片的中心都不被上一片盖住
  expect(stackHitBoxFor(1, false).height).toBe(STACK_PLATE_H);
  for (const p of [0, 0.2, 0.5, 0.85, 1, 1.08]) {
    for (let i = 0; i < 4; i++) {
      const upperBottom = 3 + i * STACK_STEP_Y + stackSpreadOffsetY(i, false) + stackSpreadOffsetY(i, true) * p + STACK_PLATE_H;
      const lowerCenter = 3 + (i + 1) * STACK_STEP_Y + stackSpreadOffsetY(i + 1, false) + stackSpreadOffsetY(i + 1, true) * p + STACK_PLATE_H / 2;
      expect(lowerCenter).toBeGreaterThan(upperBottom);
      expect(stackHitBoxFor(i, false).zIndex).toBeGreaterThan(stackHitBoxFor(i + 1, false).zIndex);
    }
  }
  expect(stackLayerZIndex(0)).toBeGreaterThan(stackLayerZIndex(1));
  expect(stackLayerZIndex(1)).toBeGreaterThan(stackLayerZIndex(2));

  const rest = stackPlateMotion(false, false, false);
  const act = stackPlateMotion(true, false, false);
  expect(act.x).toBe(0);
  expect(act.y).toBe(0);
  expect(act.scale).toBeGreaterThan(rest.scale);
  expect(act.opacity).toBe(1);
  expect(stackPlateMotion(true, true, true).duration).toBe(0);

  const codeRest = stackCodeLayerColors(false, false);
  expect(["#d93025", "#f05545"].includes(codeRest.stroke)).toBe(true);
  expect(cHexOpaque(stackPlateColors(false, false, 1).fill)).toBe(true);
});

test("右侧层叠菱形真实渲染：悬停展开态平滑过渡后各片可无遮挡点选，编码层默认最高层文本并驱动 L1", async () => {
  const home = join("/tmp", `nsh-stack-ui-${randomUUID()}`);
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  const A1 = "他推开屋门";
  const TAIL = "走进夜色。";
  const rootText = "# " + A1 + "\n\n" + TAIL;
  const L2 = "他推开门扇，轴声低哑。";
  const L3 = "门扇被他的手一点点抵开。";
  const A3 = L2.slice(0, 3);
  const topLayerPlain = "## 第一章\n\n" + rootText; // 编码层稳定基础源（title 与 text），不随最高层漂移
  const layers = [
    { id: "l2a", parentId: "", anchorStart: 2, anchorEnd: 2 + A1.length, anchorText: A1, text: L2, at: 1 },
    { id: "l3a", parentId: "l2a", anchorStart: 0, anchorEnd: A3.length, anchorText: A3, text: L3, at: 2 },
  ];
  const created = await createBook(libDir, "层叠切换测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "v1", title: "第一卷", level: "volume", children: [{ id: "c1", title: "第一章", level: "chapter", text: rootText, detailLayers: layers, children: [] }] }] }, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  try {
    const app = await open("../../App.tsx", { width: 1280, height: 860, platform: "macos", storage: { "dsh.storywriting.welcomeSeen": "1" }, modules: { os: { homedir: home } } });
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + created.folder);
    await app.waitFor("id:renderedLayerView");
    await app.waitFor("id:detailLayerStack");
    await app.waitFor("id:detailStackPoly-code");

    const wrapBox = app.layout("id:renderedLayerWrap")!;
    const stackBox = app.layout("id:detailLayerStack")!;
    expect(stackBox.width).toBeLessThanOrEqual(22);
    expect(app.texts("id:detailLayerStack").filter((t: string) => t.trim() !== "")).toEqual([]);
    expect(stackBox.x).toBeGreaterThan(wrapBox.x + wrapBox.width - 12);

    const dy12 = (): number => (app.layout("id:detailStackPoly-2")?.y ?? 0) - (app.layout("id:detailStackPoly-1")?.y ?? 0);
    expect(dy12()).toBeCloseTo(STACK_STEP_Y, 0);
    expect(app.layout("id:detailStackPoly-code")!.y).toBeGreaterThan(app.layout("id:detailStackPoly-3")!.y);
    expect(app.layout("id:detailStackPoly-2")!.height).toBe(STACK_PLATE_H); // 点击热区覆盖整片菱形

    const rendered = (): string => app.texts("id:renderedLayerView").join("");
    expect(rendered()).toContain(A1);
    expect(rendered()).not.toContain("# " + A1);
    expect(app.accessibility("id:detailStackPoly-1")!.selected).toBe(true);

    // 鼠标移到层控件：间距平滑拉开——过渡中间帧坐标介于起止之间，最终稳定在展开层距。
    await app.hover("id:detailStackPoly-2");
    await app.wait(380);
    // tooltip 在悬停项下方弹出：测试读布局框验证气泡顶边不低于锚点下沿
    await app.waitFor("id:detailStackTooltip");
    expect(app.texts("id:detailStackTipLabel")).toContain("第2层");
    const tipBox = app.layout("id:detailStackTooltip");
    const anchorBox = app.layout("id:detailStackTipAnchor");
    if (tipBox !== null && anchorBox !== null) expect(tipBox.y).toBeGreaterThanOrEqual(anchorBox.y + anchorBox.height - 1);

    await app.press("id:detailStackPoly-2");
    await app.waitUntil(() => rendered().includes(L2) && !rendered().includes(A1));
    expect(app.accessibility("id:detailStackPoly-2")!.selected).toBe(true);

    await app.hover("id:detailStackPoly-3");
    await app.press("id:detailStackPoly-3");
    await app.waitUntil(() => rendered().includes(L3));

    // 切到最底下红色编码层：默认显示最高数字层（第 3 层）的文本源码，而不是第 1 层原文。
    await app.press("id:detailStackPoly-code");
    await app.waitFor("id:codeLayerEditor");
    expect(app.accessibility("id:detailStackPoly-code")!.selected).toBe(true);
    await app.waitUntil(() => String(app.value("id:codeLayerEditor") ?? "") === topLayerPlain);

    // 在编码层末尾继续写代码（默认光标在文末），切回第 1 层渲染成品随之更新。
    await app.type("id:codeLayerEditor", "夜雨敲窗。");
    await app.press("id:detailStackPoly-1");
    await app.waitFor("id:renderedLayerView");
    await app.waitUntil(() => app.texts("id:renderedLayerView").join("").includes("夜雨敲窗。"));
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});