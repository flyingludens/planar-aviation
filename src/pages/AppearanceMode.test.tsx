/** 日间/深色外观模式：adaption 浅色配色、只改样式不改布局几何、不关闭原生窗口、持久化恢复。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath } from "../data/io.js";

const defaultLibraryOf = (home: string): string => join(home, ".dsh", "storywriting", "library");

async function seedAppearanceBook(home: string) {
  const libDir = defaultLibraryOf(home);
  await ensureDir(libDir);
  const created = await createBook(libDir, "日间模式测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "正文一句话。" }], author: "测" }, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  return { folder: created.folder };
}

async function openAppearanceBook(home: string, folder: string, extraStorage: Record<string, string> = {}) {
  const app = await open("../../App.tsx", {
    width: 1280, height: 860, platform: "macos",
    storage: { "dsh.storywriting.welcomeSeen": "1", ...extraStorage },
    modules: { os: { homedir: home } },
  });
  await app.waitFor("id:shelfPage");
  await app.press(`id:shelfBook-${folder}`);
  await app.waitFor("id:renderedLayerView");
  return app;
}

const geomOf = (app: any, id: string) => {
  const l = app.layout(id);
  expect(l).not.toBeNull();
  return { x: l.x, y: l.y, width: l.width, height: l.height };
};
const expectGeomClose = (actual: any, expected: any): void => {
  expect(actual.x).toBeCloseTo(expected.x, 1);
  expect(actual.y).toBeCloseTo(expected.y, 1);
  expect(actual.width).toBeCloseTo(expected.width, 1);
  expect(actual.height).toBeCloseTo(expected.height, 1);
};

test("切换白天/深色只改颜色样式不改任何布局宽高，不关闭原生窗口，且持久化保存", async () => {
  const home = join("/tmp", `nsh-appearance-${randomUUID()}`);
  try {
    const seeded = await seedAppearanceBook(home);
    const app = await openAppearanceBook(home, seeded.folder);

    const darkAppBg = app.viewStyle("id:app")!.backgroundColor;
    const darkPageBg = app.viewStyle("id:writePage")!.backgroundColor;
    // 主面板交界处只用原有单根外框线，不叠加额外内环/贴面层。
    expect(app.shows("id:mainGlassRim")).toBe(false);
    expect(app.shows("id:mainGlassBody")).toBe(false);
    const layoutIds = ["id:app", "id:writePage", "id:chapterDesk", "id:renderedLayerView", "id:writeActionRow"];
    const darkLayout = Object.fromEntries(layoutIds.map((id) => [id, geomOf(app, id)]));

    await app.press("id:rail-settings");
    await app.waitFor("id:settingsNav-general");
    await app.press("id:settingsNav-general");
    await app.waitFor("id:appearanceModeLight");
    expect(app.windowIds().sort()).toEqual(["main", "settings"]);

    await app.press("id:appearanceModeLight");
    await app.waitUntil(() => app.viewStyle("id:app")?.backgroundColor !== darkAppBg);
    const lightAppBg = app.viewStyle("id:app")!.backgroundColor ?? "";
    expect(lightAppBg.toLowerCase()).toBe("#fafafaff");
    expect(app.viewStyle("id:writePage")!.backgroundColor?.toLowerCase()).not.toBe(String(darkPageBg).toLowerCase());
    expect(app.storage()["dsh.storywriting.appearance"]).toBe("light");
    // 原生窗口保持同一批未被关闭重开，布局尺寸与坐标完全不变。
    expect(app.windowIds().sort()).toEqual(["main", "settings"]);
    for (const id of layoutIds) expectGeomClose(geomOf(app, id), darkLayout[id]);

    // 设置窗口里再切回深色：恢复深色背景与布局。
    await app.press("id:appearanceModeDark");
    await app.waitUntil(() => app.viewStyle("id:app")?.backgroundColor === darkAppBg);
    expect(app.storage()["dsh.storywriting.appearance"]).toBe("dark");
    for (const id of layoutIds) expectGeomClose(geomOf(app, id), darkLayout[id]);
    expect(app.windowIds().sort()).toEqual(["main", "settings"]);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("已保存的白天模式在启动时自动恢复为浅色背景", async () => {
  const home = join("/tmp", `nsh-appearance-boot-${randomUUID()}`);
  try {
    const seeded = await seedAppearanceBook(home);
    const app = await openAppearanceBook(home, seeded.folder, { "dsh.storywriting.appearance": "light" });
    await app.waitUntil(() => app.viewStyle("id:app")?.backgroundColor?.toLowerCase() === "#fafafaff");
    expect((app.viewStyle("id:app")!.backgroundColor ?? "").toLowerCase()).toBe("#fafafaff");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});


async function seedVisMosaicBook(home: string): Promise<string> {
  const libDir = defaultLibraryOf(home);
  await ensureDir(libDir);
  const created = await createBook(libDir, "可见性测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "正文。" }], author: "测" } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  const { writeMosaic } = await import("../data/store.js");
  await writeMosaic(libDir, {
    folder: created.folder,
    mosaic: { entities: [{ id: "e1", kind: "character", name: "阿蘅", layout: { x: 24, y: 24 } }], edges: [] },
  });
  return created.folder;
}

test("白天模式调查板：品牌红激活书签白字、非激活书签浅底深字、主题色无蓝", async () => {
  const home = join("/tmp", `nsh-vis-board-${randomUUID()}`);
  try {
    const folder = await seedVisMosaicBook(home);
    const app = await open("../../App.tsx", {
      width: 1280, height: 860, platform: "macos",
      storage: { "dsh.storywriting.welcomeSeen": "1", "dsh.storywriting.appearance": "light" },
      modules: { os: { homedir: home } },
    });
    await app.waitFor("id:shelfPage");
    await app.press(`id:shelfBook-${folder}`);
    await app.waitFor("id:writePage");
    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardCanvas");
    expect((app.viewStyle("id:boardTab-relations")!.backgroundColor ?? "").toLowerCase().startsWith("#c3272b")).toBe(true);
    expect(app.spanStyle("id:boardTabLabel-relations >> text:关系")!.color.toLowerCase().startsWith("#ffffff")).toBe(true);
    expect(app.spanStyle("id:boardTabLabel-world >> text:世界")!.color.toLowerCase().startsWith("#1a1718")).toBe(true);
    expect((app.viewStyle("id:boardTab-world")!.backgroundColor ?? "").toLowerCase().startsWith("#43574f")).toBe(false);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("白天模式设置页：分组标题与行标签深色可见、分段滑块实色可见，切换深色持久化", async () => {
  const home = join("/tmp", `nsh-vis-settings-${randomUUID()}`);
  try {
    const folder = await seedVisMosaicBook(home);
    const app = await open("../../App.tsx", {
      width: 1280, height: 860, platform: "macos",
      storage: { "dsh.storywriting.welcomeSeen": "1", "dsh.storywriting.appearance": "light" },
      modules: { os: { homedir: home } },
    });
    await app.waitFor("id:shelfPage");
    await app.press(`id:shelfBook-${folder}`);
    await app.waitFor("id:writePage");
    await app.press("id:rail-settings");
    await app.waitFor("id:appearanceModeLight");
    expect(app.spanStyle("text:主题")!.color.toLowerCase().startsWith("#1a1718")).toBe(true);
    expect(app.spanStyle("text:外观模式")!.color.toLowerCase().startsWith("#1a1718")).toBe(true);
    expect((app.viewStyle("id:appearanceModeSegmentedIndicator")!.backgroundColor ?? "").toLowerCase().startsWith("#f6dcdc")).toBe(true);

    await app.press("id:appearanceModeDark");
    await app.waitUntil(() => app.storage()["dsh.storywriting.appearance"] === "dark");
    expect(app.storage()["dsh.storywriting.appearance"]).toBe("dark");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
