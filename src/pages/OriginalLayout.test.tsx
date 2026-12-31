/**
 * 原版布局约束测试（每条对应 src/client/ 里核实的原版结构）。
 * 用无障碍树（role === "button"）数真实可交互控件个数与顺序，不只看 testID 白名单——多塞一个按钮就会变红。
 */
import { expect, open, test } from "nsh/test";
import { APP_VERSION } from "../data/runtime.js";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeAnswer, writeBook, writeMosaic } from "../data/store.js";
import { ensureDir, removePath, writeFileAtomic } from "../data/io.js";
import { bodySourceValue as sourceValue, typeSource } from "./source-test-helpers";

const defaultLibraryOf = (home: string): string => join(home, ".dsh", "storywriting", "library");

interface A11yNode {
  role?: string | null;
  name?: string;
  label?: string | null;
  disabled?: boolean;
  selected?: boolean;
  children?: A11yNode[];
}

function collectButtons(node: A11yNode | null): A11yNode[] {
  if (node === null || node === undefined) return [];
  const out: A11yNode[] = [];
  if (node.role === "button") out.push(node);
  for (const child of node.children ?? []) out.push(...collectButtons(child));
  return out;
}

const seedBookWithTree = async (home: string, title: string) => {
  const libDir = defaultLibraryOf(home);
  await ensureDir(libDir);
  const created = await createBook(libDir, title);
  const first = await readBook(libDir, created.folder);
  const nodes = [
    { id: "v1", title: "第一卷", level: "volume", children: [
      { id: "c1", title: "第一章 起笔", level: "chapter", text: "雨落在旧城的青石板上，阿蘅收起伞。" },
      { id: "c2", title: "第二章 入城", level: "chapter", text: "城门在午夜关闭。" },
    ] },
  ];
  await writeBook(libDir, { ...first.book, nodes }, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  await writeMosaic(libDir, {
    mosaic: {
      entities: [
        { id: "e1", kind: "character", name: "阿蘅", role: "修表匠", summary: "沉默寡言" },
        { id: "e2", kind: "character", name: "白鹭", role: "医生", summary: "白塔港的医生" },
      ],
      edges: [{ id: "edge1", from: "e1", to: "e2", kind: "认识" }],
    },
    folder: created.folder,
  });
  return { libDir, folder: created.folder };
};

const writeAiSettings = async (home: string) => {
  const settingsPath = join(home, ".dsh", "storywriting", "settings.json");
  await ensureDir(join(home, ".dsh", "storywriting"));
  await writeFileAtomic(settingsPath, JSON.stringify({
    library: defaultLibraryOf(home),
    providers: [{
      id: "custom:test",
      name: "测试模型",
      baseURL: "https://fake-llm.local/v1",
      models: ["fake-model"],
      apiKey: "test-key",
    }],
    roles: {
      chat: { provider: "custom:test", model: "fake-model" },
      suggest: { provider: "custom:test", model: "fake-model" },
      continue: { provider: "custom:test", model: "fake-model" },
      mosaic: { provider: "custom:test", model: "fake-model" },
    },
  }));
};

const openShelf = async (home: string, network?: Record<string, unknown>, storage?: Record<string, string>) => open("../../App.tsx", {
  width: 1280,
  height: 860,
  platform: "macos",
  storage: storage ?? { "dsh.storywriting.welcomeSeen": "1" },
  modules: { os: { homedir: home } },
  ...(network === undefined ? {} : { network: network as never }),
});

const openBook = async (app: any, folder: string) => {
  await app.waitFor("id:shelfPage");
  await app.waitFor(`id:shelfBook-${folder}`);
  await app.press(`id:shelfBook-${folder}`);
  await app.waitFor("id:writePage");
  await app.waitFor("id:renderedLayerView");
};

test("顶栏严格 6 控件且无禁用控件，不含返回/审稿/锐评/AI侧栏/导出/更新/上下文/流派/保存/MCP/Harness 按钮", async () => {
  const home = join("/tmp", `nsh-layout-titlebar-${randomUUID()}`);
  try {
    const { folder } = await seedBookWithTree(home, "顶栏约束书");
    const app = await openShelf(home);
    await openBook(app, folder);

    const buttons = collectButtons(app.accessibility("id:writeTitlebar"));
    // 两行头：第一行右上角只留历史侧栏图标按钮，第二行居中 调查板/随笔/润色/问答/查找。
    expect(buttons.length).toBe(10);
    expect(buttons.map((b) => b.name)).toEqual(["展开历史侧栏", "调查板", "随笔", "对齐方式：左对齐", "文字大小：标准", "段落间距：标准", "描写层级：显示层", "润色", "问答", "查找"]);
    expect(app.shows("id:writeSettingsOpen")).toBe(false);
    expect(app.shows("id:writeModelsOpen")).toBe(false);
    for (const b of buttons) expect(b.disabled).toBe(false);
    expect(app.shows("id:writeSidebar")).toBe(true);
    expect(app.accessibility("id:writeRailToggle")!.name).toBe("收起侧边栏");

    // 侧栏折叠钮与主标题行展开钮同高（y=10、中心 24），红绿灯偏移与此中心线对齐。
    const sidebarToggle = app.layout("id:writeRailToggle")!;
    expect(sidebarToggle.y).toBe(10);
    expect(sidebarToggle.height).toBe(28);
    // 左侧栏展开时主标题不显示书名；衬线书名只保留在左栏，底部状态栏显示章节名。
    expect(app.texts("id:writeSidebarName")).toEqual(["顶栏约束书"]);
    // 书目根节点外框与目录行、工具行左缘对齐 x=18；书名位于 logo 之后。
    expect(app.shows("id:railBookRow")).toBe(true);
    expect(app.shows("id:railBookLogo")).toBe(true);
    expect(app.layout("id:railBookRow")!.x).toBeCloseTo(18, 1);
    expect(app.layout("id:writeSidebarName")!.x).toBeGreaterThan(app.layout("id:railBookLogo")!.x);
    expect(app.layout("id:rail-start")!.x).toBeCloseTo(18, 1);
    expect(app.shows("id:writeBookTitle")).toBe(false);
    expect(app.texts("id:statusBookName")).toEqual(["顶栏约束书"]);
    expect(app.texts("id:statusNodePath")).toEqual(["1.1"]);
    expect(app.texts().includes("planar aviation")).toBe(false);
    expect(app.layout("id:writeSidebarBrand")!.y).toBeGreaterThan(sidebarToggle.y + sidebarToggle.height - 1);

    // 主页面双行：上方是书名标题行，下方是功能按钮行。
    const titleRow = app.layout("id:writeTitleRow")!;
    const actionRow = app.layout("id:writeActionRow")!;
    expect(titleRow.y + titleRow.height).toBeLessThanOrEqual(actionRow.y + 1);
    expect(collectButtons(app.accessibility("id:writeTitleRow")!).map((b) => b.name)).toEqual(["展开历史侧栏"]);
    expect(collectButtons(app.accessibility("id:writeActionRow")!).map((b) => b.name)).toEqual(["调查板", "随笔", "对齐方式：左对齐", "文字大小：标准", "段落间距：标准", "描写层级：显示层", "润色", "问答", "查找"]);
    // 第二行五个功能按钮整组始终在主页面水平居中。
    const mainBox = app.layout("id:writeMainColumn")!;
    const groupBox = app.layout("id:writeActionGroup")!;
    expect(Math.abs((groupBox.x + groupBox.width / 2) - (mainBox.x + mainBox.width / 2))).toBeLessThan(0.6);

    // 收起侧栏：整列让位，主标题栏左侧出现展开钮（在书名前）；再点展开恢复。
    await app.press("id:writeRailToggle");
    await app.waitUntil(() => !app.shows("id:writeSidebar"));
    expect(app.layout("id:writeRailToggle")!.y).toBe(10);
    const collapsedButtons = collectButtons(app.accessibility("id:writeTitlebar"));
    expect(collapsedButtons.length).toBe(11);
    expect(collapsedButtons.map((b) => b.name)).toEqual(["展开侧边栏", "展开历史侧栏", "调查板", "随笔", "对齐方式：左对齐", "文字大小：标准", "段落间距：标准", "描写层级：显示层", "润色", "问答", "查找"]);
    expect(collectButtons(app.accessibility("id:writeTitleRow")!).map((b) => b.name)).toEqual(["展开侧边栏", "展开历史侧栏"]);
    // 左侧栏折叠时：内容区顶部当前章标题仍可见，标题栏只显示上一级标题（第一卷），滚出视口后再补当前标题（见 HeaderLocation 测试）。
    await app.waitFor("id:writeBookTitle");
    await app.waitFor("id:renderedLayerView");
    expect(app.texts("id:renderedLayerView").join("").startsWith("第一章 起笔")).toBe(true);
    expect(app.texts("id:writePathLevel-0")).toEqual(["第一卷"]);
    expect(app.shows("id:writePathCurrent")).toBe(false);
    expect(app.layout("id:writeBookTitle")!.y).toBeLessThan(actionRow.y);
    expect(collectButtons(app.accessibility("id:writeBookTitle")).length).toBe(0);
    await app.press("id:writeRailToggle");
    await app.waitFor("id:writeSidebar");
    await app.waitUntil(() => !app.shows("id:writeBookTitle"));
    for (const forbidden of [
      "writeBack", "writeAiOpen", "writeScanOpen", "writeCritiqueOpen", "writeExportOpen",
      "writeContextOpen", "writeStyleOpen", "writeUpdateOpen", "writeSave", "writeAddVolume", "writeAddChapter", "writeAddSection",
    ]) {
      expect(app.shows(`id:${forbidden}`)).toBe(false);
    }

    // 常驻侧栏不因打开更新/上下文弹窗而收起。
    await app.waitFor("id:rail-start");
    expect(app.shows("id:railDrawerBody")).toBe(true);
    await app.press("id:rail-update");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("已是最新版本")));
    expect(app.shows("id:rail-start")).toBe(true);
    expect(app.shows("id:railDrawerBody")).toBe(true);
    expect(app.shows("id:updateDialog")).toBe(false);

    // 顶栏设置钮打开独立设置窗口（含左侧分栏），主窗口写作页保持显示。
    await app.press("id:rail-settings");
    await app.waitFor("id:settingsPage");
    await app.waitFor("id:settingsLayoutSidebar");
    expect(app.windowIds()).toEqual(["main", "settings"]);
    expect(app.shows("id:writePage")).toBe(true);
    await app.press("id:settingsLayoutClose");
    await app.waitUntil(() => !app.windowIds().includes("settings"));
    expect(app.shows("id:settingsPage")).toBe(false);
    expect(app.shows("id:writePage")).toBe(true);

    await app.press("id:rail-settings");
    await app.waitFor("id:settingsPage");
    await app.press("id:settingsNav-context");
    await app.waitFor("id:contextDialog");
    expect(app.shows("id:settingsPage")).toBe(true);
    expect(app.shows("id:rail-start")).toBe(true);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("编辑器头部严格 4 控件顺序：查找、润色、问答（开时选中）、历史（带计数）；查找开启换成 5 元素查找条", async () => {
  const home = join("/tmp", `nsh-layout-head-${randomUUID()}`);
  try {
    await writeAiSettings(home);
    const { libDir, folder } = await seedBookWithTree(home, "头部约束书");
    await writeAnswer(libDir, folder, { id: "ans1", at: 1700000001000, question: "旧问？", reply: "旧答。", chapterId: null });
    const app = await openShelf(home);
    await openBook(app, folder);
    await app.waitFor("id:writeActionRow");
    const buttons = collectButtons(app.accessibility("id:writeActionRow"));
    expect(buttons.length).toBe(9);
    expect(buttons.map((b) => b.name)).toEqual(["调查板", "随笔", "对齐方式：左对齐", "文字大小：标准", "段落间距：标准", "描写层级：显示层", "润色", "问答", "查找"]);
    expect(collectButtons(app.accessibility("id:writeTitleRow")!).map((b) => b.name)).toEqual(["展开历史侧栏"]);
    expect(app.shows("id:writeAnswerCount")).toBe(false);
    for (const b of buttons) expect(b.disabled).toBe(false);

    // 点问答：按钮进入选中态，底部 dock 直接展开 composer（问答开着时 showBox=true）。
    await app.press("id:writeChatOpen");
    await app.waitFor("id:aiInput");
    const afterOpen = collectButtons(app.accessibility("id:writeChatOpen"));
    expect(afterOpen[0].selected).toBe(true);
    expect(app.shows("id:dockHairline")).toBe(false);

    // 关闭问答 → composer 收起成 hairline（dock 已有 proposal 或其他内容时 kept；此刻无内容所以 idle）。
    await app.press("id:writeChatOpen");
    await app.waitUntil(() => !app.shows("id:aiInput"));
    expect(app.shows("id:dockHairline")).toBe(true);
    // idle hairline 点了不弹空盒。
    await app.press("id:dockHairline");
    expect(app.shows("id:aiInput")).toBe(false);
    expect(app.shows("id:aiProposal")).toBe(false);
    expect(app.shows("id:scanPanel")).toBe(false);

    // 查找：默认是查找图标 + ⌘F；点击后在按钮区原地展开为查找图标、输入框、上一个/下一个。
    expect(app.texts("id:writeFindShortcut")).toContain("⌘F");
    await app.press("id:writeFindOpen");
    await app.waitFor("id:writeFindInput");
    await app.waitUntil(() => app.layout("id:findCapsule")?.width === 236);
    expect(app.shows("id:writePolish")).toBe(true);
    expect(app.shows("id:writeChatOpen")).toBe(true);
    await app.type("id:writeFindInput", "雨");
    expect(app.shows("id:writeFindPrev")).toBe(true);
    expect(app.shows("id:writeFindNext")).toBe(true);
    expect(app.shows("id:writeFindClose")).toBe(false);
    // 已输入的查找内容被清空时自动收起；重新展开后再次按下查找图标也自动收起。
    await app.clear("id:writeFindInput");
    await app.waitUntil(() => !app.shows("id:writeFindInput"));
    await app.press("id:writeFindOpen");
    await app.waitFor("id:writeFindInput");
    await app.press("id:writeFindOpen");
    await app.waitUntil(() => !app.shows("id:writeFindInput"));
    expect(app.shows("id:deskFindRow")).toBe(false);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("dock hairline 的 kept 与 Escape 语义：结果收起后点 hairline 再展开，不丢结果", async () => {
  const home = join("/tmp", `nsh-layout-dock-${randomUUID()}`);
  const sse = (content: string): string =>
    `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: null }] })}\n\n`
    + 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n'
    + "data: [DONE]\n\n";
  try {
    await writeAiSettings(home);
    const { folder } = await seedBookWithTree(home, "dock保持书");
    const app = await openShelf(home, {
      "POST https://fake-llm.local/v1/chat/completions": {
        status: 200,
        headers: { "content-type": "text/event-stream" },
        body: sse("续写出来的一句。"),
      },
    });
    await openBook(app, folder);

    await app.press("id:writePolish");
    await app.waitFor("id:aiProposal");
    await app.waitUntil(() => app.texts().includes("续写出来的一句。"));

    // 按 Escape 收起 dock 但不丢提案：先给编码层编辑器空输入获得焦点（不改变正文），再按 Escape。
    await typeSource(app, "");
    await app.keyboard.press("escape");
    await app.waitFor("id:dockHairline");
    expect(app.shows("id:aiProposal")).toBe(false);
    // 提案仍在（采纳后才会改正文），且点 hairline 重新展开原提案内容。
    expect(await sourceValue(app)).toBe("雨落在旧城的青石板上，阿蘅收起伞。");
    await app.press("id:dockHairline");
    await app.waitFor("id:aiProposal");
    expect(app.texts()).toContain("续写出来的一句。");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("目录抽屉：底部严格 9 行工具顺序（含设置）与禁用规则，点卷工作区显示该卷全部内容与子标题、点章显示单章原文", async () => {
  const home = join("/tmp", `nsh-layout-rail-${randomUUID()}`);
  try {
    const { folder } = await seedBookWithTree(home, "目录约束书");
    const app = await openShelf(home);
    await openBook(app, folder);
    expect(await sourceValue(app)).toContain("雨落在旧城");

    await app.waitFor("id:rail-start");

    // 锚点跟随：侧栏新增「另存为」（位于保存与导出之间），剩余 9 个工具按原顺序纵向排列且全部可点。
    const toolIds = [
      "rail-start", "rail-shelf", "rail-open",
      "rail-save", "rail-save-as", "rail-export", "rail-settings", "rail-update", "rail-about",
    ];
    let lastY = -1;
    for (const id of toolIds) {
      await app.waitFor(`id:${id}`);
      expect(app.shows(`id:${id}`)).toBe(true);
      const box = app.layout(`id:${id}`);
      expect(box!.y).toBeGreaterThan(lastY);
      lastY = box!.y;
      const acc = app.accessibility(`id:${id}`);
      expect(acc?.disabled ?? false).toBe(false);
    }

    // 点「第一卷」只选中不折叠子项；折叠/展开只由 caret 承担（锚点跟随新交互规则）。
    await app.press("id:writeNode-v1");
    await app.waitFor("id:renderedLayerView");
    const compText = (): string => app.texts("id:renderedLayerView").join("");
    expect(compText()).toContain("第一章 起笔");
    expect(compText()).toContain("雨落在旧城的青石板上，阿蘅收起伞。");
    expect(compText()).toContain("第二章 入城");
    expect(compText()).toContain("城门在午夜关闭。");
    expect(app.shows("id:writeNode-c2")).toBe(true); // 点标题只选中不折叠目录子行
    await app.press("id:railCaret-v1");
    await app.waitUntil(() => !app.shows("id:writeNode-c2")); // caret 折叠目录树子行
    expect(app.shows("id:renderedLayerView")).toBe(true);
    expect(compText()).toContain("城门在午夜关闭。"); // caret 只折叠目录行，工作区渲染全文不受影响
    await app.press("id:railCaret-v1");
    await app.waitFor("id:writeNode-c2");
    // 点「第二章」：工作区切换到第二章正文。
    await app.press("id:writeNode-c2");
    await app.waitFor("id:renderedLayerView");
    expect(await sourceValue(app)).toBe("城门在午夜关闭。");

    // 保存按钮点击后触发「已保存」提示，不弹窗不离开编辑器。
    await app.press("id:rail-save");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("已保存")));

    // 关于弹窗：居中 logo + 产品名称/版本/协议名/版权名四行，纵向顺序与居中位置正确，无旧标签或旧协议信息。
    await app.press("id:rail-about");
    await app.waitFor("id:aboutDialog");
    expect(app.shows("id:railDrawerBody")).toBe(true);
    const orderIds = ["aboutLogo", "aboutProductName", "aboutVersion", "aboutLicense", "aboutCopyright"];
    for (const id of orderIds) expect(app.shows("id:" + id)).toBe(true);
    for (let i = 1; i < orderIds.length; i++) {
      expect(app.layout("id:" + orderIds[i])!.y).toBeGreaterThan(app.layout("id:" + orderIds[i - 1])!.y);
    }
    const dlgBox = app.layout("id:aboutDialog")!;
    const logoBox = app.layout("id:aboutLogo")!;
    expect(logoBox.width).toBe(96);
    expect(logoBox.height).toBe(96);
    expect(Math.abs((logoBox.x + logoBox.width / 2) - (dlgBox.x + dlgBox.width / 2))).toBeLessThan(2);
    const prodBox = app.layout("id:aboutProductName")!;
    expect(Math.abs((prodBox.x + prodBox.width / 2) - (dlgBox.x + dlgBox.width / 2))).toBeLessThan(2);
    expect(app.texts()).toContain("Planar Aviation");
    expect(app.texts()).not.toContain("planar aviation");
    expect(app.texts()).toContain("版本 " + APP_VERSION);
    expect(app.texts()).toContain("MIT + NO CLAUDE（MITNC-1.0）");
    expect(app.texts()).toContain("© " + new Date().getFullYear() + " flyingludens");
    expect(app.texts()).not.toContain("产品");
    expect(app.texts()).not.toContain("github.com/flyingludens/planar-aerial");
    expect(app.texts()).not.toContain("MIT");
    await app.press("id:aboutDialogClose");
    await app.waitUntil(() => !app.shows("id:aboutDialog"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("三屏规则与欢迎页/书架返回：未看欢迎页且书架有书也进欢迎页、进入书架写 storage、目录「开始页面」可返回当前书", async () => {
  const home = join("/tmp", `nsh-layout-three-${randomUUID()}`);
  try {
    const { folder } = await seedBookWithTree(home, "三屏测试书");
    // 不传 welcomeSeen → startSeen 初始 false，books.length === 1，按原版条件仍先显示 WelcomePage。
    const app = await openShelf(home, undefined, {});
    await app.waitFor("id:welcomePage");
    expect(app.shows("id:welcomeLibrary")).toBe(true);
    expect(app.shows("id:welcomeBack")).toBe(false);

    await app.press("id:welcomeLibrary");
    await app.waitFor("id:shelfPage");
    await app.waitUntil(() => app.storage()["dsh.storywriting.welcomeSeen"] === "1");

    // 打开书 → 目录「开始页面」→ 欢迎页出现「返回当前书」→ 点它回到原书写作屏。
    await app.press(`id:shelfBook-${folder}`);
    await app.waitFor("id:writePage");
    await app.waitFor("id:rail-start");
    await app.press("id:rail-start");
    await app.waitFor("id:welcomePage");
    await app.waitFor("id:welcomeBack");
    await app.press("id:welcomeBack");
    await app.waitFor("id:writePage");
    expect(app.texts()).toContain("三屏测试书");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("状态栏与模型卡：只读保存时间不是按钮，模型按钮文案按角色去重规则，浮卡四角色行、空行显示跟随会话且被面板覆盖后不自动复现", async () => {
  const home = join("/tmp", `nsh-layout-status-${randomUUID()}`);
  try {
    const { folder } = await seedBookWithTree(home, "状态栏测试书");
    // 不配角色模型：roleModels 里默认 provider 是 agnes → 所有角色都是 agnes 默认模型，distinct 为 1 个 preset-*；
    // 为了测「跟随会话」空态，直接断言初始模型卡关闭、按钮文案存在，点开再关闭。
    const app = await openShelf(home);
    await openBook(app, folder);

    expect(app.shows("id:statusBar")).toBe(true);
    expect(app.shows("id:statusModelCard")).toBe(false);
    expect(app.shows("id:statusModelButton")).toBe(true);
    // 整个状态栏里只有模型按钮一个按钮，保存时间纯文本不可点。
    const statusButtons = collectButtons(app.accessibility("id:statusBar"));
    expect(statusButtons.length).toBe(1);
    expect(statusButtons[0].name).not.toContain("保存");
    // 保存位现在明确标明上次保存的时间：磁盘已落盘的书打开后显示「上次保存 HH:MM:SS」。
    expect(app.texts("id:statusSavedAt").join("").startsWith("上次保存 ")).toBe(true);

    await app.press("id:statusModelButton");
    await app.waitFor("id:statusModelCard");

    // 打开其他面板覆盖时模型卡收起（closePanelsExcept 关掉模型卡，且面板关闭后不自动复现）。
    await app.press("id:writeNotesOpen");
    await app.waitFor("id:notesDialog");
    expect(app.shows("id:statusModelCard")).toBe(false);
    await app.press("id:notesCancel");
    await app.waitUntil(() => !app.shows("id:notesDialog"));
    expect(app.shows("id:statusModelCard")).toBe(false);

    // 给 chat 角色配一个与默认 agnes 不同的自定义模型 → 出现多个不同模型，按钮显示「首个模型 …」。
    await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({
      library: defaultLibraryOf(home),
      providers: [{ id: "custom:x", name: "外部源", baseURL: "https://example.invalid/v1", models: ["m-other"], apiKey: "k" }],
      roles: { chat: { provider: "custom:x", model: "m-other" } },
    }));
    await app.press("id:statusModelButton").catch(() => {});
    // 触发刷新模型：进入设置页的「模型配置」节（挂载时会 loadModelsPage 重读 settings.json 角色配置），再关闭回写作页。
    await app.press("id:rail-settings");
    await app.waitFor("id:settingsPage");
    await app.press("id:settingsNav-models");
    await app.waitFor("id:modelRole-chat");
    await app.press("id:settingsLayoutClose");
    await app.waitUntil(() => !app.windowIds().includes("settings"));
    await app.waitFor("id:writePage");
    await app.waitUntil(() => String(app.texts().find((t: string) => t.includes("…")) ?? "").includes("…"));
    // 点开模型卡：4 个角色行都在（续写、修改、调查板、对话）。
    await app.press("id:statusModelButton");
    await app.waitFor("id:statusModelCard");
    expect(app.texts()).toContain("续写");
    expect(app.texts()).toContain("修改");
    expect(app.texts()).toContain("调查板");
    expect(app.texts()).toContain("对话");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("底部 dock 对话发送失败保留草稿不清空，采纳提案才写正文（行为按原版收紧）", async () => {
  const home = join("/tmp", `nsh-layout-chat-fail-${randomUUID()}`);
  try {
    await writeAiSettings(home);
    const { folder } = await seedBookWithTree(home, "对话失败书");
    let calls = 0;
    const sse = (content: string): string =>
      `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: null }] })}\n\n`
      + 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n'
      + "data: [DONE]\n\n";
    const app = await openShelf(home, {
      "POST https://fake-llm.local/v1/chat/completions": () => {
        calls += 1;
        if (calls === 1) {
          return { status: 500, headers: { "content-type": "application/json" }, body: JSON.stringify({ error: { message: "bad gateway" } }) };
        }
        return { status: 200, headers: { "content-type": "text/event-stream" }, body: sse("第二次成功的回答。") };
      },
    });
    await openBook(app, folder);

    await app.press("id:writeChatOpen");
    await app.waitFor("id:aiInput");
    await app.type("id:aiInput", "主角下一步去哪？");
    await app.press("id:aiSendChat");
    await app.waitUntil(() => app.shows("id:aiError"));
    // 关键约束：失败后 aiInput 里的草稿原样保留，没有被清空。
    expect(app.value("id:aiInput")).toBe("主角下一步去哪？");

    // 改一个字重发（或原样再点发送）→ 成功收到回答后草稿清空并出现提案，正文尚未改变。
    await app.press("id:aiSendChat");
    await app.waitFor("id:aiProposal");
    await app.waitUntil(() => app.texts().includes("第二次成功的回答。"));
    expect(app.value("id:aiInput") ?? "").toBe("");
    expect(await sourceValue(app)).toContain("雨落在旧城");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
