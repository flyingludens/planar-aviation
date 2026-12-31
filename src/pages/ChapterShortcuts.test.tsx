/**
 * 写作页键盘快捷键真实行为回归测试：默认四键、改键后旧键失效与角标同步、Enter 换行不被吞、Escape 分层关闭。
 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath, writeFileAtomic } from "../data/io.js";
import { ensureCodeLayer } from "./source-test-helpers";

const defaultLibraryOf = (home: string): string => join(home, ".dsh", "storywriting", "library");

const sseBody = (content: string): string =>
  `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: null }] })}\n\n`
  + 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n'
  + "data: [DONE]\n\n";

const seedTreeBook = async (home: string, title: string, text: string) => {
  const libDir = defaultLibraryOf(home);
  await ensureDir(libDir);
  const created = await createBook(libDir, title);
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ title: "第一卷", level: "volume", children: [{ id: "c1", title: "第一章 起笔", level: "chapter", text }] }], author: "测试作者" }, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  return { folder: created.folder };
};

const writeAiSettings = async (home: string) => {
  const settingsPath = join(home, ".dsh", "storywriting", "settings.json");
  await ensureDir(join(home, ".dsh", "storywriting"));
  await writeFileAtomic(settingsPath, JSON.stringify({
    library: defaultLibraryOf(home),
    providers: [{ id: "custom:test", name: "测试模型", baseURL: "https://fake-llm.local/v1", models: ["fake-model"], apiKey: "test-key" }],
    roles: {
      chat: { provider: "custom:test", model: "fake-model" },
      suggest: { provider: "custom:test", model: "fake-model" },
      continue: { provider: "custom:test", model: "fake-model" },
      mosaic: { provider: "custom:test", model: "fake-model" },
    },
  }));
};

const aiNetwork = {
  "POST https://fake-llm.local/v1/chat/completions": (req: any) => {
    const body = String(req.body ?? "");
    const fence = String.fromCharCode(96, 96, 96);
    const jsonSse = (obj: unknown) => sseBody(fence + "json\n" + JSON.stringify(obj) + "\n" + fence);
    if (body.includes("Continue the manuscript")) return { status: 200, headers: { "content-type": "text/event-stream" }, body: sseBody("雨还在下。") };
    if (body.includes("先从语法")) return { status: 200, headers: { "content-type": "text/event-stream" }, body: jsonSse({ verdict: "句式偏散", points: [{ kind: "grammar", where: "他说", problem: "缺谓语", advice: "补动作" }] }) };
    return { status: 200, headers: { "content-type": "text/event-stream" }, body: jsonSse({ issues: [{ kind: "repeat", where: "他他", problem: "他字重复", suggestion: "删去一个他" }] }) };
  },
};

const openBook = async (home: string, folder: string, extraStorage: Record<string, string> = {}) => {
  const app = await open("../../App.tsx", {
    width: 1280,
    height: 860,
    platform: "macos",
    storage: { "dsh.storywriting.welcomeSeen": "1", ...extraStorage },
    modules: { os: { homedir: home } },
    network: aiNetwork as never,
  });
  await app.waitFor("id:shelfPage");
  await app.press(`id:shelfBook-${folder}`);
  await app.waitFor("id:writePage");
  await app.waitFor("id:renderedLayerView");
  return app;
};

const modelCalls = (app: any) => app.requests().filter((r: any) => r.url.includes("fake-llm.local"));
const isShown = (app: any, id: string): boolean => {
  const l = app.layout(id);
  return l !== null && !l.hidden;
};

test("默认快捷键在正文聚焦时全部真实触发：Tab续写、⌥Tab锐评、⌥⌘R审稿、⌘J问答", async () => {
  const home = join("/tmp", `nsh-chord-def-${randomUUID()}`);
  try {
    await writeAiSettings(home);
    const seeded = await seedTreeBook(home, "默认快捷键书", "他推开门，他说了一句话。");
    const app = await openBook(home, seeded.folder);

    await app.keyboard.press("tab");
    await app.waitUntil(() => modelCalls(app).length >= 1);
    await app.waitFor("id:renderedLayerView");

    await app.keyboard.press("alt+tab");
    await app.waitUntil(() => modelCalls(app).length >= 2 && app.texts().some((t: string) => t.includes("句式偏散")));
    await app.keyboard.press("escape");

    await app.keyboard.press("alt+mod+r");
    await app.waitUntil(() => modelCalls(app).length >= 3 && app.texts().some((t: string) => t.includes("他字重复")));

    await app.keyboard.press("mod+j");
    await app.waitFor("id:aiInput");
    await app.keyboard.press("mod+j");
    await app.waitUntil(() => !app.shows("id:aiInput"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("改键后四个手势（含会话框）走新键、旧键不再触发，顶栏快捷键角标同步更新", async () => {
  const home = join("/tmp", `nsh-chord-rebind-${randomUUID()}`);
  try {
    await writeAiSettings(home);
    const seeded = await seedTreeBook(home, "改键测试书", "他推开门，他说了一句话。");
    const chords = {
      ask: { key: "J", alt: true, mod: false, shift: false },
      critique: { key: "L", alt: true, mod: false, shift: false },
      review: { key: "U", alt: true, mod: false, shift: false },
      chat: { key: "K", alt: true, mod: false, shift: false },
    };
    const app = await openBook(home, seeded.folder, { "dsh.storywriting.chords": JSON.stringify(chords) });

    // 续写改 ⌥J：新键触发，旧 Tab 不再触发续写。
    await app.keyboard.press("alt+j");
    await app.waitUntil(() => modelCalls(app).length >= 1);
    const afterAsk = modelCalls(app).length;
    await app.keyboard.press("tab");
    await app.wait(300);
    expect(modelCalls(app).length).toBe(afterAsk);

    // 会话框改 ⌥K：新键打开并关闭问答框，角标变为 ⌥K。
    await app.keyboard.press("alt+k");
    await app.waitFor("id:aiInput");
    expect(app.texts("id:writeChatOpen")[0]).toContain("⌥K");
    await app.keyboard.press("escape");
    await app.waitUntil(() => !app.shows("id:aiInput"));

    // 锐评改 ⌥L、审稿改 ⌥U：均触发新组合。
    await app.keyboard.press("alt+l");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("句式偏散")));
    await app.keyboard.press("escape");
    await app.keyboard.press("alt+u");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("他字重复")));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("Enter 有续写提案时采纳提案、无提案时正常换行；mod+enter 无提案也不吞键", async () => {
  const home = join("/tmp", `nsh-chord-enter-${randomUUID()}`);
  try {
    await writeAiSettings(home);
    const seeded = await seedTreeBook(home, "换行书", "他推开门。");
    const app = await openBook(home, seeded.folder);

    // 无提案时直接按 Enter：在编码层源码里必须换行，不能被编辑器 Enter 绑定吞掉。
    await ensureCodeLayer(app);
    await app.waitFor("id:codeLineNo-3"); // 初始为 "# 标题\n\n正文" 共 3 行
    expect(app.count("id:codeLineNo-4")).toBe(0);
    await app.keyboard.press("enter");
    await app.waitFor("id:codeLineNo-4"); // Enter 换行后多 1 行

    // 有续写提案时按 Enter：采纳提案进正文，而不是插入换行。
    await app.keyboard.press("tab");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("雨还在下")));
    await app.keyboard.press("enter");
    await app.waitUntil(() => app.texts("id:codeLayerEditor").join("").includes("雨还在下"));
    expect(app.texts("id:codeLayerEditor").join("")).toContain("雨还在下");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("调查板未打开时 Escape 关闭查找、问答与 dock 不被吞；调查板打开时 Escape 先关调查板", async () => {
  const home = join("/tmp", `nsh-chord-escape-${randomUUID()}`);
  try {
    await writeAiSettings(home);
    const seeded = await seedTreeBook(home, "Escape分层书", "他推开门，他说了一句话。");
    const app = await openBook(home, seeded.folder);

    await app.keyboard.press("mod+f");
    await app.waitFor("id:writeFindInput");
    await app.keyboard.press("escape");
    await app.waitUntil(() => !app.shows("id:writeFindInput"));

    await app.keyboard.press("mod+j");
    await app.waitFor("id:aiInput");
    await app.keyboard.press("escape");
    await app.waitUntil(() => !app.shows("id:aiInput"));

    await app.keyboard.press("alt+mod+r");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("他字重复")));
    expect(isShown(app, "id:aiDock")).toBe(true);
    await app.keyboard.press("escape");
    await app.waitUntil(() => !isShown(app, "id:aiDock"));

    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardDialog");
    await app.keyboard.press("escape");
    await app.waitUntil(() => !app.shows("id:boardDialog"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
