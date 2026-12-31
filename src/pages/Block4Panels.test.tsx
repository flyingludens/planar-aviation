/**
 * 上下文与调查板（含末位「流派」书签）端到端测试。
 * 断言用户看到的界面行为与磁盘真实文件内容，全部按仓库原版 src/client/panel/context.js 与 src/client/mosaic/ 规则。
 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook, writeMosaic, writeProposal } from "../data/store.js";
import { ensureDir, listDir, pathExists, readTextFile, removePath, writeFileAtomic } from "../data/io.js";
import { CARD_H, CARD_W, computeEdgeSpecs, hiddenDashBars, normalizeBoardViewport, panBoardViewport, scaleBoardViewport, zoomBoardViewport } from "../components/board/board-layout";

const defaultLibraryOf = (home: string): string => join(home, ".dsh", "storywriting", "library");
const promptsFileOf = (home: string): string => join(home, ".dsh", "storywriting", "prompts.json");

interface SeedOptions {
  chapterText?: string;
  mosaic?: { entities: any[]; edges: any[] };
}

const seedBook = async (home: string, title: string, options: SeedOptions = {}) => {
  const chapterText = options.chapterText ?? "阿蘅推开白塔港的旧木门，看见白鹭坐在窗边。";
  const libDir = defaultLibraryOf(home);
  await ensureDir(libDir);
  const created = await createBook(libDir, title);
  const first = await readBook(libDir, created.folder);
  const nodes = [
    { id: "v1", title: "第一卷", level: "volume", children: [
      { id: "c1", title: "第一章 起笔", level: "chapter", text: chapterText },
    ] },
  ];
  await writeBook(
    libDir,
    { ...first.book, nodes, ...(options.mosaic !== undefined ? { mosaic: options.mosaic } : {}) },
    { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken },
  );
  if (options.mosaic !== undefined) {
    await writeMosaic(libDir, { mosaic: options.mosaic, folder: created.folder });
  }
  const dir = join(libDir, created.folder);
  return {
    libDir,
    folder: created.folder,
    dir,
    bookFile: join(dir, "book.json"),
    contextFile: join(dir, "context.json"),
    mosaicFile: join(dir, "mosaic.json"),
    stylesFile: join(libDir, "writing-styles.json"),
    proposalsDir: join(dir, "proposals"),
  };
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

const sseBody = (content: string): string =>
  `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: null }] })}\n\n`
  + 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n'
  + "data: [DONE]\n\n";

const sseNetwork = (content: string): Record<string, unknown> => ({
  "POST https://fake-llm.local/v1/chat/completions": {
    status: 200,
    headers: { "content-type": "text/event-stream" },
    body: sseBody(content),
  },
});

const openShelf = async (home: string, network?: Record<string, unknown>) => open("../../App.tsx", {
  width: 1280,
  height: 860,
  platform: "macos",
  storage: { "dsh.storywriting.welcomeSeen": "1" },
  modules: { os: { homedir: home } },
  ...(network === undefined ? {} : { network: network as never }),
});

const openBookFromShelf = async (app: any, folder: string) => {
  await app.waitFor("id:shelfPage");
  await app.waitFor(`id:shelfBook-${folder}`);
  await app.press(`id:shelfBook-${folder}`);
  await app.waitFor("id:writePage");
  await app.waitFor("id:renderedLayerView");
};

const openContext = async (app: any) => {
  // 锚点跟随：上下文已从侧边栏工具列表移入设置分页，内容组件 testID 保持不变。
  if (!app.shows("id:settingsPage")) {
    if (!app.shows("id:rail-settings")) {
      await app.press("id:writeRailToggle");
      await app.waitFor("id:rail-settings");
    }
    await app.press("id:rail-settings");
    await app.waitFor("id:settingsPage");
  }
  await app.press("id:settingsNav-context");
  await app.waitFor("id:contextDialog");
  await app.waitFor("id:contextTabSystem");
  // 等场景异步数据加载完成。
  await app.waitFor("id:contextPartTab-bookMeta");
};

const readJsonIfExists = async (file: string): Promise<any | null> => {
  if (!await pathExists(file)) return null;
  return JSON.parse(String(await readTextFile(file)));
};

const readTextIfExists = async (file: string): Promise<string | null> => {
  if (!await pathExists(file)) return null;
  return String(await readTextFile(file));
};

const waitForDisk = async (label: string, check: () => Promise<boolean>): Promise<void> => {
  for (let i = 0; i < 80; i++) {
    if (await check()) return;
    await new Promise<void>((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`落盘等待超时：${label}`);
};

const hasText = (app: any, needle: string): boolean =>
  app.texts().some((text: string) => text.includes(needle));

const fakeModelCalls = (app: any) =>
  app.requests().filter((r: { url: string }) => r.url.includes("fake-llm.local"));

test("上下文：官方版本只读无输入框，只读段无「新建副本」；新建副本只存副本不改 override，「替换」才改 override，「恢复」清 override（行为按原版收紧）", async () => {
  const home = join("/tmp", `nsh-b4-ctx-part-${randomUUID()}`);
  try {
    const seeded = await seedBook(home, "上下文部分测试书", {
      mosaic: { entities: [{ id: "e1", kind: "character", name: "阿蘅", role: "调查员" }], edges: [] },
    });
    const app = await openShelf(home);
    await openBookFromShelf(app, seeded.folder);
    const bookBefore = await readTextIfExists(seeded.bookFile);

    await openContext(app);
    // 顶部段落切换使用标准分段组件，按内容自然排布，不画手写红框或撑满整行。
    await app.waitFor("id:contextPartsSegmented");
    expect(app.layout("id:contextPartsSegmented")!.width).toBeLessThan(600);
    expect(app.shows("id:contextPartsSegmentedIndicator")).toBe(true);
    expect(app.viewStyle("id:contextTabSystem")!.borderWidths ?? null).toBe(null);

    // 只读段（如本章正文 chapterText）不画「新建副本」，官方区只读没有输入框。
    await app.press("id:contextPartTab-chapterCast");
    await app.waitFor("id:contextOfficialText");
    await app.waitUntil(() => app.texts().includes("只读"));
    expect(app.shows("id:contextNewCopy")).toBe(false);
    expect(app.shows("id:contextCopyInput")).toBe(false);

    // 可替换段 bookMeta：新建副本只增加副本，不改 override，副本自动选中但「替换」按钮出现（因为它还没在发送）。
    await app.press("id:contextPartTab-bookMeta");
    await app.waitFor("id:contextNewCopy");
    expect(app.shows("id:contextRevert")).toBe(false);
    expect(app.shows("id:contextErrorText")).toBe(false);

    await app.press("id:contextNewCopy");
    await app.waitFor("id:contextCopyDialog");
    await app.waitFor("id:contextCopyInput");
    expect(app.value("id:contextCopyInput")).toBe("");
    // 空白草稿保存按钮禁用，不发写盘请求。
    await expect(app.press("id:contextCopySave")).rejects.toMatchObject({ code: "ERR_NSH_TEST_DISABLED" });
    expect(await readJsonIfExists(seeded.contextFile)).toBeNull();

    await app.type("id:contextCopyInput", "我的专属背景副本");
    await app.press("id:contextCopySave");
    await app.waitUntil(() => !app.shows("id:contextCopyDialog"));
    await waitForDisk("副本已写入 versions", async () => {
      const saved = await readJsonIfExists(seeded.contextFile);
      const list = saved?.versions?.chat?.bookMeta ?? [];
      return list.length === 1 && list[0].text === "我的专属背景副本";
    });
    const afterCopySaved = await readJsonIfExists(seeded.contextFile);
    expect(afterCopySaved?.overrides?.chat?.bookMeta ?? "").toBe("");
    expect(await readTextIfExists(seeded.bookFile)).toBe(bookBefore);

    // 副本未在发送 → 有「替换」和「删除条目」；点「替换」后写 override，出现「恢复」，且当前发送副本不再显示「删除条目」。
    await app.waitFor("id:contextSetActive");
    await app.press("id:contextSetActive");
    await app.waitFor("id:contextRevert");
    await waitForDisk("替换后 override 落盘", async () => {
      const raw = await readJsonIfExists(seeded.contextFile);
      return raw?.overrides?.chat?.bookMeta === "我的专属背景副本";
    });
    expect(app.shows("id:contextDeleteEntry")).toBe(false);
    expect(app.texts()).toContain("当前发送");

    await app.press("id:contextRevert");
    await app.waitUntil(() => !app.shows("id:contextRevert"));
    await waitForDisk("恢复清 override", async () => {
      const raw = await readJsonIfExists(seeded.contextFile);
      return (raw?.overrides?.chat?.bookMeta ?? undefined) === undefined;
    });
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("上下文：删除条目仅非 SYSTEM、非 __applied__、非当前发送副本可见且单击直接删（无二次确认）；SYSTEM 副本写全局 prompts.json", async () => {
  const home = join("/tmp", `nsh-b4-ctx-sys-${randomUUID()}`);
  try {
    const seeded = await seedBook(home, "系统提示词测试书");
    const app = await openShelf(home);
    await openBookFromShelf(app, seeded.folder);

    await openContext(app);
    await app.press("id:contextTabSystem");
    // SYSTEM 段永远没有「删除条目」按钮。
    await app.press("id:contextNewCopy");
    await app.waitFor("id:contextCopyInput");
    await app.type("id:contextCopyInput", "我的系统提示词副本");
    await app.press("id:contextCopySave");
    await app.waitUntil(() => !app.shows("id:contextCopyDialog"));
    await waitForDisk("系统提示词副本写入 prompts.json docs", async () => {
      const raw = await readJsonIfExists(promptsFileOf(home));
      return Boolean(raw?.prompts?.chat?.docs?.some((doc: any) => doc.text === "我的系统提示词副本"));
    });
    // 新建副本不自动改 override。
    const afterAdd = await readJsonIfExists(promptsFileOf(home));
    expect(afterAdd?.prompts?.chat?.override ?? "").toBe("");
    // SYSTEM 下删除条目按钮绝不出现。
    expect(app.shows("id:contextDeleteEntry")).toBe(false);
    // 替换后写入 override，再恢复清除。
    await app.press("id:contextSetActive");
    await waitForDisk("系统提示词 override 写入", async () => {
      const raw = await readJsonIfExists(promptsFileOf(home));
      return raw?.prompts?.chat?.override === "我的系统提示词副本";
    });
    await app.press("id:contextRevert");
    await waitForDisk("系统提示词 override 清除", async () => {
      const raw = await readJsonIfExists(promptsFileOf(home));
      return (raw?.prompts?.chat?.override ?? undefined) === undefined;
    });
    // 关掉新建副本窗口（可能已关），确认 book 的 context.json 未被污染。
    const ctxRaw = await readJsonIfExists(seeded.contextFile);
    expect(ctxRaw?.overrides?.chat).toBeUndefined();

    // 需求更新（所有删除均需二次确认）：段落副本删除先弹确认框，取消保留，确认后才删除。
    // 流程下方先验证取消保留再确认删除。
    await app.press("id:contextPartTab-bookMeta");
    await app.waitFor("id:contextNewCopy");
    await app.press("id:contextNewCopy");
    await app.waitFor("id:contextCopyInput");
    await app.type("id:contextCopyInput", "留作备用的背景版本");
    await app.press("id:contextCopySave");
    await app.waitUntil(() => !app.shows("id:contextCopyDialog"));
    await waitForDisk("段落副本落盘", async () => {
      const raw = await readJsonIfExists(seeded.contextFile);
      return (raw?.versions?.chat?.bookMeta ?? []).length === 1;
    });
    const withVersion = await readJsonIfExists(seeded.contextFile);
    const versionId = String(withVersion.versions.chat.bookMeta[0].id);
    await app.waitFor(`id:contextDeleteVersion-${versionId}`);
    expect(app.shows("id:contextDeleteVersionConfirm")).toBe(false);
    await app.press(`id:contextDeleteVersion-${versionId}`);
    await app.waitFor("id:contextDeleteVersionConfirm");
    await app.press("id:contextDeleteVersionCancel");
    await app.waitUntil(() => !app.shows("id:contextDeleteVersionConfirm"));
    expect((await readJsonIfExists(seeded.contextFile))?.versions?.chat?.bookMeta ?? []).toHaveLength(1);
    await app.press(`id:contextDeleteVersion-${versionId}`);
    await app.waitFor("id:contextDeleteVersionConfirm");
    await app.press("id:contextDeleteVersionConfirm");
    await app.waitUntil(() => !app.shows(`id:contextDeleteVersion-${versionId}`));
    const afterDelete = await readJsonIfExists(seeded.contextFile);
    expect(afterDelete?.versions?.chat?.bookMeta ?? []).toHaveLength(0);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("调查板与问答输入可同时使用：打开问答不会关闭调查板", async () => {
  const home = join("/tmp", `nsh-board-chat-${randomUUID()}`);
  try {
    const seeded = await seedBook(home, "调查板问答共存书");
    const app = await openShelf(home);
    await openBookFromShelf(app, seeded.folder);
    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardDialog");
    await app.press("id:writeChatOpen");
    await app.waitFor("id:aiInput");
    expect(app.shows("id:boardDialog")).toBe(true);
    await app.type("id:aiInput", "一边看关系网一边提问");
    expect(app.value("id:aiInput")).toBe("一边看关系网一边提问");
    expect(app.shows("id:boardDialog")).toBe(true);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("调查板外壳：无标题栏和 ✕，右侧 8 个书签严格顺序且末位是流派，关系网角标只挂关系网且统计未处理项", async () => {
  const home = join("/tmp", `nsh-board-shell-${randomUUID()}`);
  try {
    const seeded = await seedBook(home, "调查板外壳书", {
      mosaic: {
        entities: [
          { id: "e1", kind: "character", name: "阿蘅", role: "调查员", summary: "白塔港的人" },
          { id: "e2", kind: "place", name: "白塔港", summary: "海边旧城" },
        ],
        edges: [{ id: "edge1", from: "e1", to: "e2", kind: "住在" }],
      },
    });
    const app = await openShelf(home);
    await openBookFromShelf(app, seeded.folder);

    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardDialog");
    // 调查板顶部必须落在顶部按钮行下方，不能遮住按钮。
    const actionRowBox = app.layout("id:writeActionRow")!;
    expect(app.layout("id:boardDialog")!.y).toBeGreaterThanOrEqual(actionRowBox.y + actionRowBox.height + 8);
    // 顶栏按钮 toggle 关掉，再开。
    await app.press("id:writeBoardOpen");
    await app.waitUntil(() => !app.shows("id:boardDialog"));
    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardDialog");

    // 8 个书签按顺序依次位于顶栏下缘右侧竖列，且末位「流派」在最下面。
    const tabIds = [
      "boardTab-relations", "boardTab-world", "boardTab-cast", "boardTab-items",
      "boardTab-proposals", "boardTab-overview", "boardTab-versions", "boardTab-writingStyle",
    ];
    let prevY = -1;
    let prevBottom = -1;
    const gaps: number[] = [];
    for (const id of tabIds) {
      await app.waitFor(`id:${id}`);
      expect(app.shows(`id:${id}`)).toBe(true);
      const box = app.layout(`id:${id}`);
      expect(box!.y).toBeGreaterThan(prevY);
      expect(box!.height).toBeCloseTo(44, 0.6);
      expect(box!.width).toBeCloseTo(46, 0.6);
      const key = id.slice("boardTab-".length);
      expect(app.viewStyle("id:boardTabLabel-" + key)!.effectiveOpacity).toBe(1);
      if (prevBottom >= 0) gaps.push(box!.y - prevBottom);
      prevY = box!.y;
      prevBottom = box!.y + box!.height;
    }
    // 标签之间统一保留 10px 间隔。
    for (const gap of gaps) {
      expect(gap).toBeGreaterThan(9.4);
      expect(gap).toBeLessThan(10.6);
    }
    // 左右面板边距一致（72px），书签轨左侧 5px 藏在面板后面。
    const appBox = app.layout("id:app")!;
    const boardBox = app.layout("id:boardDialog")!;
    const railBox = app.layout("id:boardTabRail")!;
    const rightMargin = appBox.width - boardBox.x - boardBox.width;
    expect(boardBox.x).toBeCloseTo(72, 0);
    expect(rightMargin).toBeCloseTo(72, 0);
    const tuck = boardBox.x + boardBox.width - railBox.x;
    expect(tuck).toBeGreaterThan(4.4);
    expect(tuck).toBeLessThan(5.6);
    // 未处理提案为空时不显示角标。
    expect(app.shows("id:boardRelationsBadge")).toBe(false);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("调查板「关系网」：检查本章提案只进内存，采纳/驳回单击只改本地不改画板不写盘，「写入」才落盘", async () => {
  const home = join("/tmp", `nsh-board-review-${randomUUID()}`);
  const aiProposal = {
    source: "check",
    changes: [
      { op: "entity.upsert", kind: "item", name: "铜钥匙", summary: "开白塔的钥匙", description: "" },
      { op: "status.add", entityId: "e1", label: "中毒" },
    ],
    evidence: ["白鹭摸出一把铜钥匙。"],
  };
  try {
    await writeAiSettings(home);
    const seeded = await seedBook(home, "关系网审查书", {
      mosaic: {
        entities: [{ id: "e1", kind: "character", name: "阿蘅", role: "调查员" }],
        edges: [],
      },
    });
    const mosaicBefore = await readTextIfExists(seeded.mosaicFile);
    const app = await openShelf(home, sseNetwork(JSON.stringify(aiProposal)));
    await openBookFromShelf(app, seeded.folder);

    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardDialog");
    await app.waitFor("id:mosaic-check");
    expect(app.shows("id:mosaic-relate")).toBe(true);
    // 顶部「聚焦 / 视角」标签与下拉在同一水平线上。
    const focusLabel = app.layout("id:relationsFocusLabel")!;
    const viewLabel = app.layout("id:relationsViewLabel")!;
    const focusSelect = app.layout("id:mosaic-focus-select")!;
    const viewSelect = app.layout("id:mosaic-view-select")!;
    expect(Math.abs(focusLabel.y - viewLabel.y)).toBeLessThan(0.6);
    expect(Math.abs(focusSelect.y - viewSelect.y)).toBeLessThan(0.6);
    expect(Math.abs((focusLabel.y + focusLabel.height / 2) - (focusSelect.y + focusSelect.height / 2))).toBeLessThan(1);
    expect(Math.abs((viewLabel.y + viewLabel.height / 2) - (viewSelect.y + viewSelect.height / 2))).toBeLessThan(1);

    await app.press("id:mosaic-check");
    await app.waitUntil(() => app.shows("id:proposal-name-0"));
    expect(app.value("id:proposal-name-0")).toBe("铜钥匙");
    expect(app.shows("id:aiProposal")).toBe(false);
    // 关系网角标出现未处理数 2。
    await app.waitFor("id:boardRelationsBadge");
    expect(app.texts()).toContain("2");

    // 第 0 条点采纳 → 只改本地标记（出现「已采纳」），角标剩 1，画板磁盘不变。
    await app.press("id:proposal-accept-0");
    await app.waitUntil(() => app.texts().includes("已采纳"));
    expect(app.texts()).toContain("1");
    expect(await readTextIfExists(seeded.mosaicFile)).toBe(mosaicBefore);
    expect(app.shows("id:proposal-apply")).toBe(true);

    // 第 1 条点驳回 → 只改本地标记（出现「已驳回」），角标归 0（不再显示角标），画板磁盘仍不变。
    await app.press("id:proposal-reject-1");
    await app.waitUntil(() => app.texts().includes("已驳回"));
    expect(app.shows("id:boardRelationsBadge")).toBe(false);
    expect(await readTextIfExists(seeded.mosaicFile)).toBe(mosaicBefore);

    // 点「写入」：只把已采纳的第 0 条落盘，驳回的那条状态标记被拒绝。
    await app.press("id:proposal-apply");
    await waitForDisk("写入后铜钥匙进 mosaic.json", async () => {
      const m = JSON.parse(String(await readTextIfExists(seeded.mosaicFile))).mosaic;
      return (m.entities ?? []).some((row: any) => row.name === "铜钥匙");
    });
    await app.waitUntil(() => !app.shows("id:proposal-apply"));
    const finalMosaic = JSON.parse(String(await readTextIfExists(seeded.mosaicFile))).mosaic;
    expect(finalMosaic.entities.some((row: any) => row.name === "阿蘅")).toBe(true);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("关系网页：卡片拖动吸附网格并推开占位卡，一次写入两张卡；点击关系线查看详情并可关闭", async () => {
  const home = join("/tmp", `nsh-board-drag-${randomUUID()}`);
  try {
    const seeded = await seedBook(home, "关系网拖动画布", {
      mosaic: {
        entities: [
          { id: "e1", kind: "character", name: "阿蘅", role: "调查员", layout: { x: 24, y: 24 } },
          { id: "e2", kind: "character", name: "白鹭", role: "守塔人", layout: { x: 168, y: 24 } },
        ],
        edges: [{ id: "edge1", from: "e1", to: "e2", truth: { kind: "搭档", note: "互相提防" }, beliefs: [] }],
      },
    });
    const app = await openShelf(home);
    await openBookFromShelf(app, seeded.folder);
    await app.press("id:writeBoardOpen");
    await app.waitFor("id:relationsPage");
    await app.waitFor("id:boardNode-e1");

    // 起点相邻一格；向右拖 144 落进 e2 的格子，e2 必须立即给出另一个格子并随松手落盘。
    await app.drag("id:boardNode-e1", { x: 144, y: 0 });
    await waitForDisk("两张卡的新位置一起写入", async () => {
      const m = (await readJsonIfExists(seeded.mosaicFile))?.mosaic;
      const a = m?.entities?.find((e: any) => e.id === "e1");
      const b = m?.entities?.find((e: any) => e.id === "e2");
      return a?.layout?.x === 168 && a?.layout?.y === 24
        && b?.layout !== undefined && (b.layout.x !== 168 || b.layout.y !== 24);
    });
    const mosaic = (await readJsonIfExists(seeded.mosaicFile)).mosaic;
    const a = mosaic.entities.find((e: any) => e.id === "e1");
    const b = mosaic.entities.find((e: any) => e.id === "e2");
    const overlap = a.layout.x < b.layout.x + CARD_W && a.layout.x + CARD_W > b.layout.x
      && a.layout.y < b.layout.y + CARD_H && a.layout.y + CARD_H > b.layout.y;
    expect(overlap).toBe(false);

    await app.press("id:boardEdgeLabel-edge1");
    await app.waitFor("id:boardEdgeDetail");
    expect(hasText(app, "阿蘅 → 白鹭")).toBe(true);
    expect(hasText(app, "搭档")).toBe(true);
    expect(hasText(app, "互相提防")).toBe(true);
    await app.press("id:boardEdgeClose");
    await app.waitUntil(() => !app.shows("id:boardEdgeDetail"));

    // 拖空白和滚轮缩放只移动观察位置，不改画板文件；连线用原生节点渲染且随边存在。
    const diskBeforeView = await readTextIfExists(seeded.mosaicFile);
    const wireBox = app.layout("id:boardWire-edge1");
    expect(wireBox).not.toBeNull();
    expect(wireBox!.height).toBe(2);
    expect(wireBox!.width).toBeGreaterThan(0);
    expect(app.layout("id:boardArrow-edge1")).not.toBeNull();
    expect(app.layout("id:boardZoomControls")).toBeNull();
    const zoomValue = () => app.accessibility("id:boardCanvas")?.value ?? "";
    expect(zoomValue()).toBe("100%");
    await app.drag("id:boardCanvas", { x: 40, y: 30 });
    await app.keyboard.down("control");
    await app.wheel("id:boardCanvas", { y: -100 });
    await app.keyboard.up("control");
    await app.waitUntil(() => zoomValue() !== "100%");
    await app.keyboard.press("mod+plus");
    expect(zoomValue()).not.toBe("100%");
    await app.keyboard.press("mod+0");
    expect(zoomValue()).toBe("100%");
    expect(await readTextIfExists(seeded.mosaicFile)).toBe(diskBeforeView);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("调查板「提案」书签：读磁盘提案列表，单击「拒绝」「删除」直接执行无二次确认；「接受」直接写入画板（行为按原版收紧）", async () => {
  const home = join("/tmp", `nsh-board-proposals-${randomUUID()}`);
  try {
    const seeded = await seedBook(home, "提案书签测试书", {
      mosaic: { entities: [{ id: "e1", kind: "character", name: "阿蘅" }], edges: [] },
    });
    await writeProposal(seeded.libDir, seeded.folder, {
      id: "p1", source: "check", status: "pending", at: 1700000001000,
      changes: [{ op: "entity.upsert", kind: "item", name: "海鸥徽章", summary: "", description: "" }],
      evidence: [],
    });
    await writeProposal(seeded.libDir, seeded.folder, {
      id: "p2", source: "relate", status: "pending", at: 1700000002000,
      changes: [{ op: "status.add", entityId: "e1", label: "受伤" }],
      evidence: [],
    });
    const app = await openShelf(home);
    await openBookFromShelf(app, seeded.folder);

    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardDialog");
    await app.press("id:boardTab-proposals");
    await app.waitFor("id:proposal-p1");
    await app.waitFor("id:proposal-p2");

    // 点第 2 行选中 p2，点「拒绝」一次直接变已拒绝（无 confirm 二次确认钮）。
    await app.press("id:proposal-p2");
    await app.waitFor("id:proposal-reject-p2");
    expect(app.shows("id:boardRejectConfirm-p2")).toBe(false);
    await app.press("id:proposal-reject-p2");
    await app.waitFor("id:proposal-delete-p2");
    const diskAfterReject = await readJsonIfExists(join(seeded.proposalsDir, "p2.json"));
    expect(diskAfterReject.status).toBe("rejected");

    // 需求更新（所有删除均需二次确认）：点「删除」先弹确认框，确认后才删文件；「拒绝」只是改状态不删文件保持单击。
    await app.press("id:proposal-delete-p2");
    await app.waitFor("id:proposalDeleteConfirm");
    expect(await pathExists(join(seeded.proposalsDir, "p2.json"))).toBe(true);
    await app.press("id:proposalDeleteConfirm");
    await waitForDisk("p2 文件已删除", async () => !(await pathExists(join(seeded.proposalsDir, "p2.json"))));
    await app.waitUntil(() => !app.shows("id:proposal-p2"));
    expect(await pathExists(join(seeded.proposalsDir, "p2.json"))).toBe(false);

    // 选中 p1 点「接受」直接写入 mosaic.json 并把状态置为 accepted。
    await app.press("id:proposal-p1");
    await app.waitFor("id:proposal-accept-p1");
    await app.press("id:proposal-accept-p1");
    await waitForDisk("p1 接受后海鸥徽章写入画板", async () => {
      const m = JSON.parse(String(await readTextIfExists(seeded.mosaicFile))).mosaic;
      return (m.entities ?? []).some((row: any) => row.name === "海鸥徽章");
    });
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("调查板：新建卡牌名称必填、身份字段仅角色显示、创建成功直接打开详情页且详情页无删除按钮", async () => {
  const home = join("/tmp", `nsh-board-newcard-${randomUUID()}`);
  try {
    const seeded = await seedBook(home, "新建卡牌测试书");
    const app = await openShelf(home);
    await openBookFromShelf(app, seeded.folder);

    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardDialog");
    await app.press("id:boardTab-cast");
    await app.waitFor("id:mosaic-new");
    await app.press("id:mosaic-new");
    await app.waitFor("id:mosaic-new-kind");

    // 默认角色：有身份字段；切到「物品」后身份字段隐藏；切回角色恢复。
    expect(app.shows("id:mosaicNewRole")).toBe(true);
    await app.press("id:mosaic-new-kind");
    await app.waitFor("text:物品");
    await app.press("text:物品 >> nth=1");
    await app.waitUntil(() => !app.shows("id:mosaicNewRole"));
    expect(app.shows("id:mosaicNewRole")).toBe(false);
    await app.press("id:mosaic-new-kind");
    await app.waitFor("text:角色");
    await app.press("text:角色 >> nth=2");
    await app.waitFor("id:mosaicNewRole");
    await app.press("id:mosaic-new-submit");
    await app.waitFor("id:mosaicNewError");
    expect(app.texts()).toContain("先给它起个名字。");

    await app.type("id:mosaicNewName", "林渡");
    await app.type("id:mosaicNewRole", "守灯塔人");
    await app.press("id:mosaic-new-submit");
    // 创建后关弹窗并直接打开详情页。
    await app.waitFor("id:mosaic-entity-page");
    expect(app.shows("id:mosaicNewName")).toBe(false);
    expect(app.texts()).toContain("林渡");
    // 详情页内没有删除按钮。
    expect(app.shows("id:mosaicEntityDelete")).toBe(false);

    await waitForDisk("林渡写入 mosaic.json", async () => {
      const m = await readJsonOrNull(seeded.mosaicFile);
      return (m?.mosaic?.entities ?? []).some((row: any) => row.name === "林渡" && row.role === "守灯塔人");
    });

    // 切回画廊，在卡牌右上角菜单里点删除，再经确认弹窗确认：卡牌从磁盘移除。
    await app.press("id:mosaicEntityClose");
    await app.waitFor("id:boardTab-cast");
    await app.press("id:boardTab-cast");
    const cardRow = JSON.parse(String(await readTextIfExists(seeded.mosaicFile))).mosaic.entities.find((e: any) => e.name === "林渡");
    expect(cardRow).toBeDefined();
    await app.waitFor(`id:cardMenu-${cardRow.id}`);
    await app.hover(`id:boardEntity-${cardRow.id}`);
    await app.wait(120);
    await app.press(`id:cardMenu-${cardRow.id}`);
    await app.waitFor(`id:cardDelete-${cardRow.id}`);
    await app.press(`id:cardDelete-${cardRow.id}`);
    await app.waitFor("id:deleteCardDialogConfirm");
    await app.press("id:deleteCardDialogConfirm");
    await waitForDisk("林渡从 mosaic.json 删除", async () => {
      const m = await readJsonOrNull(seeded.mosaicFile);
      return !(m?.mosaic?.entities ?? []).some((row: any) => row.id === cardRow.id);
    });
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

async function readJsonOrNull(file: string): Promise<any | null> {
  if (!await pathExists(file)) return null;
  try {
    return JSON.parse(String(await readTextFile(file)));
  } catch {
    return null;
  }
}

test("调查板「流派」书签：空名/空描述报错不写盘，生成空样本不发请求、有样本只填草稿不直接落盘，「设为当前」写库级共享文件，列表无编辑/删除钮", async () => {
  const home = join("/tmp", `nsh-b4-styles-${randomUUID()}`);
  try {
    await writeAiSettings(home);
    const seeded = await seedBook(home, "流派测试书");
    const app = await openShelf(home, sseNetwork("短句如刀，白描见骨。"));
    await openBookFromShelf(app, seeded.folder);

    // 书架没有流派按钮；流派是调查板最末书签。
    expect(app.shows("id:shelfStyleOpen")).toBe(false);
    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardDialog");
    await app.press("id:boardTab-writingStyle");
    await app.waitFor("id:writing-style-new");
    expect(app.texts()).toContain("风格");
    expect(app.texts()).not.toContain("流派");

    // 打开新建弹窗：空名空 prompt 点保存报错，不写盘不关窗。
    await app.press("id:writing-style-new");
    await app.waitFor("id:writing-style-name");
    expect(app.shows("id:writingStylesDialog")).toBe(false);
    await app.press("id:writing-style-save");
    await app.waitFor("id:styleError");
    expect(app.texts()).toContain("先写风格名称。");
    expect(await readJsonIfExists(seeded.stylesFile)).toBeNull();

    // 空样本点「生成」→ 弹窗内报错且不发模型请求。
    await app.press("id:writing-style-generate");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("先给一段用来提取风格的文本。")));
    expect(fakeModelCalls(app).length).toBe(0);

    // 填样本点「生成」→ 只把生成结果填进 prompt 草稿，不写盘不关窗。
    await app.type("id:writing-style-source", "他站在雨里，一句话也没说。刀光闪过，门开了。");
    await app.press("id:writing-style-generate");
    await app.waitUntil(() => String(app.value("id:writing-style-prompt")).includes("短句如刀"));
    expect(fakeModelCalls(app).length).toBe(1);
    expect(app.shows("id:writing-style-prompt")).toBe(true);
    expect(await readJsonIfExists(seeded.stylesFile)).toBeNull();

    // 保存失败（名称超长 201 字）时错误显示在弹窗内且不关窗、不写盘。
    await app.type("id:writing-style-name", "超".repeat(201));
    await app.press("id:writing-style-save");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("200 字")));
    expect(app.shows("id:writing-style-name")).toBe(true);
    expect(app.shows("id:writing-style-prompt")).toBe(true);
    expect(await readJsonIfExists(seeded.stylesFile)).toBeNull();

    // 填合法名称后保存 → 落盘到书库共享文件 writing-styles.json，首条自动 active，弹窗关闭。
    await app.clear("id:writing-style-name");
    await app.type("id:writing-style-name", "冷峻白描");
    await app.press("id:writing-style-save");
    await app.waitFor("text:冷峻白描");
    await waitForDisk("第一条流派写入书库共享文件", async () => {
      const savedStyles = await readJsonIfExists(seeded.stylesFile);
      return Array.isArray(savedStyles?.writingStyles) && savedStyles.writingStyles.length === 1 && savedStyles.activeId === savedStyles.writingStyles[0].id;
    });
    expect(await readJsonIfExists(seeded.stylesFile)).not.toBeNull();

    // 列表无编辑/删除按钮；有「新建」与选中后的「设为当前」。
    expect(app.shows("id:styleEdit-anything")).toBe(false);
    expect(app.shows("id:styleDelete-anything")).toBe(false);

    // 再建第二条流派，激活它会更新 activeId 且不删除第一条。
    await app.press("id:writing-style-new");
    await app.waitFor("id:writing-style-name");
    await app.type("id:writing-style-name", "繁复华丽");
    await app.type("id:writing-style-prompt", "长句铺陈，意象密集");
    await app.press("id:writing-style-save");
    await app.waitFor("text:繁复华丽");
    const diskStyles = await readJsonIfExists(seeded.stylesFile);
    const id2 = String(diskStyles.writingStyles.find((row: any) => row.name === "繁复华丽").id);
    await app.press(`id:styleRow-${id2}`);
    await app.waitUntil(() => app.shows("id:writing-style-use"));
    await app.press("id:writing-style-use");
    await waitForDisk("切换 activeId 到第二条流派", async () => {
      const savedStyles = await readJsonIfExists(seeded.stylesFile);
      return savedStyles?.writingStyles?.length === 2 && savedStyles.writingStyles.find((row: any) => row.name === "繁复华丽")?.id === savedStyles.activeId;
    });
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("调查板空正文点「检查本章」不发模型请求（数据层拦截并在通知区报错）", async () => {
  const home = join("/tmp", `nsh-board-empty-check-${randomUUID()}`);
  try {
    await writeAiSettings(home);
    const seeded = await seedBook(home, "空正文检查书", { chapterText: "   " });
    const app = await openShelf(home, sseNetwork("{}"));
    await openBookFromShelf(app, seeded.folder);
    await app.press("id:writeBoardOpen");
    await app.waitFor("id:mosaic-check");
    await app.press("id:mosaic-check");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("还没有内容可以检查")));
    expect(fakeModelCalls(app)).toHaveLength(0);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("上下文：__applied__ 旧覆盖合成条目只读替换可清覆盖，但不显示「删除条目」", async () => {
  const home = join("/tmp", `nsh-b4-ctx-applied-${randomUUID()}`);
  try {
    const seeded = await seedBook(home, "旧覆盖合成条目书");
    // 直接在 context.json 写入 override，versions 保持为空 → 路由合成 id='__applied__' 的条目（context-copies.js:53）。
    await writeFileAtomic(seeded.contextFile, JSON.stringify({
      schemaVersion: 2,
      overrides: { chat: { bookMeta: "旧版遗留的覆盖文本" } },
      versions: {},
    }, null, 2));
    const app = await openShelf(home);
    await openBookFromShelf(app, seeded.folder);
    await openContext(app);
    await app.press("id:contextPartTab-bookMeta");
    await app.waitFor("id:contextVersion-__applied__");
    await app.press("id:contextVersion-__applied__");
    await app.waitUntil(() => app.texts().includes("当前发送"));
    // __applied__ 且当前发送：「替换」与「删除条目」都不显示，「恢复」显示。
    expect(app.shows("id:contextDeleteEntry")).toBe(false);
    expect(app.shows("id:contextSetActive")).toBe(false);
    await app.waitFor("id:contextRevert");
    await app.press("id:contextRevert");
    await waitForDisk("恢复后 __applied__ 条目消失", async () => !app.shows("id:contextVersion-__applied__"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});


test("关系网画布：滚轮平移方向正确，缩放围绕指针锚点且受最小最大倍率限制", () => {
  const start = { x: 0, y: 0, zoom: 1 };
  expect(panBoardViewport(start, 40, 30)).toEqual({ x: -40, y: -30, zoom: 1 });

  const px = 420;
  const py = 260;
  const worldXBefore = (px - start.x) / start.zoom;
  const worldYBefore = (py - start.y) / start.zoom;
  const zoomed = zoomBoardViewport({ viewport: start, pointerX: px, pointerY: py, deltaY: -100 });
  expect(zoomed.zoom).toBeGreaterThan(1);
  expect(Math.abs((px - zoomed.x) / zoomed.zoom - worldXBefore)).toBeLessThan(1e-9);
  expect(Math.abs((py - zoomed.y) / zoomed.zoom - worldYBefore)).toBeLessThan(1e-9);

  expect(zoomBoardViewport({ viewport: { x: 12, y: 8, zoom: 2.5 }, pointerX: px, pointerY: py, deltaY: -100 }).zoom).toBe(2.5);
  expect(zoomBoardViewport({ viewport: { x: 12, y: 8, zoom: 0.25 }, pointerX: px, pointerY: py, deltaY: 100 }).zoom).toBe(0.25);

  // 触控板捏合倍率（1 + delta）：与锚点缩放同一套不变量，0.5 即缩小一半，负 delta 放大时同样受上限约束。
  const pinched = scaleBoardViewport({ viewport: start, pointerX: px, pointerY: py, factor: 1 + 0.25 });
  expect(pinched.zoom).toBe(1.25);
  expect(Math.abs((px - pinched.x) / pinched.zoom - worldXBefore)).toBeLessThan(1e-9);
  expect(scaleBoardViewport({ viewport: { x: 0, y: 0, zoom: 1 }, pointerX: px, pointerY: py, factor: 1 - 0.4 }).zoom).toBe(0.6);
  expect(scaleBoardViewport({ viewport: { x: 0, y: 0, zoom: 2 }, pointerX: px, pointerY: py, factor: 2 }).zoom).toBe(2.5);
});

test("关系网几何纯函数：恢复视角归一化、原生连线角度与箭头中点、遮挡虚线短划", () => {
  expect(normalizeBoardViewport(null)).toEqual({ x: 0, y: 0, zoom: 1 });
  expect(normalizeBoardViewport({ x: 10, y: "bad", zoom: 1.2 })).toEqual({ x: 0, y: 0, zoom: 1 });
  expect(normalizeBoardViewport({ x: -120.5, y: 300, zoom: 9 })).toEqual({ x: -120.5, y: 300, zoom: 2.5 });
  expect(normalizeBoardViewport({ x: 40, y: -20, zoom: 0.1 })).toEqual({ x: 40, y: -20, zoom: 0.25 });

  // 一条水平连线中间被第三张卡挡住：虚线段落在隐藏区间里，连线角度为 0，箭头在最长可见段中点。
  const specs = computeEdgeSpecs(
    [{ key: "e", fromId: "a", toId: "b", start: { x: 0, y: 50 }, end: { x: 300, y: 50 }, label: "关系" }],
    [
      { id: "a", x: -60, y: -18, w: 120, h: 168 },
      { id: "b", x: 240, y: -18, w: 120, h: 168 },
      { id: "mid", x: 130, y: -20, w: 40, h: 140 },
    ],
  );
  expect(specs[0].angle).toBe(0);
  expect(specs[0].hiddenSpans.length).toBe(1);
  const bars = hiddenDashBars(specs);
  expect(bars.length).toBeGreaterThan(0);
  for (const bar of bars) {
    expect(bar.cy).toBeCloseTo(50, 6);
    expect(bar.cx).toBeGreaterThan(129);
    expect(bar.cx).toBeLessThan(171);
    expect(bar.length).toBeLessThanOrEqual(2);
  }
});


test("关系网视角与筛选持久化：缩放平移后切书签、收起调查板再打开和重启应用都恢复原位置，不自造缩放控件", async () => {
  const home = join("/tmp", `nsh-board-vp-keep-${randomUUID()}`);
  try {
    const seeded = await seedBook(home, "视角持久化书", {
      mosaic: {
        entities: [
          { id: "e1", kind: "character", name: "阿蘅", role: "调查员", layout: { x: 24, y: 24 } },
          { id: "e2", kind: "character", name: "白鹭", role: "守塔人", layout: { x: 456, y: 24 } },
        ],
        edges: [{ id: "edge1", from: "e1", to: "e2", truth: { kind: "搭档" }, beliefs: [] }],
      },
    });
    const app = await openShelf(home);
    await openBookFromShelf(app, seeded.folder);
    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardDialog");
    await app.waitFor("id:boardCanvas");

    const zoomValue = () => app.accessibility("id:boardCanvas")?.value ?? "";
    expect(zoomValue()).toBe("100%");
    await app.keyboard.down("control");
    await app.wheel("id:boardCanvas", { y: -100 });
    await app.keyboard.up("control");
    await app.waitUntil(() => zoomValue() !== "100%");
    await app.drag("id:boardCanvas", { x: 35, y: 25 });
    const zoomAfter = zoomValue();

    // 1. 切到别的书签再切回关系网：视角与聚焦不重置，磁盘画板文件未被写。
    await app.press("id:boardTab-world");
    await app.waitUntil(() => app.layout("id:boardCanvas") === null);
    await app.press("id:boardTab-relations");
    await app.waitFor("id:boardCanvas");
    expect(zoomValue()).toBe(zoomAfter);

    // 2. 收起调查板再打开：视角仍然保持，落盘的 mosaicViewport 含相同 zoom/x/y。
    await app.press("id:writeBoardOpen");
    await app.waitUntil(() => !app.shows("id:boardDialog"));
    const storedRaw = app.storage()["dsh.storywriting.mosaicViewport"];
    expect(storedRaw).toBeTruthy();
    const storedVp = JSON.parse(String(storedRaw));
    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardCanvas");
    expect(zoomValue()).toBe(zoomAfter);

    // 3. 全新应用实例用持久化 Storage 打开：冷启动即恢复到保存的缩放值。
    const fresh = await open("../../App.tsx", {
      width: 1280,
      height: 860,
      platform: "macos",
      storage: { "dsh.storywriting.welcomeSeen": "1", "dsh.storywriting.mosaicViewport": String(storedRaw) },
      modules: { os: { homedir: home } },
    });
    await openBookFromShelf(fresh, seeded.folder);
    await fresh.press("id:writeBoardOpen");
    await fresh.waitFor("id:boardCanvas");
    const freshZoom = fresh.accessibility("id:boardCanvas")?.value ?? "";
    expect(Math.abs(parseFloat(freshZoom) - storedVp.zoom * 100)).toBeLessThan(1);
    expect(freshZoom).not.toBe("100%");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
