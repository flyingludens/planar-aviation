/** 本轮 UX 统一修复回归：停止快捷键 Esc、查找对称内距与正圆图标、弹窗与关于页标题/缩进/字阶统一、状态栏圆角矩形与上次保存时间。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath, writeFileAtomic } from "../data/io.js";

async function seedBookWithAi(home: string): Promise<string> {
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({
    library: libDir,
    providers: [{ id: "custom:test", name: "测试模型", baseURL: "https://fake-llm.local/v1", models: ["fake-model"], apiKey: "test-key" }],
    roles: {
      chat: { provider: "custom:test", model: "fake-model" },
      suggest: { provider: "custom:test", model: "fake-model" },
      continue: { provider: "custom:test", model: "fake-model" },
    },
  }));
  const created = await createBook(libDir, "统一版式测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(
    libDir,
    { ...first.book, nodes: [{ id: "c1", title: "第一章 起笔", level: "chapter", text: "雨落在旧城的青石板上，阿蘅收起伞。" }] },
    { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken },
  );
  return created.folder;
}

const openWrite = async (home: string, folder: string, network?: Record<string, unknown>) => {
  const app = await open("../../App.tsx", {
    width: 1280, height: 860, platform: "macos",
    storage: { "dsh.storywriting.welcomeSeen": "1" },
    modules: { os: { homedir: home } },
    ...(network === undefined ? {} : { network: network as never }),
  });
  await app.waitFor("id:shelfPage");
  await app.press("id:shelfBook-" + folder);
  await app.waitFor("id:renderedLayerView");
  return app;
};

test("停止按钮角标显示 Esc，且调查板打开时按 Esc 只中断润色不误关面板，结束后 Esc 恢复原语义", async () => {
  const home = join("/tmp", "nsh-stop-esc-" + randomUUID());
  try {
    const folder = await seedBookWithAi(home);
    const chunk = (s: string) => "data: " + JSON.stringify({ choices: [{ delta: { content: s }, finish_reason: null }] }) + "\n\n";
    const app = await openWrite(home, folder, {
      "POST https://fake-llm.local/v1/chat/completions": () => ({
        status: 200, headers: { "content-type": "text/event-stream" },
        body: chunk("半截字"), parts: [{ body: chunk("尾"), delay: 120000 }], open: true,
      }),
    });
    await app.press("id:writePolish");
    await app.waitUntil(() => app.accessibility("id:writePolish")?.label === "停止润色");
    const btnText = app.texts("id:writePolish").join("");
    expect(btnText).toContain("停止");
    expect(btnText).toContain("Esc");
    expect(btnText.includes("Tab")).toBe(false);

    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardDialog");
    await app.keyboard.press("escape");
    await app.waitUntil(() => app.accessibility("id:writePolish")?.label === "润色");
    expect(app.shows("id:boardDialog")).toBe(true);
    expect(app.shows("id:aiProposal")).toBe(false);

    await app.keyboard.press("escape");
    await app.waitUntil(() => !app.shows("id:boardDialog"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("查找按钮收起时左右内距均为 8 且无外层右死区，展开后图标钮为 28x28 正圆且内部不溢出", async () => {
  const home = join("/tmp", "nsh-find-shape-" + randomUUID());
  try {
    const folder = await seedBookWithAi(home);
    const app = await openWrite(home, folder);
    const btn = app.layout("id:writeFindOpen")!;
    const cap = app.layout("id:findCapsule")!;
    expect(btn.width).toBe(50);
    expect(cap.width).toBe(btn.width);
    const leaves: any[] = [];
    const walk = (n: any, inside: boolean) => {
      const inHere = inside || n.testID === "writeFindOpen";
      if (inHere && !n.hidden && (n.type === "text" || n.type === "image") && n.frame.width >= 3) leaves.push(n);
      for (const c of (n.children ?? [])) walk(c, inHere);
    };
    for (const r of app.layoutTree()) walk(r, false);
    const leftGap = Math.min(...leaves.map((l) => l.frame.x)) - btn.x;
    const rightGap = (btn.x + btn.width) - Math.max(...leaves.map((l) => l.frame.x + l.frame.width));
    expect(leftGap).toBeCloseTo(8, 1);
    expect(rightGap).toBeCloseTo(8, 1);

    await app.press("id:writeFindOpen");
    await app.waitUntil(() => app.layout("id:findCapsule")?.width === 236);
    const openBtn = app.layout("id:writeFindOpen")!;
    expect(openBtn.width).toBe(28);
    expect(openBtn.height).toBe(28);
    const radii = app.viewStyle("id:writeFindOpen")?.cornerRadii ?? [];
    expect(radii.length).toBe(4);
    expect(radii.every((r) => r >= 14)).toBe(true);
    const next = app.layout("id:writeFindNext")!;
    const openCap = app.layout("id:findCapsule")!;
    expect(next.x + next.width).toBeLessThanOrEqual(openCap.x + openCap.width - 1);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("导出与新建表单窗口的标题字阶/头高/左缩进与关于页完全一致，按钮等宽等高且底部无冗余留白", async () => {
  const home = join("/tmp", "nsh-unified-dlg-" + randomUUID());
  try {
    const folder = await seedBookWithAi(home);
    const app = await openWrite(home, folder);
    if (!app.shows("id:rail-about")) await app.press("id:writeRailToggle");
    await app.waitFor("id:rail-about");
    await app.press("id:rail-about");
    await app.waitFor("id:aboutDialog");

    // 基准：直接读「关于」窗口的真实标题样式、头高与左缩进
    const aboutBox = app.layout("id:aboutDialog")!;
    const aboutTitle = app.layout("id:aboutDialogTitle")!;
    const aboutSpan = app.spanStyle("id:aboutDialog >> text:关于");
    const aboutHeadH = app.layout("id:aboutDialogHeader")!.height;
    const aboutTitleLeft = aboutTitle.x - aboutBox.x;
    expect(aboutSpan.fontSize).toBe(24);
    expect(aboutSpan.lineHeight).toBe(32);
    expect(aboutSpan.fontWeight).toBe(400);
    await app.press("id:aboutDialogClose");
    await app.waitUntil(() => !app.shows("id:aboutDialog"));

    if (!app.shows("id:rail-export")) await app.press("id:writeRailToggle");
    await app.waitFor("id:rail-export");
    await app.press("id:rail-export");
    await app.waitFor("id:exportDialog");
    await app.waitUntil(() => String(app.value("id:exportNameInput")).endsWith(".md"));

    const dlg = app.layout("id:exportDialog")!;
    expect(dlg.width).toBeCloseTo(400, 1);
    expect(app.layout("id:exportDialogHeader")!.height).toBe(aboutHeadH);
    const titleSpan = app.spanStyle("id:exportDialog >> text:导出书籍");
    expect(titleSpan.fontFamily).toBe(aboutSpan.fontFamily);
    expect(titleSpan.fontSize).toBe(aboutSpan.fontSize);
    expect(titleSpan.lineHeight).toBe(aboutSpan.lineHeight);
    expect(titleSpan.fontWeight).toBe(aboutSpan.fontWeight);

    // 标题左缩进 = 字段标签左缩进 = 关于页标题左缩进（24），严格对齐
    const expTitleBox = app.layout("id:exportDialogTitle")!;
    const expTitleLeft = expTitleBox.x - dlg.x;
    expect(expTitleLeft).toBeCloseTo(aboutTitleLeft, 1);
    const labelBox = app.layout("text:保存为")!;
    expect(Math.abs((labelBox.x - dlg.x) - expTitleLeft)).toBeLessThanOrEqual(1);

    for (const label of ["保存为", "格式", "位置"]) {
      const st = app.spanStyle("text:" + label);
      expect(st.fontFamily).toBe(aboutSpan.fontFamily);
      expect(st.fontSize).toBe(13);
      expect(st.lineHeight).toBe(18);
      expect(st.fontWeight).toBe(400);
    }

    // 取消与导出完全同宽同高（56x28）
    expect(app.layout("id:exportCancel")!.width).toBe(56);
    expect(app.layout("id:exportConfirm")!.width).toBe(56);
    expect(app.layout("id:exportCancel")!.height).toBe(28);
    expect(app.layout("id:exportConfirm")!.height).toBe(28);
    expect(app.layout("id:exportBrowse")!.height).toBe(28);

    await app.waitUntil(() => {
      const d = app.layout("id:exportDialog")!;
      const b = app.layout("id:exportConfirm")!;
      const slack = d.y + d.height - (b.y + b.height);
      return slack >= 20 && slack <= 28;
    });
    await app.press("id:exportCancel");
    await app.waitUntil(() => !app.shows("id:exportDialog"));

    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardDialog");
    await app.press("id:mosaic-new");
    await app.waitFor("id:mosaicNewDialog");
    expect(app.layout("id:mosaicNewDialogHeader")!.height).toBe(aboutHeadH);
    expect(app.spanStyle("id:mosaicNewDialog >> text:新建卡牌").fontSize).toBe(24);
    expect(app.layout("id:mosaicNewCancel")!.width).toBe(56);
    expect(app.layout("id:mosaic-new-submit")!.width).toBe(56);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("状态栏模型按钮为圆角矩形且点开浮卡正常，保存时间位置明确显示上次保存时间", async () => {
  const home = join("/tmp", "nsh-status-model-save-" + randomUUID());
  try {
    const folder = await seedBookWithAi(home);
    const app = await openWrite(home, folder);
    const radii = app.viewStyle("id:statusModelButton")?.cornerRadii ?? [];
    expect(radii).toEqual([4, 4, 4, 4]);
    const savedNow = () => app.texts("id:statusSavedAt").join("");
    expect(savedNow().startsWith("上次保存 ")).toBe(true);
    expect(/上次保存 \d{2}:\d{2}/.test(savedNow())).toBe(true);

    // 再按一次「保存」落盘后仍显示明确的上次保存时间格式，且模型浮卡开关正常
    if (!app.shows("id:rail-save")) await app.press("id:writeRailToggle");
    await app.waitFor("id:rail-save");
    await app.press("id:rail-save");
    await app.waitUntil(() => /上次保存 \d{2}:\d{2}/.test(savedNow()));
    await app.press("id:statusModelButton");
    await app.waitFor("id:statusModelCard");
    await app.press("id:statusModelButton");
    await app.waitUntil(() => !app.shows("id:statusModelCard"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});