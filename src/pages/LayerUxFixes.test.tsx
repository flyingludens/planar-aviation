/** 守护两条交互：①气泡按钮在鼠标拖选未松手时不弹出，松手选完后才弹；②编码层折行段落的行号/当前行标记与真实行位置一致。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath } from "../data/io.js";

async function seedAndOpenCodeOrBody(home: string, text: string) {
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  const created = await createBook(libDir, "层级交互守护书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text, children: [] }] }, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  const app = await open("../../App.tsx", { width: 1280, height: 860, platform: "macos", storage: { "dsh.storywriting.welcomeSeen": "1" }, modules: { os: { homedir: home } } });
  await app.waitFor("id:shelfPage");
  await app.press("id:shelfBook-" + created.folder);
  await app.waitFor("id:renderedLayerView");
  return app;
}

test("气泡按钮等鼠标选完松手后再弹出，拖选按住期间不弹出", async () => {
  const home = join("/tmp", "bubble-release-" + randomUUID());
  const longText = "清晨的白塔港起了薄雾，阿蘅沿着潮湿的石板路慢慢往码头走，海风把她的围巾吹得猎猎作响。".repeat(8);
  const app = await seedAndOpenCodeOrBody(home, longText);
  try {
    await app.waitFor("id:renderedLayerView");
    await app.wait(400);
    await app.type("id:renderedLayerView", "");
    // 按下手指并跨步骤保持按住不放（模拟用户选字过程中尚未松手）
    await app.touch([{ id: 7, actions: [{ type: "down", target: "id:renderedLayerView" }] }]);
    await app.wait(100);
    // 按住期间产生非空选区：气泡必须被挂起不弹
    await app.keyboard.press("mod+a");
    await app.wait(300);
    const duringHold = app.shows("id:detailBubbleMenu");

    // 抬起手指（选完松手）后：同一非空选区气泡应立即弹出
    await app.touch([{ id: 7, actions: [{ type: "up" }] }]);
    await app.waitFor("id:detailBubbleMenu", { timeout: 3000 });
    const afterRelease = app.shows("id:detailBubbleMenu");

    expect(duringHold).toBe(false); // 按住未松手时不弹
    expect(afterRelease).toBe(true); // 松手后才弹（也证明按住期间已存在非空选区）
  } finally {
    try { await app.touch([{ id: 7, actions: [{ type: "up" }] }]); } catch {}
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("编码层长段自动折行后行号与真实文字行对齐，点击段落后当前行标记落在该段行上", async () => {
  const home = join("/tmp", "code-align-" + randomUUID());
  const para = (tag: string) => tag + "：窗台上的旧台灯亮着，光圈里浮着细小的尘埃。风从河湾那边吹过来，带着潮气与远处船坞的柴油味，空气冷得像浸过水。" + "街道两旁的梧桐叶落了一地，踩上去沙沙作响，远处的霓虹灯在雾气里晕开成一团模糊的光斑。";
  const rootText = [para("第01段"), para("第02段"), para("第03段")].join("\n\n");
  const app = await seedAndOpenCodeOrBody(home, rootText);
  try {
    await app.press("id:detailStackPoly-code");
    await app.waitFor("id:codeLayerEditor");
    await app.wait(900);

    const edBox = app.layout("id:codeLayerEditor")!;
    // 从 layoutTree 收集代码正文文本块（排除行号槽内 x 较小的行号标签），只保留首个非空文字块列表
    const readTextBlocks = (): Array<{ y: number; h: number; x: number }> => {
      const lt: any[] = app.layoutTree() as any[];
      let ed: any = null;
      const findEd = (arr: any[]) => { for (const n of arr) { if (n.testID === "codeLayerEditor") ed = n; if (n.children) findEd(n.children); } };
      findEd(lt);
      const out: Array<{ y: number; h: number; x: number }> = [];
      const collect = (n: any) => {
        if (n.type === "text" && n.frame.x >= edBox.x + 40 && !n.clipped) out.push({ x: n.frame.x, y: n.frame.y, h: n.frame.height });
        if (n.children) n.children.forEach(collect);
      };
      if (ed) ed.children.forEach(collect);
      out.sort((a, b) => a.y - b.y);
      return out;
    };

    const blocks = readTextBlocks();
    // 预期正文块：块0 = "# 第一章"标题行，之后是折行的第01段（多块同 y 或子span），找到高度>40 的折行段块
    const wrappedParas = blocks.filter((b, idx) => b.h > 40 && (idx === 0 || b.y > blocks[idx - 1].y + 10));
    expect(wrappedParas.length).toBeGreaterThanOrEqual(2);

    // 第 4 行是第 1 段后面的空行：它的行号必须落在折行第 1 段底部之下、第 2 段顶部之前（不能被挤在第 1 段内部）
    const p1 = wrappedParas[0];
    const p2 = wrappedParas[1];
    const ln4 = app.layout("id:codeLineNo-4")!;
    expect(ln4).not.toBeNull();
    expect(ln4.y + ln4.height * 0.5).toBeGreaterThanOrEqual(p1.y + p1.h - 3);
    expect(ln4.y).toBeLessThan(p2.y + 2);

    // 每个折行段块的顶部附近（允许折行内第 2 视觉行，或严格对齐行首）：检查行号 k 与段落起始行重合
    // 用紧邻空行验证段落起点：第 5 行（第 2 段开头）行号 y 应与第 2 段文字块顶部相差 <= 4px
    const ln5 = app.layout("id:codeLineNo-5")!;
    expect(Math.abs(ln5.y - p2.y)).toBeLessThanOrEqual(4);

    // 点击第 2 段文字：当前行红条标记必须落在被点击的第 2 段文字块垂直范围内，而不是别的段落
    await app.press("text:" + para("第02段"));
    await app.wait(200);
    const bar = app.layout("id:codeActiveLineBar")!;
    expect(bar).not.toBeNull();
    expect(bar.y).toBeGreaterThanOrEqual(p2.y - 4);
    expect(bar.y + bar.height).toBeLessThanOrEqual(p2.y + p2.h + 6);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});
