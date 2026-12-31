/** 常见文本编辑快捷键：显示层/编码层撤回与重做、全选后删除可撤回、富文本加粗快捷键。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath, writeFileAtomic } from "../data/io.js";

async function seedAndOpen(home: string, body: string) {
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({ library: libDir }));
  const created = await createBook(libDir, "快捷键测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: body }] } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  const app = await open("../../App.tsx", {
    width: 1280, height: 860, platform: "macos",
    storage: { "dsh.storywriting.welcomeSeen": "1" },
    modules: { os: { homedir: home } },
  });
  await app.waitFor("id:shelfPage");
  await app.press("id:shelfBook-" + created.folder);
  await app.waitFor("id:renderedLayerView");
  await app.waitFor("id:detailLevel-1");
  return app;
}

async function switchLevel(app: any, targetId: string): Promise<void> {
  const widthOf = () => app.layout("id:detailLevelControl")?.width ?? 0;
  if (widthOf() < 30) {
    for (const cand of ["detailLevel-1", "detailLevel-code"]) {
      try { await app.press("id:" + cand); } catch {}
      await app.wait(60);
      if (widthOf() >= 30) break;
    }
  }
  await app.waitUntil(() => widthOf() >= 30);
  await app.waitFor("id:" + targetId);
  await app.press("id:" + targetId);
}

test("显示层 ⌘Z/⇧⌘Z/⌘Y 撤回重做并同步到编码层源码", async () => {
  const home = join("/tmp", "nsh-rich-undo-" + randomUUID());
  try {
    const app = await seedAndOpen(home, "起始正文。");
    const richText = () => app.texts("id:renderedLayerView").join("");

    await app.type("id:renderedLayerView", "第一次补充");
    await app.waitUntil(() => richText().includes("第一次补充"));

    // ⌘Z 撤回
    await app.keyboard.press("mod+z");
    await app.waitUntil(() => !richText().includes("第一次补充"));
    expect(richText()).toContain("起始正文。");

    // ⇧⌘Z 重做
    await app.keyboard.press("mod+shift+z");
    await app.waitUntil(() => richText().includes("第一次补充"));

    // ⌘Z 后再按 ⌘Y 重做
    await app.keyboard.press("mod+z");
    await app.waitUntil(() => !richText().includes("第一次补充"));
    await app.keyboard.press("mod+y");
    await app.waitUntil(() => richText().includes("第一次补充"));

    // 切到编码层核对撤回/重做后的正文已写回共享正文源
    await switchLevel(app, "detailLevel-code");
    await app.waitFor("id:codeLayerEditor");
    expect(String(app.value("id:codeLayerEditor") ?? "")).toContain("第一次补充");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("编码层 ⌘Z 撤回、⇧⌘Z 重做，全选删除后 ⌘Z 可完整恢复并同步回显示层", async () => {
  const home = join("/tmp", "nsh-code-undo-" + randomUUID());
  try {
    const app = await seedAndOpen(home, "编码层底稿。");
    await switchLevel(app, "detailLevel-code");
    await app.waitFor("id:codeLayerEditor");
    const codeVal = () => String(app.value("id:codeLayerEditor") ?? "");

    await app.type("id:codeLayerEditor", "代码追加");
    await app.waitUntil(() => codeVal().includes("代码追加"));
    await app.keyboard.press("mod+z");
    await app.waitUntil(() => !codeVal().includes("代码追加"));
    expect(codeVal()).toContain("编码层底稿。");

    await app.keyboard.press("mod+shift+z");
    await app.waitUntil(() => codeVal().includes("代码追加"));

    // 全选（⌘A）后删除（Backspace），再 ⌘Z 撤回应完整恢复源码
    const beforeClear = codeVal();
    await app.keyboard.press("mod+a");
    await app.keyboard.press("backspace");
    await app.waitUntil(() => codeVal().length < beforeClear.length);
    await app.keyboard.press("mod+z");
    await app.waitUntil(() => codeVal().includes("编码层底稿。") && codeVal().includes("代码追加"));

    await switchLevel(app, "detailLevel-1");
    await app.waitFor("id:renderedLayerView");
    await app.waitUntil(() => app.texts("id:renderedLayerView").join("").includes("代码追加"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("显示层分步编辑可按步连续撤回两次再连续重做两次，不被外部同步并成一步", async () => {
  const home = join("/tmp", "nsh-step-undo-" + randomUUID());
  try {
    const app = await seedAndOpen(home, "第一段底稿");
    const richText = () => app.texts("id:renderedLayerView").join("");
    // 两次输入间隔超过 history 默认分组窗口（500ms），形成两个独立撤销步
    await app.type("id:renderedLayerView", "甲段");
    await app.waitUntil(() => richText().includes("甲段"));
    await app.wait(600);
    await app.type("id:renderedLayerView", "乙段");
    await app.waitUntil(() => richText().includes("甲乙段") || (richText().includes("甲段") && richText().includes("乙段")));
    expect(richText()).toContain("甲段");
    expect(richText()).toContain("乙段");

    // 第一次 ⌘Z：只撤掉乙段，甲段保留
    await app.keyboard.press("mod+z");
    await app.waitUntil(() => !richText().includes("乙段"));
    expect(richText()).toContain("甲段");

    // 第二次 ⌘Z：撤掉甲段
    await app.keyboard.press("mod+z");
    await app.waitUntil(() => !richText().includes("甲段"));

    // 连续两次 ⇧⌘Z：按顺序重做回两段
    await app.keyboard.press("mod+shift+z");
    await app.waitUntil(() => richText().includes("甲段"));
    await app.keyboard.press("mod+shift+z");
    await app.waitUntil(() => richText().includes("乙段"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});