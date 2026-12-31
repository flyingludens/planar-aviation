/** 真流式预览上屏、Esc 中断不落半成品、导出使用内存最新正文（不依赖 manuscript.md 或磁盘旧稿）。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, readTextFile, removePath, writeFileAtomic } from "../data/io.js";
import { bodySourceValue } from "./source-test-helpers";

async function seed(home: string, body = "第一行原文"): Promise<string> {
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  await ensureDir(join(home, "Desktop"));
  await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({
    library: libDir,
    providers: [{ id: "custom:test", name: "测试模型", baseURL: "https://fake-llm.local/v1", models: ["fake-model"], apiKey: "test-key" }],
    roles: { chat: { provider: "custom:test", model: "fake-model" }, suggest: { provider: "custom:test", model: "fake-model" }, continue: { provider: "custom:test", model: "fake-model" } },
  }));
  const created = await createBook(libDir, "流式测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: body }] } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  return created.folder;
}

const sseFrame = (content: string): string => `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: null }] })}\n\n`;
const SSE_END = 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n';

async function openBookApp(home: string, folder: string, network: Record<string, unknown>) {
  const app = await open("../../App.tsx", {
    width: 1280, height: 860, platform: "macos",
    storage: { "dsh.storywriting.welcomeSeen": "1" },
    modules: { os: { homedir: home } },
    network: network as never,
  });
  await app.waitFor("id:shelfPage");
  await app.press("id:shelfBook-" + folder);
  await app.waitFor("id:renderedLayerView");
  return app;
}

test("润色续写真流式：第二段未发出时预览先显示第一段且不挂采纳卡，完成后预览清空切正式提案", async () => {
  const home = join("/tmp", "stream-live-" + randomUUID());
  try {
    const folder = await seed(home);
    const app = await openBookApp(home, folder, {
      "POST https://fake-llm.local/v1/chat/completions": () => ({
        status: 200,
        headers: { "content-type": "text/event-stream" },
        body: sseFrame("前半段风。"),
        // delay 需大于 app.press 等待「安静」的约 2s 窗口、小于 waitFor 默认 5s 超时，保证采样时第二段尚未发出。
        parts: [{ body: sseFrame("后半段雨。") + SSE_END, delay: 4000 }],
      }),
    });
    try {
      await app.press("id:writePolish");
      await app.waitFor("id:aiStreamPreviewText");
      await app.waitUntil(() => app.texts("id:aiStreamPreviewText").join("").includes("前半段风。"));
      const previewMid = app.texts("id:aiStreamPreviewText").join("");
      expect(previewMid).toContain("前半段风。");
      expect(previewMid).not.toContain("后半段");
      // 还在流式中：正式提案（带采纳按钮的卡片）尚未落定
      expect(app.shows("id:aiProposal")).toBe(false);

      await app.waitFor("id:aiProposal");
      await app.waitUntil(() => !app.shows("id:aiStreamPreview"));
      expect(app.texts("id:aiProposal").join("")).toContain("后半段雨。");
      expect(String(await bodySourceValue(app))).toBe("第一行原文");
    } finally { /* 测试引擎自动回收 */ }
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("流式中途按 Esc 停止：预览立即消失，不落半成品提案也不改正文", async () => {
  const home = join("/tmp", "stream-abort-" + randomUUID());
  try {
    const folder = await seed(home);
    const app = await openBookApp(home, folder, {
      "POST https://fake-llm.local/v1/chat/completions": () => ({
        status: 200,
        headers: { "content-type": "text/event-stream" },
        body: sseFrame("写到一半还没有写完"),
        open: true,
      }),
    });
    await app.press("id:writePolish");
    await app.waitFor("id:aiStreamPreview");
    await app.waitUntil(() => app.texts("id:aiStreamPreviewText").join("").includes("写到一半"));
    await app.keyboard.press("escape");
    await app.waitUntil(() => !app.shows("id:aiStreamPreview"));
    await app.wait(300);
    expect(app.shows("id:aiProposal")).toBe(false);
    expect(String(await bodySourceValue(app))).toBe("第一行原文");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("导出直接使用内存当前正文：未落盘的新输入也进入导出稿", async () => {
  const home = join("/tmp", "export-mem-" + randomUUID());
  try {
    const folder = await seed(home, "磁盘上的旧句子");
    const app = await openBookApp(home, folder, {});
    await app.type("id:renderedLayerView", "未落盘的新句子");
    await app.waitUntil(() => String(app.value("id:displayLayerBodyInput") ?? "").includes("未落盘的新句子"));
    const bookFile = join(home, ".dsh", "storywriting", "library", folder, "book.json");
    expect(String(await readTextFile(bookFile))).not.toContain("未落盘的新句子");

    if (!app.shows("id:rail-export")) {
      await app.press("id:writeRailToggle");
      await app.waitFor("id:rail-export");
    }
    await app.press("id:rail-export");
    await app.waitFor("id:exportConfirm");
    await app.wait(150);
    await app.press("id:exportConfirm");
    await app.waitUntil(() => !app.shows("id:exportDialog"));
    const exported = String(await readTextFile(join(home, "Desktop", "流式测试书.md")));
    expect(exported).toContain("未落盘的新句子");
    expect(exported).toContain("磁盘上的旧句子");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
