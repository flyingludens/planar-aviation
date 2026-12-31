/** 工作区显示模式：内容跟随选中条目；多级子标题按层级给不同字号、同层同色，横条轨道点击定位。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath } from "../data/io.js";
import { ensureCodeLayer, bodySourceValue as sourceValue } from "./source-test-helpers";

const defaultLibraryOf = (home: string): string => join(home, ".dsh", "storywriting", "library");
const C1_LONG = Array.from({ length: 30 }, (_, i) => `雨声第${i + 1}行。`).join("\n");

async function seedWorkspaceBook(home: string) {
  const libDir = defaultLibraryOf(home);
  await ensureDir(libDir);
  const created = await createBook(libDir, "工作区显示测试书");
  const first = await readBook(libDir, created.folder);
  const nodes = [
    {
      id: "part", title: "第一部 旧城", text: "序语：雾。", children: [
        {
          id: "c1", title: "第一章 雨夜", text: C1_LONG, children: [
            { id: "sub1", title: "小节 钟声", text: "远处敲了三下钟。", children: [] },
          ],
        },
        { id: "c2", title: "第二章 入城", text: "城门在午夜关闭。", children: [] },
      ],
    },
    { id: "part2", title: "第二部 海港", text: "海港正文。", children: [] },
  ];
  await writeBook(libDir, { ...first.book, nodes, author: "测" }, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  return { libDir, folder: created.folder };
}

async function openBookWorkspace(home: string, folder: string) {
  const app = await open("../../App.tsx", {
    width: 1280, height: 860, platform: "macos",
    storage: { "dsh.storywriting.welcomeSeen": "1" },
    modules: { os: { homedir: home } },
  });
  await app.waitFor("id:shelfPage");
  await app.press(`id:shelfBook-${folder}`);
  await app.waitFor("id:writePage");
  return app;
}

test("选中含子条目项时标题按层级给字号、同层同色，横条点击高亮定位，正文框编辑只写回所属节点", async () => {
  const home = join("/tmp", `nsh-ws-scope-${randomUUID()}`);
  try {
    const seeded = await seedWorkspaceBook(home);
    const app = await openBookWorkspace(home, seeded.folder);
    await app.waitFor("id:renderedLayerView");
    // 首屏回退首个叶子正文。
    expect(await sourceValue(app)).toBe("远处敲了三下钟。");

    await app.press("id:writeNode-part");
    await app.waitFor("id:renderedLayerView");
    const rendered = (): string => app.texts("id:renderedLayerView").join("");
    // 统一 Markdown 渲染视图：顶部为当前选中条目标题，下方包含其正文与各子标题/正文，不混入其它分支正文。
    expect(app.texts("id:renderedLayerView").join("").startsWith("第一部 旧城")).toBe(true);
    expect(rendered()).toContain("第一章 雨夜");
    expect(rendered()).toContain("小节 钟声");
    expect(rendered()).toContain("第二章 入城");
    expect(rendered()).toContain("序语：雾。");
    expect(rendered()).toContain("雨声第1行。");
    expect(rendered()).toContain("远处敲了三下钟。");
    expect(rendered()).toContain("城门在午夜关闭。");
    expect(rendered()).not.toContain("海港正文。");
    // 子标题按 Markdown 层级字号渲染，跨级字号不同，标题颜色与正文一致。
    const stL1 = app.spanStyle("id:renderedLayerView >> text:第一章 雨夜");
    const stL2 = app.spanStyle("id:renderedLayerView >> text:小节 钟声");
    expect(stL1.fontSize).toBeGreaterThan(stL2.fontSize);
    expect(stL1.color).toBe(stL2.color);
    // 左侧横条轨保留：位于显示区外缘，点击定位并激活选中态。
    const railOuter = app.layout("id:workspaceHeadingRail");
    const deskCol = app.layout("id:chapterDesk")!;
    const hostBox = app.layout("id:chapterDeskHost")!;
    expect(railOuter).not.toBeNull();
    expect(railOuter!.x + railOuter!.width).toBeLessThanOrEqual(deskCol.x + 0.5);
    expect(Math.abs(railOuter!.x - hostBox.x - 12)).toBeLessThan(2);
    expect(app.accessibility("id:headingBar-sub1")!.selected).toBe(false);
    await app.press("id:headingBar-sub1");
    expect(app.accessibility("id:headingBar-sub1")!.selected).toBe(true);
    expect(app.viewStyle("id:headingBarLine-sub1")!.opacity).toBe(1);
    // 在编码层修改最后一段（c2 正文末尾）并落盘：只写回 c2.text，其它章节与根节点正文不变。
    await ensureCodeLayer(app);
    await app.type("id:codeLayerEditor", "天亮前。");
    await app.waitUntil(() => String(app.value("id:codeLayerEditor") ?? "").includes("城门在午夜关闭。天亮前。"));
    if (!app.shows("id:rail-save")) { await app.press("id:writeRailToggle"); await app.waitFor("id:rail-save"); }
    await app.press("id:rail-save");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("已保存")));
    const loaded = await readBook(seeded.libDir, seeded.folder);
    const part = loaded.book.nodes.find((n: any) => n.id === "part");
    const c1 = part.children.find((n: any) => n.id === "c1");
    const sub1 = c1.children[0];
    const c2 = part.children.find((n: any) => n.id === "c2");
    expect(c2.text).toBe("城门在午夜关闭。天亮前。");
    expect(c1.text).toBe(C1_LONG);
    expect(sub1.text).toBe("远处敲了三下钟。");
    expect(part.text).toBe("序语：雾。");    await app.press("id:writeNode-part2");
    await app.waitFor("id:renderedLayerView");
    expect(await sourceValue(app)).toBe("海港正文。");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
