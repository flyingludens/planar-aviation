/** 复现并守护：第1层选句建层后的气泡位置、第2层字段颜色标识，以及第2层直接输入不丢大段尾文。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath } from "../data/io.js";

const defaultLibraryOf = (home: string): string => join(home, ".dsh", "storywriting", "library");

async function seedLeafBook(home: string, rootText: string) {
  const libDir = defaultLibraryOf(home);
  await ensureDir(libDir);
  const created = await createBook(libDir, "层级编辑测试书");
  const first = await readBook(libDir, created.folder);
  const nodes = [{ id: "c1", title: "第一章", level: "chapter", text: rootText, children: [] }];
  await writeBook(libDir, { ...first.book, nodes }, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  return { libDir, folder: created.folder };
}

async function openSeededBook(home: string, folder: string) {
  const app = await open("../../App.tsx", {
    width: 1280,
    height: 860,
    platform: "macos",
    storage: { "dsh.storywriting.welcomeSeen": "1" },
    modules: { os: { homedir: home } },
  });
  await app.waitFor("id:shelfPage");
  await app.press("id:shelfBook-" + folder);
  await app.waitFor("id:writePage");
  await app.waitFor("id:renderedLayerView");
  return app;
}

/** 用键盘把纯文本 [start, end) 精确选中，避免鼠标拖选像素误差。 */
async function selectPlainRange(app: any, start: number, end: number): Promise<void> {
  await app.type("id:renderedLayerView", "");
  await app.keyboard.press("mod+a");
  await app.keyboard.press("arrowleft");
  for (let i = 0; i < start; i++) await app.keyboard.press("arrowright");
  for (let i = 0; i < end - start; i++) await app.keyboard.press("shift+arrowright");
  await app.wait(120);
}

async function saveAndReadText(home: string, folder: string, app: any) {
  if (!app.shows("id:rail-save")) { await app.press("id:writeRailToggle"); await app.waitFor("id:rail-save"); }
  await app.press("id:rail-save");
  await app.waitUntil(() => app.texts().some((t: string) => t.includes("已保存")));
  const loaded = await readBook(join(home, ".dsh", "storywriting", "library"), folder);
  return (loaded.book.nodes as any[]).find((n: any) => n.id === "c1");
}

test("第1层选句建层→切第2层：字段有底色标识、按钮贴着选区而非左下角，输入后尾文与底稿均不丢", async () => {
  const home = join("/tmp", "nsh-l2-edit-" + randomUUID());
  const lead = "清晨的白塔港起了薄雾，阿蘅沿着潮湿的石板路慢慢往码头走。";
  const picked = "海风把她的围巾吹得猎猎作响";
  const mid = "，她在栈桥边停了一下脚步。";
  const tail = "街角早点铺刚掀开蒸笼，白汽混着咸腥味扑面而来，码头尽头的钟声一连响了七下，这是绝不能丢的后半段文字。";
  const rootText = lead + picked + mid + tail;
  const { libDir, folder } = await seedLeafBook(home, rootText);
  try {
    const app = await openSeededBook(home, folder);
    // 编辑器纯文本 = 标题 + "\n" + 正文（段落之间单 \n）
    const plainPrefix = "第一章\n" + lead;
    const s0 = plainPrefix.length;
    const s1 = s0 + picked.length;
    await selectPlainRange(app, s0, s1);
    await app.waitFor("id:detailBubbleMenu", { timeout: 4000 });

    // 1) 浮出按钮位置：不能是写死在左下角的 bottom:12 / left:24，且宽度完整容纳两个按钮
    const bar = app.layout("id:detailBubbleMenu")!;
    const wrapBox = app.layout("id:renderedLayerWrap")!;
    expect(bar).not.toBeNull();
    expect(bar.clipped).toBe(false);
    expect(bar.width).toBeGreaterThan(100);
    expect(bar.y).toBeLessThan(wrapBox.y + wrapBox.height - 80);

    // 2) 点击新增层级后回到第1层，再切到第2层
    await app.press("id:detailAddLayerBtn");
    await app.waitUntil(() => app.count("id:detailStackPoly-2") === 1);
    expect(app.shows("id:detailBubbleMenu")).toBe(false); // 建层后选区动作条已收起
    await app.press("id:detailStackPoly-2");
    await app.waitFor("id:renderedLayerView");
    const l2TextBefore = app.texts("id:renderedLayerView").join("");
    expect(l2TextBefore).toContain(picked);
    expect(l2TextBefore).toContain(tail);
    const plainVal = String(app.value("id:renderedLayerView") ?? "");
    expect(plainVal).toContain(lead + picked + mid + tail); // 字段高亮不造成任何换行

    // 3) 第2层被建层的句子区域有颜色标识，未建层的尾文区域无该底色
    const fieldSpan = app.spanStyle("id:renderedLayerView >> text:" + picked);
    const bg = String(fieldSpan.backgroundColor ?? "");
    expect(bg === "" || bg === "#00000000").toBe(false);
    expect(bg.toLowerCase()).toContain("4a3d1c");
    const tailSpan = app.spanStyle("id:renderedLayerView >> text:" + tail.slice(0, 12));
    const tailBg = tailSpan.backgroundColor ?? null;
    expect(tailBg === null || tailBg === "#00000000").toBe(true);

    // 4) 切换后光标已落在本层字段末尾，直接输入几个字（完全模拟用户「切到下一层输入几个字」）
    await app.type("id:renderedLayerView", "缓缓转身");
    const expectedField = picked + "缓缓转身";
    await app.waitUntil(() => app.texts("id:renderedLayerView").join("").includes(expectedField));
    const afterRender = app.texts("id:renderedLayerView").join("");
    expect(afterRender).toContain(expectedField);
    expect(afterRender).toContain(mid.replace(/^，/, ""));
    expect(afterRender).toContain(tail); // 后面大段文字完整保留

    // 5) 保存落盘验证：字段 text 更新，而第1层 node.text 底稿不被第2层输入污染、尾文也在
    const savedNode = await saveAndReadText(home, folder, app);
    const flatLayers = savedNode.detailLayers ?? [];
    const entry = flatLayers.find((e: any) => e.parentId === "") ?? flatLayers[0];
    expect(entry).toBeTruthy();
    expect(entry.text).toContain("缓缓转身");
    expect(entry.text).toContain(picked);
    expect(String(savedNode.text)).toBe(rootText); // 底稿一字未动

    // 切回第1层仍显示完整原底稿
    await app.press("id:detailStackPoly-1");
    await app.waitFor("id:renderedLayerView");
    await app.waitUntil(() => app.texts("id:renderedLayerView").join("").includes(tail));
    expect(app.texts("id:renderedLayerView").join("")).not.toContain("缓缓转身");
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("第1层正文含 ## 标题时直接往后书写：后续小节与大段尾部内容完整落盘", async () => {
  const home = join("/tmp", "nsh-l1-md-edit-" + randomUUID());
  const body = "第一段开场文字。\n\n## 第二节小标题\n\n第二节正文内容。\n\n## 第三节小标题\n\n第三节结尾绝不能丢。";
  const { folder } = await seedLeafBook(home, body);
  try {
    const app = await openSeededBook(home, folder);
    expect(app.texts("id:renderedLayerView").join("")).not.toContain("## 第二节");
    await app.type("id:renderedLayerView", "补写结尾句");
    await app.waitUntil(() => app.texts("id:renderedLayerView").join("").includes("补写结尾句"));
    const savedNode = await saveAndReadText(home, folder, app);
    const t = String(savedNode.text);
    expect(t).toContain("补写结尾句");
    expect(t).toContain("第二节正文内容。");
    expect(t).toContain("## 第三节小标题");
    expect(t).toContain("第三节结尾绝不能丢。");
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});
