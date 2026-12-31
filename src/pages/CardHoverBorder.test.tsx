/** 卡片悬停渐变边框：钢蓝→浅粉渐变、线宽恒定 1px 不随悬停变化、内层内容框与外框几何不变。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook, writeMosaic } from "../data/store.js";
import { ensureDir, removePath } from "../data/io.js";
import { applyUiPalette, cardHoverBorderGradient } from "../components/ui-tokens";

async function seedCardBook(home: string): Promise<string> {
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  const created = await createBook(libDir, "细边悬停测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "正文。" }], author: "测" } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  await writeMosaic(libDir, {
    folder: created.folder,
    mosaic: {
      entities: [
        { id: "e1", kind: "character", name: "阿蘅", role: "调查员", layout: { x: 24, y: 24 } },
        { id: "e3", kind: "place", name: "白塔港", summary: "海港", layout: { x: 24, y: 260 } },
      ],
      edges: [],
    },
  });
  return created.folder;
}

const insetOf = (inner: { x: number; y: number; width: number; height: number }, outer: { x: number; y: number; width: number; height: number }) => ({
  left: inner.x - outer.x,
  top: inner.y - outer.y,
  dxW: outer.width - inner.width,
  dyH: outer.height - inner.height,
});

test("卡片边框渐变令牌：浅色钢蓝 #648fb0 过渡到浅粉 #d29ab6，深色用对应亮色版", () => {
  applyUiPalette("light");
  const lightG = cardHoverBorderGradient();
  expect(lightG).toContain("linear-gradient(");
  expect(lightG).toContain("#648fb0");
  expect(lightG).toContain("#d29ab6");
  applyUiPalette("dark");
  expect(cardHoverBorderGradient()).toContain("linear-gradient(");
});

test("书架卡悬停：渐变边框线宽恒定 1px，内层框与外框几何完全不动，移开还原边色", async () => {
  const home = join("/tmp", `nsh-hover-shelf-${randomUUID()}`);
  try {
    await seedCardBook(home);
    const app = await open("../../App.tsx", {
      width: 1280, height: 860, platform: "macos",
      storage: { "dsh.storywriting.welcomeSeen": "1", "dsh.storywriting.appearance": "light" },
      modules: { os: { homedir: home } },
    });
    await app.waitFor("id:shelfPage");
    await app.waitFor("id:shelf-card");
    const restRoot = app.viewStyle("id:shelf-card")!;
    const restOuter = app.layout("id:shelf-card")!;
    const restInner = app.layout("id:shelfCardSurface")!;
    const innerRestBg = app.viewStyle("id:shelfCardSurface")!.backgroundColor;
    expect(insetOf(restInner, restOuter)).toEqual({ left: 1, top: 1, dxW: 2, dyH: 2 });
    // 书籍卡片无红色书脊侧边：标题左内距为 12（不含为书脊预留的 6.44），外框尺寸不变。
    const titleBox = app.layout("id:shelfCardTitle")!;
    expect(titleBox.x - restInner.x).toBeCloseTo(12, 1);

    await app.hover("id:shelf-card");
    const hoverRoot = app.viewStyle("id:shelf-card")!;
    // 悬停时根边框载体切换为透明底色露出渐变层（内层表面盖住中间，只露边框一圈）。
    expect(hoverRoot.backgroundColor ?? null).not.toBe(restRoot.backgroundColor ?? null);
    expect(app.viewStyle("id:shelfCardSurface")!.backgroundColor).toBe(innerRestBg);
    expect(app.layout("id:shelf-card")).toEqual(restOuter);
    expect(app.layout("id:shelfCardSurface")).toEqual(restInner);
    expect(insetOf(app.layout("id:shelfCardSurface")!, restOuter)).toEqual({ left: 1, top: 1, dxW: 2, dyH: 2 });

    await app.hover("text:新建一本书");
    expect(app.viewStyle("id:shelf-card")!.backgroundColor).toBe(restRoot.backgroundColor);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("调查板卡片悬停：边框线宽恒定 1px、主面板单线边框配干净外落影，移开还原", async () => {
  const home = join("/tmp", `nsh-hover-board-${randomUUID()}`);
  try {
    const folder = await seedCardBook(home);
    const app = await open("../../App.tsx", {
      width: 1280, height: 860, platform: "macos",
      storage: { "dsh.storywriting.welcomeSeen": "1", "dsh.storywriting.appearance": "light" },
      modules: { os: { homedir: home } },
    });
    await app.waitFor("id:shelfPage");
    await app.press(`id:shelfBook-${folder}`);
    await app.waitFor("id:renderedLayerView");
    await app.waitFor("id:writeMainFrame");
    const mainBox = app.layout("id:writeMainColumn")!;
    const mainFrameBox = app.layout("id:writeMainFrame")!;
    expect(mainFrameBox).toEqual(mainBox);
    expect(app.viewStyle("id:writeMainFrame")!.borderWidths ?? [0, 0, 0, 0]).toEqual([0, 0, 0, 0]);
    await app.waitFor("id:writeMainGradRing");
    const mainRingBox = app.layout("id:writeMainGradRing")!;
    expect(mainRingBox.width).toBeCloseTo(mainBox.width, 0);
    expect(mainRingBox.height).toBeCloseTo(mainBox.height, 0);
    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardNode-e1");

    const sheet = app.viewStyle("id:boardDialog")!;
    expect(sheet.borderWidths).toEqual([1, 1, 1, 1]);
    expect(sheet.borderColors?.every((c) => c.endsWith("00"))).toBe(true);
    await app.waitFor("id:boardDialogGradRing");
    expect(app.layout("id:boardDialogGradRing")!.width).toBeGreaterThan(100);
    const sheetBox = app.layout("id:boardDialog")!;
    expect(sheetBox.width).toBeGreaterThan(0);
    expect((sheet.boxShadow ?? []).every((sh) => !sh.inset)).toBe(true);
    expect(app.count("id:boardTabGlow-relations")).toBe(0); expect(app.shows("id:boardTabGlow-relations")).toBe(false);

    const nodeRestBg = app.viewStyle("id:boardNode-e1")!.backgroundColor;
    const nodeOuter = app.layout("id:boardNode-e1")!;
    const nodeInner = app.layout("id:boardNodeSurface-e1")!;
    expect(insetOf(nodeInner, nodeOuter)).toEqual({ left: 1, top: 1, dxW: 2, dyH: 2 });

    await app.hover("id:boardNode-e1");
    expect(app.viewStyle("id:boardNode-e1")!.backgroundColor).not.toBe(nodeRestBg);
    expect(app.layout("id:boardNode-e1")).toEqual(nodeOuter);
    expect(app.layout("id:boardNodeSurface-e1")).toEqual(nodeInner);

    await app.hover("id:boardCanvas");
    expect(app.viewStyle("id:boardNode-e1")!.backgroundColor).toBe(nodeRestBg);

    await app.press("id:boardTab-world");
    await app.waitFor("id:boardCard-e3");
    const cardOuter = app.layout("id:boardCard-e3")!;
    const cardInner = app.layout("id:boardCardSurface-e3")!;
    await app.hover("id:boardCard-e3");
    expect(app.layout("id:boardCard-e3")).toEqual(cardOuter);
    expect(app.layout("id:boardCardSurface-e3")).toEqual(cardInner);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("会话输入框边框：使用干净 BORDER_EDGE 1px 单线边框、16px 圆角、轻落影", async () => {
  const home = join("/tmp", `nsh-dock-border-${randomUUID()}`);
  try {
    const folder = await seedCardBook(home);
    const app = await open("../../App.tsx", {
      width: 1280, height: 860, platform: "macos",
      storage: { "dsh.storywriting.welcomeSeen": "1", "dsh.storywriting.appearance": "light" },
      modules: { os: { homedir: home } },
    });
    await app.waitFor("id:shelfPage");
    await app.press(`id:shelfBook-${folder}`);
    await app.waitFor("id:renderedLayerView");
    if (!app.shows("id:aiDock")) await app.press("id:writeChatOpen");
    await app.waitFor("id:aiDock");
    await app.waitFor("id:aiDockGradRing");
    const dock = app.viewStyle("id:aiDock")!;
    expect(dock.borderWidths).toEqual([1, 1, 1, 1]);
    expect(dock.borderColors?.every((c) => c.endsWith("00"))).toBe(true);
    const dockBox = app.layout("id:aiDock")!;
    const dockRingBox = app.layout("id:aiDockGradRing")!;
    expect(Math.abs(dockRingBox.width - dockBox.width)).toBeLessThanOrEqual(2);
    expect(Math.abs(dockRingBox.height - dockBox.height)).toBeLessThanOrEqual(2);
    expect(dock.cornerRadii).toEqual([16, 16, 16, 16]);
    const outer = (dock.boxShadow ?? []).filter((s) => !s.inset);
    expect(outer.every((s) => Number.parseInt(s.color.slice(-2), 16) <= 0x14)).toBe(true);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
