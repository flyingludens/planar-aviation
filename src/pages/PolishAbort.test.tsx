/** 润色运行中断：按钮运行期切换为「停止」，点击按钮与按 Esc 都能真正中断未结束的流式请求。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath, writeFileAtomic } from "../data/io.js";

test("润色运行时按钮变停止：点击停止与按 Esc 均中断流请求且不写提案不报错", async () => {
  const home = join("/tmp", "nsh-polish-abort-" + randomUUID());
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({
    library: libDir,
    providers: [{
      id: "custom:test", name: "测试模型", baseURL: "https://fake-llm.local/v1",
      models: ["fake-model"], apiKey: "test-key",
    }],
    roles: {
      chat: { provider: "custom:test", model: "fake-model" },
      suggest: { provider: "custom:test", model: "fake-model" },
      continue: { provider: "custom:test", model: "fake-model" },
    },
  }));
  const body = "雨落在旧城的青石板上，阿蘅收起伞。";
  const created = await createBook(libDir, "润色中断测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(
    libDir,
    { ...first.book, nodes: [{ id: "c1", title: "第一章 起笔", level: "chapter", text: body }] },
    { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken },
  );
  const chunk = (s: string) => "data: " + JSON.stringify({ choices: [{ delta: { content: s }, finish_reason: null }] }) + "\n\n";

  const app = await open("../../App.tsx", {
    width: 1280, height: 860, platform: "macos",
    storage: { "dsh.storywriting.welcomeSeen": "1" },
    modules: { os: { homedir: home } },
    network: {
      "POST https://fake-llm.local/v1/chat/completions": () => ({
        status: 200,
        headers: { "content-type": "text/event-stream" },
        body: chunk("半截未完的润色字句"),
        parts: [{ body: chunk("永远不该等到的后半句"), delay: 120000 }],
        open: true,
      }),
    } as any,
  });
  try {
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + created.folder);
    await app.waitFor("id:renderedLayerView");
    expect(app.accessibility("id:writePolish")?.label).toBe("润色");

    // 1) 点击触发 → 按钮切到「停止」且可点 → 再点停止中断
    await app.press("id:writePolish");
    await app.waitUntil(() => app.accessibility("id:writePolish")?.label === "停止润色");
    expect(app.accessibility("id:writePolish")?.disabled).toBe(false);
    expect(app.texts("id:writePolish").join("")).toContain("停止");
    expect(app.layout("id:writePolish")?.width).toBeCloseTo(68, 1);

    await app.press("id:writePolish");
    await app.waitUntil(() => app.accessibility("id:writePolish")?.label === "润色");
    await app.wait(200);
    expect(app.accessibility("id:writePolish")?.disabled).toBe(false);
    expect(app.shows("id:aiProposal")).toBe(false);
    expect(app.texts()).not.toContain("永远不该等到的后半句");
    expect(app.texts()).not.toContain("半截未完的润色字句");
    expect(app.texts().some((t: string) => t.includes("失败") || t.includes("连接失败"))).toBe(false);
    expect(app.texts()).toContain(body);

    // 2) 再次触发润色 → 按 Esc 中断
    await app.press("id:writePolish");
    await app.waitUntil(() => app.accessibility("id:writePolish")?.label === "停止润色");
    await app.keyboard.press("escape");
    await app.waitUntil(() => app.accessibility("id:writePolish")?.label === "润色");
    await app.wait(200);
    expect(app.shows("id:aiProposal")).toBe(false);
    expect(app.texts().some((t: string) => t.includes("失败") || t.includes("连接失败"))).toBe(false);
    expect(app.texts()).toContain(body);
    expect(app.requests().filter((r: any) => r.url.includes("/chat/completions")).length).toBe(2);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});