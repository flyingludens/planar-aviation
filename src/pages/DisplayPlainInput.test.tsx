/** 显示层输入符合普通文本习惯：回车精确变代码层换行、空行不丢不串位、frontmatter 不被吃。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath, writeFileAtomic } from "../data/io.js";

async function openWithBody(home: string, text: string) {
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({ library: libDir }));
  const created = await createBook(libDir, "显示层输入书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text }] } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  const app = await open("../../App.tsx", { width: 1280, height: 860, platform: "macos", storage: { "dsh.storywriting.welcomeSeen": "1" }, modules: { os: { homedir: home } } });
  await app.waitFor("id:shelfPage");
  await app.press("id:shelfBook-" + created.folder);
  await app.waitFor("id:renderedLayerView");
  return app;
}

async function readCodeSource(app: any): Promise<string> {
  await app.press("id:detailStackPoly-code");
  await app.waitFor("id:codeLayerEditor");
  return String(app.value("id:codeLayerEditor") ?? "");
}

test("显示层按回车写入精确位置换行：单行换行与连续两回车的空行都在原处，不堆到末尾", async () => {
  const home = join("/tmp", "disp-enter-" + randomUUID());
  try {
    const app = await openWithBody(home, "第一行文字");
    await app.type("id:renderedLayerView", "A");
    await app.keyboard.press("enter");
    await app.wait(80);
    await app.type("id:renderedLayerView", "B");
    await app.keyboard.press("enter");
    await app.keyboard.press("enter");
    await app.wait(80);
    await app.type("id:renderedLayerView", "C");
    await app.wait(150);

    const code = await readCodeSource(app);
    expect(code).toContain("第一行文字A\nB\n\nC");
    expect(code.trimEnd().endsWith("C")).toBe(true);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("显示层段中回车把该行拆成两行写入代码层，Backspace 退格也能正常删除字符", async () => {
  const home = join("/tmp", "disp-mid-enter-" + randomUUID());
  try {
    const app = await openWithBody(home, "起始");
    await app.type("id:renderedLayerView", "甲乙丙丁");
    await app.keyboard.press("left");
    await app.keyboard.press("left");
    await app.keyboard.press("enter");
    await app.wait(120);
    const code = await readCodeSource(app);
    expect(code).toContain("起始甲乙\n丙丁");

    // 回显示层在末尾 Backspace 删掉刚打上的标记字符，代码层同步少一个字符
    await app.press("id:detailStackPoly-1");
    await app.waitFor("id:renderedLayerView");
    await app.wait(200);
    await app.type("id:renderedLayerView", "删");
    await app.keyboard.press("backspace");
    await app.wait(150);
    const code2 = await readCodeSource(app);
    expect(code2).not.toContain("删");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("显示层输入与换行保留 frontmatter 格式参数块，代码层完整同步", async () => {
  const home = join("/tmp", "disp-fm-enter-" + randomUUID());
  try {
    const app = await openWithBody(home, "---\nfontSize: 19\n---\n\n原文首段");
    await app.type("id:renderedLayerView", "补");
    await app.keyboard.press("enter");
    await app.type("id:renderedLayerView", "下段");
    await app.wait(120);
    const code = await readCodeSource(app);
    expect(code).toContain("fontSize: 19");
    expect(code).toContain("原文首段补\n下段");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});