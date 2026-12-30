/** 工作区显示模式：内容跟随选中条目；多级子标题按层级给不同字号、同层同色，横条轨道点击定位。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath } from "../data/io.js";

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
    await app.waitFor("id:writeEditor");
    // 首屏回退首个叶子正文。
    expect(app.value("id:writeEditor")).toBe("远处敲了三下钟。");

    await app.press("id:writeNode-part");
    await app.waitFor("id:workspaceComposite");

    // 标题与正文分块出现，根条目标题不重复混入正文。
    expect(app.layout("id:workspaceHeadingBox-part")).toBeNull();
    expect(app.texts("id:workspaceHeadingBox-c1")).toEqual(["第一章 雨夜"]);
    expect(app.texts("id:workspaceHeadingBox-sub1")).toEqual(["小节 钟声"]);
    expect(app.texts("id:workspaceHeadingBox-c2")).toEqual(["第二章 入城"]);
    expect(app.value("id:workspaceBody-part")).toBe("序语：雾。");
    expect(app.value("id:workspaceBody-c1")).toBe(C1_LONG);
    expect(app.value("id:workspaceBody-sub1")).toBe("远处敲了三下钟。");
    expect(app.value("id:workspaceBody-c2")).toBe("城门在午夜关闭。");

    // 不同级别标题字号不同；相同层级标题颜色相同且横条同色，跨层颜色不同。
    const fsL1 = app.spanStyle("id:workspaceHeadingBox-c1 >> text:第一章 雨夜")!.fontSize;
    const fsL2 = app.spanStyle("id:workspaceHeadingBox-sub1 >> text:小节 钟声")!.fontSize;
    expect(fsL1).not.toBe(fsL2);
    expect(fsL1).toBeGreaterThan(fsL2);
    const cL1a = app.spanStyle("id:workspaceHeadingBox-c1 >> text:第一章 雨夜")!.color;
    const cL1b = app.spanStyle("id:workspaceHeadingBox-c2 >> text:第二章 入城")!.color;
    const cL2 = app.spanStyle("id:workspaceHeadingBox-sub1 >> text:小节 钟声")!.color;
    expect(cL1a).toBe(cL1b);
    expect(cL1a).toBe(cL2); // 标题文字颜色与正文一致，不随层级变红或异色
    const barL1a = app.viewStyle("id:headingBarLine-c1")!.backgroundColor;
    const barL1b = app.viewStyle("id:headingBarLine-c2")!.backgroundColor;
    const barL2 = app.viewStyle("id:headingBarLine-sub1")!.backgroundColor;
    expect(barL1a).toBe(barL1b);
    expect(barL1a).not.toBe(barL2);

    // 横条轨道紧贴主页面左侧外缘、位于居中文本显示列之外（不在显示区内）；点击横条定位并激活。
    const railOuter = app.layout("id:workspaceHeadingRail");
    const deskCol = app.layout("id:chapterDesk")!;
    const hostBox = app.layout("id:chapterDeskHost")!;
    expect(railOuter).not.toBeNull();
    expect(railOuter!.x + railOuter!.width).toBeLessThanOrEqual(deskCol.x + 0.5);
    expect(Math.abs(railOuter!.x - hostBox.x - 12)).toBeLessThan(2);
    const beforeY = app.layout("id:workspaceHeadingBox-sub1")!.y;
    expect(app.accessibility("id:headingBar-sub1")!.selected).toBe(false);
    await app.press("id:headingBar-sub1");
    expect(app.accessibility("id:headingBar-sub1")!.selected).toBe(true);
    expect(app.viewStyle("id:headingBarLine-sub1")!.opacity).toBe(1);
    await app.wait(350);
    const afterY = app.layout("id:workspaceHeadingBox-sub1")!.y;
    expect(afterY).toBeLessThan(beforeY - 100);

    // 在 c2 正文输入框继续输入：只写回 c2.text，标题与其他正文不变。
    await app.type("id:workspaceBody-c2", "天亮前。");
    await app.waitUntil(() => (app.value("id:workspaceBody-c2") ?? "").endsWith("天亮前。"));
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
    expect(part.text).toBe("序语：雾。");

    // 切换无子条目的条目：回到单框编辑器显示它自己的正文。
    await app.press("id:writeNode-part2");
    await app.waitFor("id:writeEditor");
    expect(app.value("id:writeEditor")).toBe("海港正文。");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
