/** 关系网遮挡虚线规则（仅非相关第三方卡遮挡出虚线，端点卡正常遮挡不显示）与标准三点菜单钮回归。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook, writeMosaic } from "../data/store.js";
import { ensureDir, removePath, writeFileAtomic } from "../data/io.js";
import { computeEdgeSpecs, hiddenDashBars } from "../components/board/board-layout";

test("遮挡几何纯函数：端点卡正常遮挡不产生虚线；第三方遮挡只落在第三方卡内且不侵入两端卡框", () => {
  const boxes = [
    { id: "a", x: 0, y: 0, w: 120, h: 168 },
    { id: "b", x: 180, y: -40, w: 120, h: 168 },
    { id: "c", x: 360, y: 0, w: 120, h: 168 },
  ];
  // 只有两端卡片：正常遮挡不出虚线
  const plain = computeEdgeSpecs(
    [{ key: "e", fromId: "a", toId: "c", start: { x: 60, y: 12 }, end: { x: 420, y: 12 }, label: "r" }],
    [boxes[0], boxes[2]],
  );
  expect(plain[0].hiddenSpans).toHaveLength(0);
  expect(hiddenDashBars(plain)).toHaveLength(0);

  // 中间有非相关第三卡 b：虚线段只在 b 的 x 区间 [180,300] 内，且落在开放区外
  const mid = computeEdgeSpecs(
    [{ key: "e", fromId: "a", toId: "c", start: { x: 60, y: 12 }, end: { x: 420, y: 12 }, label: "r" }],
    boxes,
  );
  expect(mid[0].hiddenSpans).toHaveLength(1);
  expect(mid[0].hiddenSpans[0].x1).toBeCloseTo(180, 4);
  expect(mid[0].hiddenSpans[0].x2).toBeCloseTo(300, 4);

  // 第三卡与源卡有重叠：虚线也不得侵入源卡框内部
  const overlapBoxes = [boxes[0], { id: "b2", x: 40, y: -20, w: 120, h: 120 }, boxes[2]];
  const overlapSpec = computeEdgeSpecs(
    [{ key: "e", fromId: "a", toId: "c", start: { x: 60, y: 12 }, end: { x: 420, y: 12 }, label: "r" }],
    overlapBoxes,
  );
  for (const bar of hiddenDashBars(overlapSpec)) {
    expect(bar.cx > 120 || bar.cy < 0 || bar.cy > 100).toBe(true);
  }
  // 实线分段中点必须落在所有卡片外（不穿卡底下画）
  for (const seg of mid[0].wireSegments) {
    const mx = (seg.x1 + seg.x2) / 2, my = (seg.y1 + seg.y2) / 2;
    for (const b of boxes) {
      const inside = mx > b.x && mx < b.x + b.w && my > b.y && my < b.y + b.h;
      expect(inside).toBe(false);
    }
  }
});

test("画布实渲染：虚线只出现在第三方卡遮挡区，正常无遮挡线无虚线，端点卡内不露实线", async () => {
  const home = join("/tmp", "rel-occl-" + randomUUID());
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({ library: libDir }));
  const created = await createBook(libDir, "遮挡规则书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "正文" }] } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  await writeMosaic(libDir, {
    mosaic: {
      entities: [
        { id: "a", kind: "character", name: "甲", role: "主角", layout: { x: 40, y: 120 } },
        { id: "b", kind: "character", name: "乙第三方", role: "配角", layout: { x: 200, y: 96 } },
        { id: "c", kind: "character", name: "丙", role: "配角", layout: { x: 400, y: 120 } },
        { id: "d", kind: "character", name: "丁", role: "配角", layout: { x: 40, y: 380 } },
        { id: "e", kind: "character", name: "戊", role: "配角", layout: { x: 400, y: 380 } },
      ],
      edges: [
        { id: "ed1", from: "a", to: "c", truth: { kind: "跨线" } },
        { id: "ed2", from: "d", to: "e", truth: { kind: "平行" } },
      ],
    },
    folder: created.folder,
  });
  try {
    const app = await open("../../App.tsx", { width: 1360, height: 900, platform: "macos", storage: { "dsh.storywriting.welcomeSeen": "1", "dsh.storywriting.appearance": "light" }, modules: { os: { homedir: home } } });
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + created.folder);
    await app.waitFor("id:renderedLayerView");
    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardCanvas");
    await app.press("id:boardTab-relations");
    await app.waitFor("id:relationsPage");
    await app.waitFor("id:boardWire-ed1");

    const dashRects = (prefix: string) => {
      const out: any[] = [];
      const walk = (n: any) => {
        if (typeof n.testID === "string" && n.testID.startsWith(prefix) && !n.hidden) out.push(n.frame);
        for (const c of (n.children ?? [])) walk(c);
      };
      for (const r of app.layoutTree()) walk(r);
      return out;
    };
    const d1 = dashRects("boardDash-ed1");
    expect(d1.length).toBeGreaterThan(0);
    expect(dashRects("boardDash-ed2")).toHaveLength(0);

    const inRect = (cx: number, cy: number, r: any) => cx >= r.x - 1 && cx <= r.x + r.width + 1 && cy >= r.y - 1 && cy <= r.y + r.height + 1;
    const boxA = app.layout("id:boardNode-a")!;
    const boxB = app.layout("id:boardNode-b")!;
    const boxC = app.layout("id:boardNode-c")!;
    for (const f of d1) {
      const cx = f.x + f.width / 2, cy = f.y + f.height / 2;
      expect(inRect(cx, cy, boxB)).toBe(true);
      expect(inRect(cx, cy, boxA)).toBe(false);
      expect(inRect(cx, cy, boxC)).toBe(false);
    }

    // 无遮挡边 d→e 的实线不穿到两端卡片底下
    const wire2 = app.layout("id:boardWire-ed2")!;
    const boxD = app.layout("id:boardNode-d")!;
    const boxE = app.layout("id:boardNode-e")!;
    expect(wire2.height).toBe(2);
    expect(wire2.x).toBeGreaterThanOrEqual(boxD.x + boxD.width - 2);
    expect(wire2.x + wire2.width).toBeLessThanOrEqual(boxE.x + 2);

  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});