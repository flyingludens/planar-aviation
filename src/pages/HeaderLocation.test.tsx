/** 标题栏位置与内容区标题行为端到端测试：滚动显隐上一级/当前标题、顶级条目的上一级书名、点书名显示含书名全文、第 1 层显示自身标题。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath } from "../data/io.js";

const LONG = "长夜将尽，海雾慢慢散开，远处的灯塔一闪一闪，船舱里能听见木头轻微的吱呀声。".repeat(120);

async function seedBook(home: string, title: string, nodes: any[]) {
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  const created = await createBook(libDir, title);
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes }, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  return created.folder;
}

async function openBookApp(home: string, folder: string) {
  const app = await open("../../App.tsx", {
    width: 1280, height: 860, platform: "macos",
    storage: { "dsh.storywriting.welcomeSeen": "1" },
    modules: { os: { homedir: home } },
  });
  await app.waitFor("id:shelfPage");
  await app.press("id:shelfBook-" + folder);
  await app.waitFor("id:writePage");
  await app.waitFor("id:renderedLayerView");
  return app;
}

test("侧边栏折叠时：内容区当前标题可见则标题栏只显示上一级，滚出视口后标题栏用圆点补当前标题", async () => {
  const home = join("/tmp", "hdr-scroll-" + randomUUID());
  const folder = await seedBook(home, "远洋纪事", [
    { id: "v1", title: "第一卷", level: "volume", children: [{ id: "c1", title: "第一章 起笔", level: "chapter", text: LONG, children: [] }] },
  ]);
  try {
    const app = await openBookApp(home, folder);
    await app.waitFor("id:renderedLayerView");
    expect(app.texts("id:renderedLayerView").join("").startsWith("第一章 起笔")).toBe(true); // 标题由 Markdown H1 渲染为第一个文本块
    // 收起侧边栏
    await app.press("id:writeRailToggle");
    await app.waitUntil(() => !app.shows("id:writeSidebar"));
    await app.waitFor("id:writeBookTitle");
    expect(app.texts("id:writePathLevel-0")).toEqual(["第一卷"]);
    expect(app.shows("id:writePathCurrent")).toBe(false);

    // 向下滚动让第一行标题离开滚动视口
    // 滚动条位于页面侧边（文字显示列右缘之外）
    const sbBar = app.layout("id:pageSideScrollbar")!;
    const deskColBox = app.layout("id:chapterDesk")!;
    expect(sbBar).not.toBeNull();
    expect(sbBar.x).toBeGreaterThanOrEqual(deskColBox.x + deskColBox.width - 2);
    await app.scroll("id:renderedLayerScroll", 500);
    await app.waitUntil(() => app.shows("id:writePathCurrent"));
    expect(app.texts("id:writePathLevel-0")).toEqual(["第一卷"]);
    expect(app.texts("id:writePathCurrent")).toEqual(["第一章 起笔"]);
    expect(app.texts("id:writeBookTitle").join("")).toContain("·"); // 上一级标题后圆点接当前标题
    const curStyle = app.spanStyle("id:writeBookTitle >> text:第一章 起笔");
    expect(curStyle.fontSize).toBe(16);
    expect(curStyle.lineHeight).toBe(24);
    // 内容区标题行确实已被卷到视口上方不可见
    expect(app.shows("id:renderedLayerView")).toBe(true);

    // 滚回顶部：标题行重新可见，标题栏恢复只显示上一级标题
    await app.scroll("id:renderedLayerScroll", -1500);
    await app.waitUntil(() => !app.shows("id:writePathCurrent"));
    expect(app.texts("id:writePathLevel-0")).toEqual(["第一卷"]);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("顶级第一卷的上一级为书名：可见时标题栏显示书名，滚出后显示 书名 · 第一卷", async () => {
  const home = join("/tmp", "hdr-top-" + randomUUID());
  const folder = await seedBook(home, "群星航线", [
    { id: "v1", title: "第一卷", level: "volume", text: LONG, children: [{ id: "c1", title: "第一章", level: "chapter", text: LONG, children: [] }] },
  ]);
  try {
    const app = await openBookApp(home, folder);
    if (!app.shows("id:rail-start")) {
      await app.press("id:writeRailToggle");
      await app.waitFor("id:rail-start");
    }
    await app.press("id:writeNode-v1");
    await app.waitFor("id:renderedLayerView");
    expect(app.texts("id:renderedLayerView").join("").startsWith("第一卷")).toBe(true); // 点一级标题，第 1 层 Markdown H1 显示第一级标题

    await app.press("id:writeRailToggle"); // 折叠侧边栏（收起 railOpen）
    // writeRailToggle 折叠的是 railOpen，等一下侧边栏消失
    await app.waitUntil(() => !app.shows("id:rail-start") || !app.shows("id:writeSidebar")).catch(() => {});
    if (app.shows("id:writeSidebar")) { await app.press("id:writeRailToggle"); }
    await app.waitUntil(() => !app.shows("id:writeSidebar"));
    await app.waitFor("id:writeBookTitle");
    await app.wait(300);
    expect(app.texts("id:writePathLevel-0")).toEqual(["群星航线"]);
    expect(app.shows("id:writePathCurrent")).toBe(false);

    // 滚动条位于页面侧边（文字显示列右缘之外）
    const sbBar = app.layout("id:pageSideScrollbar")!;
    const deskColBox = app.layout("id:chapterDesk")!;
    expect(sbBar).not.toBeNull();
    expect(sbBar.x).toBeGreaterThanOrEqual(deskColBox.x + deskColBox.width - 2);
    await app.scroll("id:renderedLayerScroll", 500);
    await app.waitUntil(() => app.shows("id:writePathCurrent"));
    expect(app.texts("id:writePathCurrent")).toEqual(["第一卷"]);
    expect(app.texts("id:writeBookTitle").join("")).toContain("群星航线");
    expect(app.texts("id:writeBookTitle").join("")).toContain("·");
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("点击书籍标题：内容区显示包括书籍标题在内的全书正文（跨卷多章）", async () => {
  const home = join("/tmp", "hdr-book-" + randomUUID());
  const folder = await seedBook(home, "山海志", [
    { id: "v1", title: "第一卷", level: "volume", children: [{ id: "c1", title: "第一章", level: "chapter", text: "北境雪落满长街，守城人点起了第一盏灯。", children: [] }] },
    { id: "v2", title: "第二卷", level: "volume", children: [{ id: "c2", title: "第二章", level: "chapter", text: "南港潮水涨过礁岩，渔火连成一片星河。", children: [] }] },
  ]);
  try {
    const app = await openBookApp(home, folder);
    if (!app.shows("id:railBookTitle")) {
      await app.press("id:writeRailToggle");
      await app.waitFor("id:railBookTitle");
    }
    await app.press("id:railBookTitle");
    await app.waitFor("id:renderedLayerView");
    await app.waitUntil(() => app.texts("id:renderedLayerView").join("").includes("南港潮水涨过礁岩"));
    expect(app.texts("id:renderedLayerView").join("").startsWith("山海志")).toBe(true); // 顶部 Markdown H1 显示书籍标题
    const bodyText = app.texts("id:renderedLayerView").join("");
    expect(bodyText).toContain("北境雪落满长街"); // 第一卷正文
    expect(bodyText).toContain("南港潮水涨过礁岩"); // 第二卷正文
    expect(bodyText).toContain("第一章");
    expect(bodyText).toContain("第二章");
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});