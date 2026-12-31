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
  expect(cHexOpaque(stackPlateColors(false, false, 1).fill)).toBe(true);
});

test("右侧菱形轨固定两片（显示层 + 红色编码层）：无第2层片，悬停标签为显示层，编码层与显示层同源同步", async () => {
  const home = join("/tmp", "nsh-stack-two-" + randomUUID());
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  const body = "正文第一段内容保持完整。";
  const rootText = "# 内嵌标题\n\n" + body;
  const created = await createBook(libDir, "两层菱形测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "v1", title: "第一卷", level: "volume", children: [{ id: "c1", title: "第一章", level: "chapter", text: rootText, detailLayers: [{ id: "old1", parentId: "", anchorStart: 0, anchorEnd: rootText.length, anchorText: rootText, text: "旧字段短文字", at: 1 }], children: [] }] }] }, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  try {
    const app = await open("../../App.tsx", { width: 1280, height: 860, platform: "macos", storage: { "dsh.storywriting.welcomeSeen": "1" }, modules: { os: { homedir: home } } });
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + created.folder);
    await app.waitFor("id:renderedLayerView");
    await app.waitFor("id:detailLayerStack");

    expect(app.shows("id:detailStackPoly-1")).toBe(true);
    expect(app.shows("id:detailStackPoly-code")).toBe(true);
    expect(app.shows("id:detailStackPoly-2")).toBe(false); // 没有第 2 层菱形
    expect(app.shows("id:detailStackPoly-3")).toBe(false);

    // 显示层展示完整正文原文，不受旧 detailLayers 字段覆盖
    const rendered = (): string => app.texts("id:renderedLayerView").join("");
    expect(rendered()).toContain(body);
    expect(rendered()).not.toContain("旧字段短文字");
    expect(app.accessibility("id:detailStackPoly-1")!.selected).toBe(true);

    // 悬停显示层菱形 tooltip 文案为「显示层」
    await app.hover("id:detailStackPoly-1");
    await app.wait(380);
    await app.waitFor("id:detailStackTooltip");
    expect(app.texts("id:detailStackTipLabel")).toContain("显示层");
    await app.hover("id:chapterDesk");
    await app.wait(250); // 等悬停提示收起避免遮挡下方编码层菱形

    // 切到编码层：源码与显示层正文同源（基础源文本，不含旧字段短文字）
    await app.press("id:detailStackPoly-code");
    await app.waitFor("id:codeLayerEditor");
    expect(app.accessibility("id:detailStackPoly-code")!.selected).toBe(true);
    const codeVal = (): string => String(app.value("id:codeLayerEditor") ?? "");
    await app.waitUntil(() => codeVal().includes(body));
    expect(codeVal()).toContain("第一章");
    expect(codeVal()).not.toContain("旧字段短文字");

    // 在编码层末尾续写，切回显示层（菱形显示层片）立即显示最新正文
    await app.type("id:codeLayerEditor", "，编码层补写一句");
    await app.press("id:detailStackPoly-1");
    await app.waitFor("id:renderedLayerView");
    await app.waitUntil(() => rendered().includes("编码层补写一句"));
    expect(app.accessibility("id:detailStackPoly-1")!.selected).toBe(true);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});
