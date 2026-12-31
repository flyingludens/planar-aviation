import { expect, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { clearEditorSelection, setEditorSelection } from "./store/ui";
import { saveNow } from "./store/save";
import { addNode, book, books, closeBook, createBoardEntity, createBook, openBook, setLibrary, updateNodeText } from "./store/book";
import { askChat, askSelection, proposal, retryProposal, runCritique } from "./store/ai";
import { resetRuntimeFetch, resetRuntimeSettingsPath, setRuntimeFetch, setRuntimeSettingsPath } from "./data/runtime.js";
import { ensureDir, removePath, writeFileAtomic } from "./data/io.js";

const sseBody = (content: string): string =>
  `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: null }] })}\n\n`
  + `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] })}\n\n`
  + "data: [DONE]\n\n";

interface FakeCall { url: string; body: string }

function messagesText(body: string): string {
  const parsed = JSON.parse(body);
  return parsed.messages.map((m: any) => String(m.content ?? "")).join("\n\n");
}

function fakeNetwork(responses: string[]): { calls: FakeCall[]; restore: () => void } {
  const calls: FakeCall[] = [];
  setRuntimeFetch((async (url: any, init?: any) => {
    calls.push({ url: String(url), body: String(init?.body ?? "") });
    const content = responses.shift() ?? "";
    const sse = sseBody(content);
    const bytes = new TextEncoder().encode(sse);
    let sent = false;
    return {
      ok: true,
      status: 200,
      body: {
        getReader() {
          return {
            async read() {
              if (sent) return { done: true, value: undefined };
              sent = true;
              return { done: false, value: bytes };
            },
            async cancel() {},
          };
        },
      },
      async text() { return sse; },
      async json() { return {}; },
    };
  }) as typeof fetch);
  return { calls, restore: () => { resetRuntimeFetch(); } };
}

async function setup(title: string, text: string): Promise<{ root: string; chapterId: string }> {
  const root = join("/tmp", `nsh-ai-state-${randomUUID()}`);
  const libDir = join(root, "library");
  const settingsPath = join(root, "settings.json");
  await ensureDir(libDir);
  setRuntimeSettingsPath(settingsPath);
  await writeFileAtomic(settingsPath, JSON.stringify({
    library: libDir,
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
  await setLibrary(libDir);
  await createBook(title);
  const folder = String(books()[0]?.folder ?? "");
  await openBook(folder);
  addNode("chapter");
  const chapterId = String(book()?.chapters?.[0]?.id ?? "");
  updateNodeText(chapterId, text);
  await saveNow();
  return { root, chapterId };
}

test("选区润色与重试：默认指令、400/200 窗口、只替换选区、重试沿用原选区", async () => {
  const { root } = await setup("选区润色书", "前面的话。后面的话。");
  const net = fakeNetwork(["改后的结尾。", "再次改后的结尾。"]);
  try {
    // 选末尾 5 字「后面的话。」。
    setEditorSelection(5, 10);
    await askSelection("");
    expect(net.calls.length).toBe(1);
    const first = messagesText(net.calls[0].body);
    expect(first).toContain("【原文】\n后面的话。");
    expect(first).toContain("【本次要求】\n只改选中的这段（保持长度相近）");
    expect(first).toContain("【选段之前】\n前面的话。");
    expect(first).not.toContain("【选段之后】");
    expect(String(proposal()?.proposedText)).toBe("改后的结尾。");
    expect(String(proposal()?.baseText)).toBe("后面的话。");

    // 选区已经消失后重试，仍改原提案里的「后面的话。」。
    setEditorSelection(0, 0);
    await retryProposal("");
    expect(net.calls.length).toBe(2);
    const second = messagesText(net.calls[1].body);
    expect(second).toContain("【原文】\n后面的话。");
    expect(second).toContain("【本次要求】\n只改选中的这段（保持长度相近）");
    expect(String(proposal()?.proposedText)).toBe("再次改后的结尾。");
  } finally {
    net.restore();
    closeBook();
    resetRuntimeSettingsPath();
    await removePath(root, { recursive: true, force: true });
  }
});

test("会话框带选区提问：走改写请求并产出只替换选区的提案", async () => {
  const { root } = await setup("会话选区改写书", "前面的话。后面的话。");
  const net = fakeNetwork(["收紧后的结尾。"]);
  try {
    setEditorSelection(5, 10);
    const ok = await askChat("把这里收紧");
    expect(ok).toBe(true);
    expect(net.calls.length).toBe(1);
    const request = messagesText(net.calls[0].body);
    expect(request).toContain("【原文】\n后面的话。");
    expect(request).toContain("【本次要求】\n把这里收紧");
    const p = proposal();
    expect(p?.kind).toBe("rewrite");
    expect(p?.baseText).toBe("后面的话。");
    expect(p?.from).toBe(5);
    expect(p?.to).toBe(10);
    expect(String(p?.proposedText)).toBe("收紧后的结尾。");
  } finally {
    net.restore();
    closeBook();
    resetRuntimeSettingsPath();
    await removePath(root, { recursive: true, force: true });
  }
});

test("锐评按光标前后取文，改进方向重试复用同一光标窗口", async () => {
  const { root } = await setup("锐评光标书", "开头内容。中间要评的句子。结尾内容。");
  const critiqueJson = "{\"verdict\":\"还行。\",\"points\":[]}";
  const wrapped = "```json\n" + critiqueJson + "\n```";
  const net = fakeNetwork([wrapped, wrapped]);
  try {
    // 光标放在「结尾内容。」之前：位置 = 全章长度 - 5。
    const at = "开头内容。中间要评的句子。结尾内容。".length - 5;
    setEditorSelection(at, at);
    await runCritique("");
    expect(net.calls.length).toBe(1);
    const first = messagesText(net.calls[0].body);
    expect(first).toContain("【本节】未命名\n\n开头内容。中间要评的句子。");
    expect(first).toContain("【其后】\n结尾内容。");

    // 光标移动后再带方向重试，仍使用第一次锐评的光标窗口。
    setEditorSelection(0, 0);
    await runCritique("再口语一点", { reuseContext: true });
    expect(net.calls.length).toBe(2);
    const second = messagesText(net.calls[1].body);
    expect(second).toContain("【其后】\n结尾内容。");
    expect(second).toContain("【这次重点】\n再口语一点");
  } finally {
    net.restore();
    closeBook();
    clearEditorSelection();
    resetRuntimeSettingsPath();
    await removePath(root, { recursive: true, force: true });
  }
});

test("角色提案按书里已有实体区分新增与更新", async () => {
  const { root } = await setup("提案标记书", "正文内容足够长。");
  createBoardEntity("character", { name: "林渡", role: "守塔人" });
  await saveNow();
  const reply = "已更新。\n```json\n" + JSON.stringify({
    characters: [{ name: "林渡", role: "守塔人" }, { name: "苏晚", role: "信使" }],
    settings: [],
    relationships: [],
  }) + "\n```";
  const net = fakeNetwork([reply]);
  try {
    setEditorSelection(0, 0);
    await askChat("调整一下角色");
    const marks = proposal()?.marks ?? [];
    expect(marks.length).toBe(2);
    expect(marks[0].label).toBe("林渡");
    expect(marks[0].verb).toBe("update");
    expect(marks[1].label).toBe("苏晚");
    expect(marks[1].verb).toBe("add");
  } finally {
    net.restore();
    closeBook();
    resetRuntimeSettingsPath();
    await removePath(root, { recursive: true, force: true });
  }
});
