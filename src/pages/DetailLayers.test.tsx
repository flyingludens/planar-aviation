/** 固定两层（显示层 + 编码层）UI 测试：两层切换与同源同步、无新增层入口、容器多章、固定标题层级与胶囊超时。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath } from "../data/io.js";
import { detailLevelOptions } from "../components/DetailLevelControl";
import { GLYPH_LAYERS } from "../components/chrome-glyphs";

const ROOT = "清晨的白塔港起了薄雾，阿蘅往码头走。";
const defaultLibraryOf = (home: string): string => join(home, ".dsh", "storywriting", "library");

async function seedBookNodes(home: string, nodes: any[]) {
  const libDir = defaultLibraryOf(home);
  await ensureDir(libDir);
  const created = await createBook(libDir, "两层精细度测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes }, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  return { libDir, folder: created.folder };
}

async function seedDetailBook(home: string, rootText: string = ROOT, layers: any[] = []) {
  return seedBookNodes(home, [{ id: "v1", title: "第一卷", level: "volume", children: [{ id: "c1", title: "第一章", level: "chapter", text: rootText, detailLayers: layers, children: [] }] }]);
}

async function openSeededBook(home: string, folder: string) {
  const app = await open("../../App.tsx", {
    width: 1280, height: 860, platform: "macos",
    storage: { "dsh.storywriting.welcomeSeen": "1" },
    modules: { os: { homedir: home } },
  });
  await app.waitFor("id:shelfPage");
  await app.press("id:shelfBook-" + folder);
  await app.waitFor("id:writePage");
  await app.waitFor("id:renderedLayerView");
  await app.waitFor("id:detailLevel-1");
  return app;
}

async function openLevelCapsule(app: any): Promise<void> {
  const widthOf = () => app.layout("id:detailLevelControl")?.width ?? 0;
  if (widthOf() >= 30) return;
  for (const cand of ["detailLevel-1", "detailLevel-code"]) {
    try { await app.press("id:" + cand); } catch {}
    await app.wait(60);
    if (widthOf() >= 30) return;
  }
  await app.waitUntil(() => widthOf() >= 30);
}

test("固定两层：胶囊只有显示层/编码层且编码层只标红，菱形只有显示层与编码层两片，选字不弹新增层气泡", async () => {
  const home = join("/tmp", "two-layer-ui-" + randomUUID());
  const layers = [{ id: "oldL2", parentId: "", anchorStart: 0, anchorEnd: 4, anchorText: ROOT.slice(0, 4), text: "旧字段不该显示", at: 1 }];
  const { folder } = await seedDetailBook(home, ROOT, layers);
  try {
    const app = await openSeededBook(home, folder);
    const opts = detailLevelOptions(5, true);
    expect(opts.length).toBe(2);
    expect(opts[0].label).toBe("显示层");
    expect(opts[1].label).toBe("编码层");
    expect(opts[0].glyph).toBe(opts[1].glyph);
    expect(opts[0].glyph).toBe(GLYPH_LAYERS);
    expect(opts[1].labelColor).toBe("#d93025");
    expect(opts[0].glyphColor).toBeUndefined();

    expect(app.shows("id:detailStackPoly-1")).toBe(true);
    expect(app.shows("id:detailStackPoly-code")).toBe(true);
    expect(app.shows("id:detailStackPoly-2")).toBe(false);
    expect(app.shows("id:detailStackPoly-3")).toBe(false);

    // 旧 detailLayers 不覆盖显示层正文
    const rendered = () => app.texts("id:renderedLayerView").join("");
    expect(rendered()).toContain(ROOT);
    expect(rendered()).not.toContain("旧字段不该显示");

    // 全选文字也不弹出「新增层级 / AI 生成」气泡
    await app.type("id:renderedLayerView", "");
    await app.keyboard.press("mod+a");
    await app.wait(250);
    expect(app.shows("id:detailBubbleMenu")).toBe(false);
    expect(app.shows("id:detailAddLayerBtn")).toBe(false);
    expect(app.shows("id:detailAiLayerBtn")).toBe(false);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("显示层与编码层共用同一 node.text：双向编辑同步且代码 frontmatter 格式参数保留", async () => {
  const home = join("/tmp", "two-layer-sync-" + randomUUID());
  const raw = "---\nfontSize: 19\n---\n\n初始正文内容甲乙";
  const { folder } = await seedDetailBook(home, raw);
  try {
    const app = await openSeededBook(home, folder);
    // 显示层直接打字补写（光标默认正文末尾）
    await app.type("id:renderedLayerView", "上层加句");
    await app.waitUntil(() => app.texts("id:renderedLayerView").join("").includes("初始正文内容甲乙上层加句"));
    // 切到编码层看到源码含新内容且 frontmatter 保留
    await app.press("id:detailStackPoly-code");
    await app.waitFor("id:codeLayerEditor");
    const codeVal = () => String(app.value("id:codeLayerEditor") ?? "");
    await app.waitUntil(() => codeVal().includes("上层加句"));
    expect(codeVal()).toContain("fontSize: 19");
    expect(codeVal()).toContain("初始正文内容甲乙上层加句");
    // 编码层末尾追加并切回显示层：显示层立即渲染新内容
    await app.type("id:codeLayerEditor", "编码再加");
    await app.press("id:detailStackPoly-1");
    await app.waitFor("id:renderedLayerView");
    await app.waitUntil(() => app.texts("id:renderedLayerView").join("").includes("上层加句编码再加"));
    expect(app.texts("id:renderedLayerView").join("")).not.toContain("fontSize");
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("磁盘旧坏字段大区间短文本不再让显示层只剩一小段", async () => {
  const home = join("/tmp", "two-layer-badold-" + randomUUID());
  const para1 = "第01段：路边的梧桐叶打着旋落在石阶前，脚步声在窄巷里回荡。";
  const para2 = "第02段：窗台上的旧台灯亮着，光圈里浮着细小的尘埃。这是完整保留的后续段落。";
  const rootText = para1 + "\n\n" + para2;
  const badLayers = [{ id: "badOld", parentId: "", anchorStart: 5, anchorEnd: rootText.length - 12, anchorText: rootText.slice(5, rootText.length - 12), text: "路边的梧桐叶打着旋落在石阶前", at: 1 }];
  const { folder } = await seedDetailBook(home, rootText, badLayers);
  try {
    const app = await openSeededBook(home, folder);
    const rendered = () => app.texts("id:renderedLayerView").join("");
    await app.waitUntil(() => rendered().includes("完整保留的后续段落"));
    expect(rendered()).toContain(para1);
    expect(rendered()).toContain(para2);
    // 尝试切到第2层请求也会停在显示层，不显示被截断的旧字段画面
    await app.press("id:detailStackPoly-1");
    expect(rendered()).toContain(para2);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("容器多章在显示层与编码层都含各章标题，编码层改某章正文只写回该章并同步显示层", async () => {
  const home = join("/tmp", "two-layer-vol-" + randomUUID());
  const nodes = [{
    id: "v1", title: "第一卷", level: "volume", children: [
      { id: "c1", title: "第一章 起笔", level: "chapter", text: "他推门。", children: [] },
      { id: "c2", title: "第二章 入城", level: "chapter", text: "她进城。", children: [] },
    ],
  }];
  const { folder } = await seedBookNodes(home, nodes);
  try {
    const app = await openSeededBook(home, folder);
    if (!app.shows("id:writeNode-v1")) { await app.press("id:writeRailToggle"); await app.waitFor("id:writeNode-v1"); }
    await app.press("id:writeNode-v1");
    await app.waitFor("id:renderedLayerView");
    const rendered = () => app.texts("id:renderedLayerView").join("");
    await app.waitUntil(() => rendered().includes("第二章 入城"));
    expect(rendered()).toContain("第一章 起笔");
    expect(rendered()).toContain("他推门。");
    expect(rendered()).toContain("她进城。");

    await app.press("id:detailStackPoly-code");
    await app.waitFor("id:codeLayerEditor");
    const codeVal = () => String(app.value("id:codeLayerEditor") ?? "");
    await app.waitUntil(() => codeVal().includes("第二章 入城"));
    expect(codeVal()).toContain("第一章 起笔");
    expect(codeVal()).toContain("他推门。");
    await app.type("id:codeLayerEditor", "夜雪初霁。");
    await app.press("id:detailStackPoly-1");
    await app.waitFor("id:renderedLayerView");
    await app.waitUntil(() => rendered().includes("她进城。夜雪初霁。"));
    expect(rendered()).toContain("他推门。");
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("树第 3 级标题固定 ### 且编码层与显示层标题字号一致，切标题保持显示层", async () => {
  const home = join("/tmp", "two-layer-h3-" + randomUUID());
  const l1Body = "底稿原文内容";
  const nodes = [{
    id: "v1", title: "第一卷", level: "volume", children: [{
      id: "c1", title: "第一章", level: "chapter", children: [{
        id: "sub3", title: "三级小节", level: "section", text: l1Body, children: [],
      }],
    }],
  }];
  const { folder } = await seedBookNodes(home, nodes);
  try {
    const app = await openSeededBook(home, folder);
    if (!app.shows("id:rail-start")) { await app.press("id:writeRailToggle"); await app.waitFor("id:rail-start"); }
    await app.waitFor("id:writeNode-sub3");
    await app.press("id:writeNode-sub3");
    await app.waitFor("id:renderedLayerView");
    await app.waitUntil(() => app.texts("id:renderedLayerView").join("").startsWith("三级小节"));
    const fontAlone = app.spanStyle("id:renderedLayerView >> text:三级小节").fontSize;
    await app.press("id:detailStackPoly-code");
    await app.waitFor("id:codeLayerEditor");
    await app.waitUntil(() => String(app.value("id:codeLayerEditor") ?? "").startsWith("### 三级小节"));
    expect(String(app.value("id:codeLayerEditor"))).toBe("### 三级小节\n\n" + l1Body);
    // 编码层里点别的标题或回来：回到显示层且层级固定 ###
    await app.press("id:writeNode-c1");
    await app.waitFor("id:renderedLayerView");
    await app.press("id:writeNode-sub3");
    await app.waitFor("id:renderedLayerView");
    expect(app.spanStyle("id:renderedLayerView >> text:三级小节").fontSize).toBe(fontAlone);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("层级胶囊超时收回时间与字号胶囊一致（共用组件默认超时与收回时长）", async () => {
  const home = join("/tmp", "nsh-detail-timeout-" + randomUUID());
  const { folder } = await seedDetailBook(home);
  try {
    const app = await openSeededBook(home, folder);
    await app.press("id:fontSize-16");
    await app.wait(1200);
    const fontW1200 = app.layout("id:fontSizeControl")!.width;
    await app.wait(800);
    const fontW2000 = app.layout("id:fontSizeControl")!.width;
    await app.press("id:detailLevel-1");
    await app.wait(1200);
    const levelW1200 = app.layout("id:detailLevelControl")!.width;
    await app.wait(800);
    const levelW2000 = app.layout("id:detailLevelControl")!.width;
    expect(fontW1200).toBeGreaterThan(30);
    expect(levelW1200).toBeGreaterThan(30);
    expect(levelW2000).toBe(fontW2000);
    expect(levelW2000).toBeCloseTo(28, 0);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});
