/** 精细度层级 UI 全流程：数字层渲染 Markdown、编码层 IDE 行号与标签高亮、编码层默认最高层文本并写回、容器各层标题显示、AI 生成与胶囊收回。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath, writeFileAtomic } from "../data/io.js";
import { ensureCodeLayer } from "./source-test-helpers";
import { detailLevelOptions } from "../components/DetailLevelControl";
import { GLYPH_LAYERS } from "../components/chrome-glyphs";

const S1 = "这是个好天气";
const S2 = "我们去散步";
const ROOT = S1 + "，" + S2 + "。";
const L2_TEXT = "今天的天气真好，阳光明媚，万里无云";

const defaultLibraryOf = (home: string): string => join(home, ".dsh", "storywriting", "library");

const sseBody = (content: string): string =>
  `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: null }] })}\n\n`
  + "data: " + JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] }) + "\n\n"
  + "data: [DONE]\n\n";

async function seedBookNodes(home: string, nodes: any[]) {
  const libDir = defaultLibraryOf(home);
  await ensureDir(libDir);
  const created = await createBook(libDir, "精细度测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes }, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  return { libDir, folder: created.folder };
}

async function seedDetailBook(home: string, rootText: string = ROOT, layers: any[] = []) {
  return seedBookNodes(home, [{ id: "v1", title: "第一卷", level: "volume", children: [{ id: "c1", title: "第一章", level: "chapter", text: rootText, detailLayers: layers, children: [] }] }]);
}

async function openSeededBook(home: string, folder: string, network?: any) {
  const app = await open("../../App.tsx", {
    width: 1280,
    height: 860,
    platform: "macos",
    storage: { "dsh.storywriting.welcomeSeen": "1" },
    modules: { os: { homedir: home } },
    ...(network ? { network } : {}),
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
  for (const cand of ["detailLevel-1", "detailLevel-code", "detailLevel-2"]) {
    try { await app.press("id:" + cand); } catch {}
    await app.wait(60);
    if (widthOf() >= 30) return;
  }
  await app.waitUntil(() => widthOf() >= 30);
}

async function switchLevel(app: any, targetLevelId: string): Promise<void> {
  await openLevelCapsule(app);
  await app.waitFor("id:" + targetLevelId);
  await app.press("id:" + targetLevelId);
}

async function selectRenderedA(app: any): Promise<void> {
  await app.type("id:renderedLayerView", "");
  await app.keyboard.press("arrowleft");
  await app.keyboard.press("mod+a");
  await app.wait(80);
}
async function selectRenderedB(app: any): Promise<void> {
  await app.drag("id:renderedLayerView", { x: 80, y: 0 }, { hold: 50 });
}

test("层级渲染与编码层联动：编码层为无额外组件的 IDE 面（行号+当前行标记+标签高亮），编码层图标与图层同形只标红、界面无随意切格式按钮", async () => {
  const home = join("/tmp", `nsh-detail-md-${randomUUID()}`);
  const mdRoot = "# 起笔标题\n\n" + ROOT;
  const anchorStart = mdRoot.indexOf(S1);
  const layers = [{ id: "l2-a", parentId: "", anchorStart, anchorEnd: anchorStart + S1.length, anchorText: S1, text: L2_TEXT, at: 100 }];
  const { folder } = await seedDetailBook(home, mdRoot, layers);
  try {
    const app = await openSeededBook(home, folder);
    const rendered = (): string => app.texts("id:renderedLayerView").join("");
    expect(rendered()).toContain("起笔标题");
    expect(rendered()).not.toContain("# 起笔标题");
    expect(rendered()).toContain(ROOT);

    await switchLevel(app, "detailLevel-2");
    await app.waitUntil(() => rendered().includes(L2_TEXT));
    expect(rendered()).toContain(L2_TEXT + "，" + S2 + "。");

    // 打开最底下编码层：外层无额外徽标栏/提示/切换按钮组件，直接是代码编辑器 + 行号 + 当前行高亮。
    await app.press("id:detailStackPoly-code");
    await app.waitFor("id:codeLayerEditor");
    await app.waitUntil(() => (app.layout("id:detailLevelControl")?.width ?? 999) < 30); // 等顶部胶囊空闲收回
    expect(app.count("id:codeFormatToggle")).toBe(0); // 编码层视图内部没有格式切换组件
    expect(app.texts()).not.toContain("改代码控制上方渲染");
    const expectedTopSource = "## 第一章\n\n" + mdRoot; // 编码层稳定基础源 = 标题 + node.text（不随最高层字段漂移）
    expect(String(app.value("id:codeLayerEditor"))).toBe(expectedTopSource); // 首行节点标题 + 最高层（第 2 层）真实文本

    await app.waitFor("id:codeLineNo-1");
    await app.waitFor("id:codeLineNo-5");
    expect(app.count("id:codeLineNo-6")).toBe(0); // "# 第一章\n\n# 起笔标题\n\n正文" 共 5 行
    expect(app.texts("id:codeLineNo-1")).toContain("1");
    expect(app.texts("id:codeLineNo-5")).toContain("5");
    const ln1 = app.layout("id:codeLineNo-1")!;
    const ln2 = app.layout("id:codeLineNo-2")!;
    const ln3 = app.layout("id:codeLineNo-3")!;
    const ln4 = app.layout("id:codeLineNo-4")!;
    const ln5 = app.layout("id:codeLineNo-5")!;
    expect(ln2.y - ln1.y).toBeCloseTo(ln1.height, 0);
    expect(ln4.y).toBeGreaterThan(ln3.y);
    expect(Math.abs((ln5.y - ln4.y) - ln4.height)).toBeLessThan(2.5);
    expect(app.shows("id:codeActiveLineBg")).toBe(true);
    expect(app.shows("id:codeActiveLineBar")).toBe(true);

    const tagStyle = app.spanStyle("id:codeLayerEditor >> text:## 第一章");
    const bodyStyle = app.spanStyle("text:" + S2);
    expect(String(tagStyle.color).toLowerCase()).not.toBe(String(bodyStyle.color).toLowerCase());

    // 在编码层改基础正文：整段写回 node.text，切到第 1 层 Markdown 立即按新源码渲染
    const tailLen = ("，" + S2 + "。").length;
    for (let i = 0; i < tailLen + 1; i++) await app.keyboard.press("arrowleft");
    await app.type("id:codeLayerEditor", "蓝");
    const pos = mdRoot.length - tailLen - 1;
    const expectedMd = mdRoot.slice(0, pos) + "蓝" + mdRoot.slice(pos);
    await app.waitUntil(() => String(app.value("id:codeLayerEditor") ?? "") === "## 第一章\n\n" + expectedMd);
    await app.press("id:detailStackPoly-1");
    await app.waitFor("id:renderedLayerView");
    const around = expectedMd.slice(pos - 3, pos + 4);
    await app.waitUntil(() => rendered().includes(around));
    expect(rendered()).toContain(around);

    await app.press("id:detailStackPoly-code");
    await app.waitFor("id:codeLayerEditor");

    // 层级胶囊中编码层与普通层同一图层图标只标红，且胶囊内不再提供格式切换选项。
    const lightOpts = detailLevelOptions(3, true);
    expect(lightOpts.length).toBe(4); // 第1/2/3层 + 编码层，无多余格式项
    expect(lightOpts[3].value).toBe("code");
    expect(lightOpts[3].glyph).toBe(lightOpts[0].glyph);
    expect(lightOpts[0].glyph).toBe(GLYPH_LAYERS);
    expect(lightOpts[3].glyphColor).toBe("#d93025");
    expect(lightOpts[3].labelColor).toBe("#d93025");
    expect(lightOpts[0].glyphColor).toBeUndefined();
    expect(detailLevelOptions(2, false)[2].glyphColor).toBe("#f05545");
    await openLevelCapsule(app);
    expect(app.count("id:codeFormatToggle")).toBe(0);
    expect(app.texts()).not.toContain("切到 LaTeX");
    expect(app.shows("id:codeLayerEditor")).toBe(true);

  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("含子节点的目录项在其它层级显示章节标题：L2 渲染有各章标题，编码层也含各章标题且可改某章正文", async () => {
  const home = join("/tmp", `nsh-vol-titles-${randomUUID()}`);
  const { folder } = await seedBookNodes(home, [{
    id: "v1", title: "第一卷", level: "volume", text: "", detailLayers: [], children: [
      { id: "c1", title: "第一章 起笔", level: "chapter", text: "他推门。", detailLayers: [{ id: "e1", parentId: "", anchorStart: 0, anchorEnd: 4, anchorText: "他推门。", text: "他缓缓推开旧木门。", at: 1 }], children: [] },
      { id: "c2", title: "第二章 入城", level: "chapter", text: "她进城。", detailLayers: [], children: [] },
    ],
  }]);
  try {
    const app = await openSeededBook(home, folder);
    if (!app.shows("id:rail-start")) {
      await app.press("id:writeRailToggle");
      await app.waitFor("id:rail-start");
    }
    await app.press("id:writeNode-v1");
    await app.waitFor("id:renderedLayerView");

    // 切到第 2 层：容器渲染视图里两章子标题都在。
    await app.press("id:detailStackPoly-2");
    await app.waitFor("id:renderedLayerView");
    await app.waitUntil(() => app.texts("id:renderedLayerView").join("").includes("第二章 入城"));
    const l2Text = app.texts("id:renderedLayerView").join("");
    expect(l2Text).toContain("第一章 起笔");
    expect(l2Text).toContain("第二章 入城");
    expect(l2Text).toContain("他缓缓推开旧木门。");
    expect(l2Text).toContain("她进城。");

    // 再切到编码层：默认最高层源码也带各章标题与行号，编辑第二章正文只写回第二章。
    await app.press("id:detailStackPoly-code");
    await app.waitFor("id:codeLayerEditor");
    await app.waitUntil(() => String(app.value("id:codeLayerEditor") ?? "").includes("第二章 入城"));
    const codeText = String(app.value("id:codeLayerEditor"));
    expect(codeText).toContain("第一章 起笔");
    expect(codeText).toContain("第二章 入城");
    expect(codeText).toContain("他推门。"); // 容器编码层显示稳定基础源正文（不随查看层或字段切片重拼）
    expect(app.shows("id:codeLineNo-1")).toBe(true);

    // 光标移到文末即第二章正文末尾，追加一句（第二章为纯根正文片段，安全写回 c2.text）。
    await app.type("id:codeLayerEditor", "");
    await app.keyboard.press("mod+arrowdown");
    await app.type("id:codeLayerEditor", "夜雪初霁。");
    await app.press("id:detailStackPoly-2");
    await app.waitFor("id:renderedLayerView");
    await app.waitUntil(() => app.texts("id:renderedLayerView").join("").includes("夜雪初霁。"));
    expect(app.texts("id:renderedLayerView").join("")).toContain("她进城。夜雪初霁。");
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("层级胶囊超时收回时间与字号胶囊一致（共用组件默认超时与收回时长）", async () => {
  const home = join("/tmp", `nsh-detail-timeout-${randomUUID()}`);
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

test("渲染层选中文字新增第 2 层：底部弹动作条，点击后停在第 1 层且生成第 2 层切层片", async () => {
  const home = join("/tmp", "nsh-detail-sel-" + randomUUID()); 
  const longRoot = "清晨的白塔港起了薄雾，阿蘅沿着潮湿的石板路慢慢往码头走，海风把她的围巾吹得猎猎作响。街角早点铺刚掀开蒸笼，白汽混着咸腥味扑面而来。".repeat(4);
  const { folder } = await seedDetailBook(home, longRoot);
  try {
    const app = await openSeededBook(home, folder);
    await app.waitFor("id:renderedLayerView");
    await selectRenderedA(app);
    await app.waitFor("id:detailBubbleMenu", { timeout: 4000 });
    await app.press("id:detailAddLayerBtn");
    await app.waitUntil(() => app.count("id:detailStackPoly-2") === 1);
    expect(app.shows("id:renderedLayerView")).toBe(true);
    expect(app.texts("id:renderedLayerView").join("")).toContain(longRoot.slice(0, 10));
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("渲染层选中文字 AI 生成：等流式写入第 2 层后切到第 2 层看到渲染后的 AI 描写", async () => {
  const home = join("/tmp", "nsh-detail-ai-" + randomUUID()); 
  const aiText = "今日天朗气清，阳光穿过梧桐叶隙洒在青石板上，空气里没有一丝云的影子。";
  const longRoot = "清晨的白塔港起了薄雾，阿蘅沿着潮湿的石板路慢慢往码头走，海风把她的围巾吹得猎猎作响。街角早点铺刚掀开蒸笼，白汽混着咸腥味扑面而来。".repeat(4);
  const { folder } = await seedDetailBook(home, longRoot);
  const network = {
    "POST https://fake-llm.local/v1/chat/completions": {
      status: 200,
      headers: { "content-type": "text/event-stream" },
      body: sseBody(aiText),
    },
  };
  try {
    await writeSettings(home);
    const app = await openSeededBook(home, folder, network);
    await app.waitFor("id:renderedLayerView");
    await selectRenderedA(app);
    await app.waitFor("id:detailAiLayerBtn", { timeout: 4000 });
    await app.press("id:detailAiLayerBtn");
    await app.waitUntil(() => app.count("id:detailStackPoly-2") === 1, { timeout: 6000 }); // 字段写入且流式完成后再切层
    await app.press("id:detailStackPoly-2");
    await app.waitFor("id:renderedLayerView");
    await app.waitUntil(() => app.texts("id:renderedLayerView").join("").includes(aiText));
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("树第 3 级标题：编码层首行标题与数字层同源且级别按全书固定，不因切换选中项大小跳变", async () => {
  const home = join("/tmp", "nsh-l3-unified-" + randomUUID());
  const l1Body = "底稿原文内容";
  const l2Body = "第2层细化正文";
  const nodes = [{
    id: "v1", title: "第一卷", level: "volume", children: [{
      id: "c1", title: "第一章", level: "chapter", children: [{
        id: "sub3", title: "三级小节", level: "section", text: l1Body,
        detailLayers: [{ id: "e3", parentId: "", anchorStart: 0, anchorEnd: l1Body.length, anchorText: l1Body, text: l2Body, at: 1 }], children: [],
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
    const rendered = (): string => app.texts("id:renderedLayerView").join("");
    expect(rendered()).toContain(l1Body);
    expect(rendered()).not.toContain(l2Body);
    const fontWhenAlone = app.spanStyle("id:renderedLayerView >> text:三级小节").fontSize;
    // 切到第 2 层数字层：标题不变，Markdown 显示第 2 层真实内容
    await app.press("id:detailStackPoly-2");
    await app.waitUntil(() => rendered().includes(l2Body));
    expect(rendered()).not.toContain(l1Body);
    expect(app.texts("id:renderedLayerView").join("").startsWith("三级小节")).toBe(true);
    // 切到编码层：首行固定 ### 三级小节，正文为存储的真实基础源 node.text；切走再切回源码一字不变
    await app.press("id:detailStackPoly-code");
    await app.waitFor("id:codeLayerEditor");
    const baseCode = "### 三级小节\n\n" + l1Body;
    await app.waitUntil(() => String(app.value("id:codeLayerEditor") ?? "") === baseCode);
    await app.press("id:detailStackPoly-2");
    await app.waitFor("id:renderedLayerView");
    await app.press("id:detailStackPoly-code");
    await app.waitFor("id:codeLayerEditor");
    expect(String(app.value("id:codeLayerEditor"))).toBe(baseCode); // 仅查看切层绝不改源码
    // 在编码层正文末尾打字编辑源码 -> 写回 node.text -> 第 1 层渲染直接跟随新源码
    await app.type("id:codeLayerEditor", "改");
    await app.press("id:detailStackPoly-1");
    await app.waitFor("id:renderedLayerView");
    await app.waitUntil(() => rendered().includes(l1Body + "改"));
    expect(app.texts("id:renderedLayerView").join("").startsWith("三级小节")).toBe(true);
    // 单独选中子项时的 ### 字号与选中父级第一章视图里三级小节字号完全一致（不随选谁而大小变化）
    await app.press("id:writeNode-c1");
    await app.waitFor("id:renderedLayerView");
    await app.waitUntil(() => app.texts("id:renderedLayerView").join("").includes("三级小节"));
    expect(app.spanStyle("id:renderedLayerView >> text:三级小节").fontSize).toBe(fontWhenAlone);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

async function writeSettings(home: string): Promise<void> {
  await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({
    library: defaultLibraryOf(home),
    providers: [{ id: "custom:test", name: "测试模型", baseURL: "https://fake-llm.local/v1", models: ["fake-model"], apiKey: "test-key" }],
    roles: { suggest: { provider: "custom:test", model: "fake-model" } },
  }));
}