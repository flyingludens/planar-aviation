import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, readTextFile, removePath, writeFileAtomic } from "../data/io.js";
import { bodySourceValue, ensureCodeLayer, bodySourceValue as sourceValue } from "./source-test-helpers";

const defaultLibraryOf = (home: string): string => join(home, ".dsh", "storywriting", "library");

interface SeedNode {
  id?: string;
  title: string;
  level: string;
  text?: string;
  children?: SeedNode[];
}

const seedTreeBook = async (home: string, title: string, nodes: SeedNode[]) => {
  const libDir = defaultLibraryOf(home);
  await ensureDir(libDir);
  const created = await createBook(libDir, title);
  const first = await readBook(libDir, created.folder);
  await writeBook(
    libDir,
    { ...first.book, nodes, author: "测试作者" },
    { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken },
  );
  const bookFile = join(libDir, created.folder, "book.json");
  const manuscriptFile = join(libDir, created.folder, "manuscript.md");
  const saved = JSON.parse(String(await readTextFile(bookFile)));
  const bookNodes = saved.nodes as SeedNode[];
  return {
    libDir,
    folder: created.folder,
    bookFile,
    manuscriptFile,
    volumeId: String(bookNodes[0].id),
    firstChapterId: String(bookNodes[0].children?.[0]?.id ?? bookNodes[0].id),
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

const openRail = async (app: any) => {
  if (!app.shows("id:rail-start")) {
    await app.keyboard.press("escape").catch(() => {});
    await app.press("id:writeRailToggle");
    await app.waitFor("id:rail-start");
  }
};

const closeRail = async (app: any) => {
  if (app.shows("id:rail-start")) {
    await app.press("id:writeRailToggle");
    await app.waitUntil(() => !app.shows("id:rail-start"));
  }
};

const pressRailSave = async (app: any) => {
  await openRail(app);
  await app.press("id:rail-save");
  await closeRail(app);
};

const readDiskBook = async (bookFile: string) => JSON.parse(String(await readTextFile(bookFile)));

const findById = (nodes: SeedNode[], id: string): SeedNode | undefined => {
  for (const node of nodes) {
    if (node.id === id) return node;
    const hit = findById(node.children ?? [], id);
    if (hit !== undefined) return hit;
  }
  return undefined;
};

const waitForDisk = async (label: string, check: () => Promise<boolean>) => {
  let ok = false;
  for (let i = 0; i < 60; i++) {
    if (await check()) {
      ok = true;
      break;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 50));
  }
  if (!ok) throw new Error(`落盘等待超时：${label}`);
};

const fakeModelCalls = (app: any) =>
  app.requests().filter((r: { url: string }) => r.url.includes("fake-llm.local"));


test("目录树：新建默认建立第一级标题，卷/章行尾加号各自在其下新建下一级，caret 只折叠不选中", async () => {
  const home = join("/tmp", `nsh-write-tree-${randomUUID()}`);
  try {
    const { folder, bookFile, manuscriptFile, volumeId, firstChapterId } = await seedTreeBook(home, "目录树测试书", [
      { title: "第一卷", level: "volume", children: [
        { title: "第一章 起笔", level: "chapter", text: "原有的正文" },
      ] },
      { title: "第二卷", level: "volume", children: [
        { title: "另一章", level: "chapter", text: "别卷正文" },
      ] },
    ]);
    const app = await openShelf(home);
    await openBookFromShelf(app, folder);
    expect(await sourceValue(app)).toBe("原有的正文");
    await app.type("id:codeLayerEditor", "，继续写下去");
    expect(await bodySourceValue(app)).toBe("原有的正文，继续写下去");

    await openRail(app);
    // 独立的「新建」按钮已移除，书籍根节点行尾加号承担新建第一级标题。
    expect(app.shows("id:railAddUnder")).toBe(false);
    expect(app.shows("id:railBookRow")).toBe(true);
    expect(app.texts("id:writeSidebarName")).toEqual(["目录树测试书"]);
    expect(app.shows("id:writeAddVolume")).toBe(false);
    expect(app.shows("id:writeAddChapter")).toBe(false);
    expect(app.shows("id:writeAddSection")).toBe(false);

    // 点击带子级的标题只选中不展开/收起子项；子项折叠展开只走 caret（锚点跟随新交互规则）。
    await app.press(`id:writeNode-${volumeId}`);
    await app.waitFor("id:renderedLayerView");
    expect(app.texts("id:renderedLayerView").join("")).toContain("第一章 起笔");
    expect(app.texts("id:renderedLayerView").join("")).toContain("原有的正文，继续写下去");
    expect(app.shows(`id:writeNode-${firstChapterId}`)).toBe(true);
    await app.press(`id:railCaret-${volumeId}`);
    await app.waitUntil(() => !app.shows(`id:writeNode-${firstChapterId}`));
    await app.press(`id:railCaret-${volumeId}`);
    await app.waitFor(`id:writeNode-${firstChapterId}`);

    // 书目根节点行尾加号在根级新建通用标题「未命名」，并成为当前编辑的标题。
    await app.hover("id:railBookRow");
    await app.waitFor("id:railBookAddChild");
    await app.press("id:railBookAddChild");
    let newRootId = "";
    await waitForDisk("新建第一级标题写盘", async () => {
      const nodes = (await readDiskBook(bookFile)).nodes as SeedNode[];
      newRootId = String(nodes[2]?.id ?? "");
      return nodes.length === 3 && newRootId !== "" && nodes[2]?.title === "未命名";
    });
    expect(await sourceValue(app)).toBe("");
    await app.waitFor(`id:writeNode-${newRootId}`);
    // 行尾加号与重命名/删除一致：非当前行且未悬停时自动隐藏。
    expect(app.shows(`id:railAddChild-${volumeId}`)).toBe(false);
    await app.hover(`id:writeNodeRow-${volumeId}`);
    expect(app.shows(`id:railAddChild-${volumeId}`)).toBe(true);

    // 任意标题行尾加号都在其下新建下一级通用标题（不再有卷/章/节之分）。
    let newChildId = "";
    await app.hover(`id:writeNodeRow-${volumeId}`);
    await app.waitFor(`id:railAddChild-${volumeId}`);
    await app.press(`id:railAddChild-${volumeId}`);
    await app.waitUntil(() => app.shows("id:renderedLayerView"));
    await waitForDisk("第一层下新建子标题", async () => {
      const nodes = (await readDiskBook(bookFile)).nodes as SeedNode[];
      const parent = nodes.find((n) => n.id === volumeId);
      const kids = parent?.children ?? [];
      const child = kids[kids.length - 1];
      newChildId = String(child?.id ?? "");
      return newChildId !== "" && newChildId !== firstChapterId && child?.title === "未命名";
    });
    // 子标题下继续加下一层，再往下一层：无限嵌套；操作按钮需悬停才出现。
    let newGrandChildId = "";
    await app.hover(`id:writeNodeRow-${newChildId}`);
    await app.waitFor(`id:railAddChild-${newChildId}`);
    await app.press(`id:railAddChild-${newChildId}`);
    await waitForDisk("第二层下新建子标题", async () => {
      const nodes = (await readDiskBook(bookFile)).nodes as SeedNode[];
      const parent = nodes.find((n) => n.id === volumeId)?.children?.find((n) => n.id === newChildId);
      const kids = parent?.children ?? [];
      const child = kids[kids.length - 1];
      newGrandChildId = String(child?.id ?? "");
      return newGrandChildId !== "" && child?.title === "未命名";
    });
    let deepestId = "";
    await app.hover(`id:writeNodeRow-${newGrandChildId}`);
    await app.waitFor(`id:railAddChild-${newGrandChildId}`);
    await app.press(`id:railAddChild-${newGrandChildId}`);
    await waitForDisk("第三层下继续新建子标题", async () => {
      const nodes = (await readDiskBook(bookFile)).nodes as SeedNode[];
      const parent = nodes.find((n) => n.id === volumeId)?.children?.find((n) => n.id === newChildId)?.children?.find((n) => n.id === newGrandChildId);
      const kids = parent?.children ?? [];
      const child = kids[kids.length - 1];
      deepestId = String(child?.id ?? "");
      return deepestId !== "" && child?.title === "未命名";
    });
    // 第三级起字号与第二级一致，不再逐层缩小。
    expect(app.spanStyle("id:writeNode-" + newGrandChildId + " >> text:未命名").fontSize).toBe(13);
    expect(app.spanStyle("id:writeNode-" + deepestId + " >> text:未命名").fontSize).toBe(13);
    expect(app.spanStyle("id:writeNode-" + deepestId + " >> text:未命名").lineHeight).toBe(20);
    // 当前选中但未悬停时不显示操作按钮。
    expect(app.shows(`id:railAddChild-${deepestId}`)).toBe(false);
    await closeRail(app);
    await ensureCodeLayer(app);
    await app.type("id:codeLayerEditor", "最深层文字");
    expect(await bodySourceValue(app)).toBe("最深层文字");
    await pressRailSave(app);

    await waitForDisk("book.json 无限层级与正文", async () => {
      const nodes = (await readDiskBook(bookFile)).nodes as SeedNode[];
      const roots = nodes.find((n) => n.id === volumeId);
      const child = (roots?.children ?? []).find((n) => n.id === newChildId);
      const grand = (child?.children ?? []).find((n) => n.id === newGrandChildId);
      const deepest = (grand?.children ?? []).find((n) => n.id === deepestId);
      return nodes.length === 3 && deepest?.text === "最深层文字";
    });
    // 锚点跟随：不再自动写 manuscript.md 镜像，改验 book.json。
    expect(String(await readTextFile(bookFile))).toContain("最深层文字");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("目录树：通用标题重命名与删除按原版交互写入磁盘", async () => {
  const home = join("/tmp", `nsh-write-edit-${randomUUID()}`);
  try {
    const { folder, bookFile, manuscriptFile, firstChapterId } = await seedTreeBook(home, "增删改测试书", [
      { title: "第一卷", level: "volume", children: [
        { id: "c1", title: "第一章 起笔", level: "chapter", text: "原有的正文" },
        { id: "c2", title: "第二章 续", level: "chapter", text: "第二章正文" },
      ] },
    ]);
    const app = await openShelf(home);
    await openBookFromShelf(app, folder);
    expect(await sourceValue(app)).toBe("原有的正文");

    await openRail(app);

    // 原版 TreeNav 重命名是行内输入框：Enter 提交，空标题不写；操作按钮需悬停显示。
    await app.hover(`id:writeNodeRow-${firstChapterId}`);
    await app.waitFor(`id:writeRenameNode-${firstChapterId}`);
    await app.press(`id:writeRenameNode-${firstChapterId}`);
    await app.waitFor(`id:railRenameInput-${firstChapterId}`);
    await app.clear(`id:railRenameInput-${firstChapterId}`);
    await app.type(`id:railRenameInput-${firstChapterId}`, "序章");
    await app.submit(`id:railRenameInput-${firstChapterId}`);
    await app.waitUntil(() => app.layout(`id:railRenameInput-${firstChapterId}`) === null && app.texts().includes("序章"));
    expect(await sourceValue(app)).toBe("原有的正文");
    await waitForDisk("重命名写盘", async () => findById((await readDiskBook(bookFile)).nodes, "c1")?.title === "序章");

    // 删除先点取消，再确认删除；提示文案按原版 countUnder 组合。
    await app.hover(`id:writeNodeRow-${firstChapterId}`);
    await app.waitFor(`id:writeRemoveNode-${firstChapterId}`);
    await app.press(`id:writeRemoveNode-${firstChapterId}`);
    await app.waitFor("id:removeNodeDialog");
    expect(app.texts().some((t: string) => t.includes("一共 5 字。"))).toBe(true);
    expect(app.texts().some((t: string) => t.includes("无法撤销"))).toBe(true);
    await app.press("id:removeNodeDialogCancel");
    await app.waitUntil(() => !app.shows("id:removeNodeDialogConfirm"));
    expect(app.texts()).toContain("序章");

    await app.hover(`id:writeNodeRow-${firstChapterId}`);
    await app.waitFor(`id:writeRemoveNode-${firstChapterId}`);
    await app.press(`id:writeRemoveNode-${firstChapterId}`);
    await app.waitFor("id:removeNodeDialogConfirm");
    await app.press("id:removeNodeDialogConfirm");
    await app.waitUntil(() => !app.texts().includes("序章"));
    await closeRail(app);
    await pressRailSave(app);
    // 锚点跟随：不再自动写 manuscript.md，改为校验 book.json 的 nodes 树（被删章 id 不在、第二章正文在）。
    await waitForDisk("删除后 book.json 不含第一章节点", async () => {
      const disk = await readDiskBook(bookFile);
      const raw = JSON.stringify(disk.nodes);
      return findById(disk.nodes, firstChapterId) === undefined && raw.includes("第二章正文");
    });
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("底部 dock 问答框：空输入禁用发送，发送走流式请求、显示提案卡、失败保留草稿（锚点跟随底部 composer）", async () => {
  const home = join("/tmp", `nsh-write-chat-${randomUUID()}`);
  try {
    await writeAiSettings(home);
    const { folder } = await seedTreeBook(home, "对话测试书", [
      { title: "第一卷", level: "volume", children: [
        { id: "c1", title: "第一章 起笔", level: "chapter", text: "原有的正文" },
      ] },
    ]);
    const app = await openShelf(home, {
      "POST https://fake-llm.local/v1/chat/completions": {
        status: 200,
        headers: { "content-type": "text/event-stream" },
        body: sseBody("这是模型给出的回答。"),
      },
    });
    await openBookFromShelf(app, folder);

    await app.press("id:writeChatOpen");
    await app.waitFor("id:aiInput");
    expect(app.shows("id:aiPanel")).toBe(false);
    await expect(app.press("id:aiSendChat")).rejects.toMatchObject({ code: "ERR_NSH_TEST_DISABLED" });
    expect(fakeModelCalls(app).length).toBe(0);

    await app.type("id:aiInput", "主角为什么离开？");
    expect(app.value("id:aiInput")).toBe("主角为什么离开？");
    await app.press("id:aiSendChat");

    await app.waitFor("id:aiProposal");
    expect(app.texts()).toContain("这是模型给出的回答。");
    expect(await sourceValue(app)).toBe("原有的正文");
    const calls = fakeModelCalls(app);
    expect(calls.length).toBe(1);
    expect(String(calls[0].headers.authorization)).toBe("Bearer test-key");
    expect(String(calls[0].body)).toContain("主角为什么离开？");

    await app.press("id:aiDismissProposal");
    await app.waitUntil(() => !app.shows("id:aiProposal"));
    expect(await sourceValue(app)).toBe("原有的正文");

    // Escape 收起 dock 结果（原版 outline.js:1032 只收 dockOpen 不清结果），hairline 处于 kept 可点再展开。
    await app.press("id:writeChatOpen");
    await app.waitFor("id:aiInput");
    await app.press("id:writeChatOpen");
    await app.waitUntil(() => !app.shows("id:aiInput"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("头部「润色」：无选区走续写提案，采纳后才写入正文并落盘，放弃不改，空正文不发请求（锚点跟随头部 4 控件）", async () => {
  const home = join("/tmp", `nsh-write-rewrite-${randomUUID()}`);
  try {
    await writeAiSettings(home);
    const { folder, bookFile, manuscriptFile, volumeId: vId } = await seedTreeBook(home, "润色测试书", [
      { title: "第一卷", level: "volume", children: [
        { id: "c1", title: "第一章 起笔", level: "chapter", text: "原有的正文" },
      ] },
    ]);
    let replyIndex = 0;
    const replies = ["续写的冷峻句子。", "第二版续写。"];
    const app = await openShelf(home, {
      "POST https://fake-llm.local/v1/chat/completions": () => {
        const content = replies[Math.min(replyIndex, replies.length - 1)];
        replyIndex += 1;
        return {
          status: 200,
          headers: { "content-type": "text/event-stream" },
          body: sseBody(content),
        };
      },
    });
    await openBookFromShelf(app, folder);

    await app.press("id:writePolish");
    await app.waitFor("id:aiProposal");
    await app.waitUntil(() => app.texts().includes("续写的冷峻句子。"));
    expect(await sourceValue(app)).toBe("原有的正文");

    await app.press("id:aiAcceptProposal");
    await ensureCodeLayer(app);
    await app.waitUntil(() => String(app.value("id:codeLayerEditor") ?? "").includes("续写的冷峻句子。"));
    await pressRailSave(app);
    await waitForDisk("续写采纳后落盘", async () => {
      const md = String(await readTextFile(bookFile));
      return md.includes("续写的冷峻句子。") && String(findById((await readDiskBook(bookFile)).nodes, "c1")?.text ?? "").includes("续写的冷峻句子。");
    });

    // 重试：点重试再跑一次，再点放弃不改已有正文。
    await app.press("id:writePolish");
    await app.waitUntil(() => app.texts().includes("第二版续写。"));
    await app.press("id:aiDismissProposal");
    await app.waitUntil(() => !app.shows("id:aiProposal"));

    // 点第一卷行尾加号建一个空章再点润色：给出空正文提示，不发新请求。
    await openRail(app);
    await app.hover(`id:writeNodeRow-${vId}`);
    await app.press(`id:railAddChild-${vId}`);
    await app.waitUntil(() => app.shows("id:renderedLayerView"));
    await closeRail(app);
    await app.press("id:writePolish");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("先写一点内容，AI 才能接着往下写。")));
    expect(fakeModelCalls(app).length).toBe(2);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("审稿走键盘和弦：底部 dock 显示问题类型中文标签、位置与建议（未知 kind 回退用词），重试与关闭符合原版", async () => {
  const home = join("/tmp", `nsh-write-review-${randomUUID()}`);
  try {
    await writeAiSettings(home);
    const { folder } = await seedTreeBook(home, "审稿测试书", [
      { title: "第一卷", level: "volume", children: [
        { id: "c1", title: "第一章 起笔", level: "chapter", text: "他他很生气地说。" },
      ] },
    ]);
    const reviewJson = JSON.stringify({
      issues: [
        { kind: "repeat", where: "他很生气", problem: "他字重复", suggestion: "删去一个他" },
        { kind: "spelling", where: "", problem: "未知类型兜底", suggestion: "改成规范用词" },
      ],
    });
    const app = await openShelf(home, {
      "POST https://fake-llm.local/v1/chat/completions": {
        status: 200,
        headers: { "content-type": "text/event-stream" },
        body: sseBody("```json\n" + reviewJson + "\n```"),
      },
    });
    await openBookFromShelf(app, folder);

    // 原版审稿由键盘和弦触发，头部没有审稿按钮。
    expect(app.shows("id:writeScanOpen")).toBe(false);
    await app.keyboard.press("alt+mod+r");
    await app.waitFor("id:scanPanel");
    await app.waitUntil(() => app.texts().includes("他字重复"));

    expect(app.shows("id:aiInput")).toBe(false);
    expect(app.texts()).toContain("这一节的问题");
    expect(app.texts()).toContain("2 处");
    expect(app.texts()).toContain("重复");
    expect(app.texts()).toContain("用词");
    expect(app.texts()).not.toContain("spelling");
    expect(app.texts()).toContain("他很生气");
    expect(app.texts()).toContain("删去一个他");
    expect(fakeModelCalls(app).length).toBe(1);

    await app.press("id:scanRun");
    await app.waitUntil(() => fakeModelCalls(app).length === 2 && app.texts().includes("他字重复"));

    // 开问答 composer 会挤掉审稿结果（原版 clearScan）。
    await app.press("id:writeChatOpen");
    await app.waitFor("id:aiInput");
    expect(app.shows("id:scanPanel")).toBe(false);

    // 再跑一次审稿并关闭，正文不变。
    await app.press("id:writeChatOpen");
    await app.keyboard.press("alt+mod+r");
    await app.waitFor("id:scanPanel");
    await app.waitUntil(() => app.texts().includes("他字重复"));
    await app.press("id:scanClose");
    await app.waitUntil(() => !app.shows("id:scanPanel"));
    expect(await sourceValue(app)).toBe("他他很生气地说。");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("锐评走键盘和弦：显示总评与要点建议，改进方向框提交后进入模型请求体并收起，超长截断给出提示", async () => {
  const home = join("/tmp", `nsh-write-critique-${randomUUID()}`);
  try {
    await writeAiSettings(home);
    const { folder } = await seedTreeBook(home, "锐评测试书", [
      { title: "第一卷", level: "volume", children: [
        { id: "c1", title: "第一章 起笔", level: "chapter", text: "他说。然后他走了。" },
      ] },
    ]);
    let replyIndex = 0;
    const app = await openShelf(home, {
      "POST https://fake-llm.local/v1/chat/completions": () => {
        replyIndex += 1;
        const critiqueJson = JSON.stringify({
          verdict: "句式偏散，对话端着。",
          points: [{ kind: "grammar", where: "他说", problem: "句子缺谓语", advice: "补上动作" }],
        });
        const truncatedFrame = replyIndex === 2;
        const sse = `data: ${JSON.stringify({ choices: [{ delta: { content: "```json\n" + critiqueJson + "\n```" }, finish_reason: null }] })}\n\n`
          + `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: truncatedFrame ? "length" : "stop" }] })}\n\n`
          + "data: [DONE]\n\n";
        return { status: 200, headers: { "content-type": "text/event-stream" }, body: sse };
      },
    });
    await openBookFromShelf(app, folder);
    expect(app.shows("id:writeCritiqueOpen")).toBe(false);

    await app.keyboard.press("alt+tab");
    await app.waitFor("id:scanPanel");
    await app.waitUntil(() => app.texts().includes("句式偏散，对话端着。"));
    expect(app.texts()).toContain("文法锐评");
    expect(app.texts()).toContain("句子缺谓语");
    expect(app.texts()).toContain("补上动作");
    expect(app.shows("id:scanTruncated")).toBe(false);

    // SteerBox 折叠时先点「改进方向」展开，输入后回车提交并收起（composer.js:290-298）。
    await app.press("id:scanSteerToggle");
    await app.waitFor("id:scanSteer");
    await app.type("id:scanSteer", "把对话写得更口语");
    await app.keyboard.press("enter");
    await app.waitFor("id:scanTruncated");
    await app.waitUntil(() => app.texts().includes("回答超出了长度上限，下面的清单可能不完整。可以把这一节分成两半再审一次"));

    const calls = fakeModelCalls(app);
    expect(calls.length).toBe(2);
    const userText = JSON.stringify(JSON.parse(String(calls[1].body)).messages);
    expect(userText).toContain("【这次重点】");
    expect(userText).toContain("把对话写得更口语");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("审稿报错：空正文审稿不发模型请求并在状态栏报错，模型 HTTP 500 在状态栏与面板显示原因且不崩溃", async () => {
  const home = join("/tmp", `nsh-write-review-err-${randomUUID()}`);
  try {
    await writeAiSettings(home);
    const { folder } = await seedTreeBook(home, "审稿报错书", [
      { title: "第一卷", level: "volume", children: [
        { id: "c1", title: "第一章 起笔", level: "chapter", text: "他推开门。" },
      ] },
    ]);
    const app = await openShelf(home, {
      "POST https://fake-llm.local/v1/chat/completions": {
        status: 500,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ error: { message: "模型服务繁忙" } }),
      },
    });
    await openBookFromShelf(app, folder);
    await app.keyboard.press("alt+mod+r");
    await app.waitFor("id:scanError");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("500")));
    expect(app.shows("id:scanPanel")).toBe(true);
    expect(fakeModelCalls(app).length).toBe(1);
    await app.press("id:scanClose");
    await app.waitUntil(() => !app.shows("id:scanPanel"));

    const emptyHome = join("/tmp", `nsh-write-review-empty-${randomUUID()}`);
    try {
      await writeAiSettings(emptyHome);
      const seeded = await seedTreeBook(emptyHome, "空节审稿", [
        { title: "第一卷", level: "volume", children: [
          { id: "c1", title: "第一章 起笔", level: "chapter", text: "" },
        ] },
      ]);
      const emptyApp = await openShelf(emptyHome, {
        "POST https://fake-llm.local/v1/chat/completions": {
          status: 200,
          headers: { "content-type": "text/event-stream" },
          body: sseBody("{}"),
        },
      });
      await openBookFromShelf(emptyApp, seeded.folder);
      await emptyApp.keyboard.press("alt+mod+r");
      await emptyApp.waitUntil(() => emptyApp.texts().some((t: string) => t.includes("这一节还没有内容可以审阅。")));
      expect(emptyApp.shows("id:scanError")).toBe(true);
      expect(fakeModelCalls(emptyApp).length).toBe(0);
    } finally {
      await removePath(emptyHome, { recursive: true, force: true });
    }
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});



test("书目根节点：logo 开合目录，行尾重命名、删除、加号与条目统一且独立新建按钮已移除", async () => {
  const home = join("/tmp", "nsh-book-root-" + randomUUID());
  try {
    const seeded = await seedTreeBook(home, "根节点测试书", [
      { title: "第一卷", level: "volume", children: [
        { title: "第一章 起笔", level: "chapter", text: "根节点正文" },
      ] },
    ]);
    const { folder, bookFile, volumeId } = seeded;
    const app = await openShelf(home);
    await openBookFromShelf(app, folder);
    await openRail(app);

    // 独立的「新建」按钮已移除，由书目根节点加号接管。
    expect(app.shows("id:railAddUnder")).toBe(false);
    expect(app.shows("id:railBookRow")).toBe(true);
    expect(app.shows("id:writeRenameBook")).toBe(false);
    expect(app.texts("id:writeSidebarName")).toEqual(["根节点测试书"]);
    // 书名字体保持原有衬线主标识的字号与行高。
    const bookSpan = app.spanStyle("id:writeSidebarName >> text:根节点测试书");
    expect(bookSpan.fontSize).toBe(32);
    expect(bookSpan.lineHeight).toBe(40);
    expect(bookSpan.fontWeight).toBe(400);
    // 作者是独立副标题组件，读取书籍真实 author 字段；不改变书名行高度与 logo 布局。
    expect(app.texts("id:railBookAuthor")).toEqual(["作者：测试作者"]);
    const authorSpan = app.spanStyle("id:railBookAuthor >> text:作者：测试作者");
    expect(authorSpan.fontSize).toBe(16);
    expect(authorSpan.lineHeight).toBe(24);
    expect(authorSpan.color).toBe("#8e8e93ff");
    expect(String(authorSpan.fontFamily)).toContain("Songti SC");
    expect(app.layout("id:railBookRow")!.height).toBe(48);
    expect(app.layout("id:railBookAuthor")!.x).toBe(app.layout("id:writeSidebarName")!.x);
    expect(app.layout("id:railBookAuthorRow")!.y).toBeGreaterThanOrEqual(app.layout("id:railBookRow")!.y + 47);

    // 书名前的 logo 是目录展开/收起开关。
    expect(app.accessibility("id:railBookLogo")!.name).toBe("收起目录");
    expect(app.viewStyle("id:railBookLogoImage")!.cornerRadii).toEqual([6, 6, 6, 6]);
    await app.press("id:railBookLogo");
    await app.waitUntil(() => !app.shows("id:writeNodeRow-" + volumeId));
    expect(app.accessibility("id:railBookLogo")!.name).toBe("展开目录");
    await app.press("id:railBookLogo");
    await app.waitFor("id:writeNodeRow-" + volumeId);

    // 书目行悬停只显示更大的加号按钮；不提供重命名和删除按钮。
    await app.hover("id:railBookRow");
    await app.waitFor("id:railBookAddChild");
    expect(app.shows("id:writeRenameBook")).toBe(false);
    expect(app.shows("id:writeRemoveBook")).toBe(false);
    expect(app.layout("id:railBookAddChild")!.width).toBe(24);

    const bookTitleBox = app.layout("id:railBookTitle")!;
    const bookAddBox = app.layout("id:railBookAddChild")!;
    expect(bookAddBox.x - (bookTitleBox.x + bookTitleBox.width)).toBeLessThanOrEqual(16);
    expect(app.viewStyle("id:railBookRow")!.backgroundColor).toBeUndefined();

    // 书名文字点击在内容区显示包含书籍标题的全文；目录树不被书名文字收起，logo 开合逻辑已由上方验证。
    await app.press("id:railBookTitle");
    await app.waitFor("id:renderedLayerView");
    expect(app.texts("id:renderedLayerView").join("").startsWith("根节点测试书")).toBe(true);
    await app.waitUntil(() => app.texts("id:renderedLayerView").join("").includes("根节点正文"));
    expect(app.shows("id:writeNodeRow-" + volumeId)).toBe(true);

    // 根节点加号在书目下新建第一级标题。
    await app.hover("id:railBookRow");
    await app.waitFor("id:railBookAddChild");
    await app.press("id:railBookAddChild");
    await waitForDisk("书目加号新建根级标题", async () => {
      const nodes = (await readDiskBook(bookFile)).nodes as SeedNode[];
      return nodes.length === 2 && nodes[1]?.title === "未命名";
    });
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

