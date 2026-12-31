/** 欢迎页红楔/描边按钮、章标题字重、设置标题边距、目录分界线、上下文弹窗日间对比度。 */
import { expect, open, test } from "nsh/test";
import { APP_VERSION } from "../data/runtime.js";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, isDirectory, listDir, readTextFile, removePath } from "../data/io.js";
import { applyUiPalette } from "../components/ui-tokens";
import { settingsPanelToggleIconUri } from "./SettingsPage";

async function seedPolishBook(home: string) {
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  const created = await createBook(libDir, "界面验收书");
  const first = await readBook(libDir, created.folder);
  const nodes = [{
    id: "part", title: "第一卷 雾港", text: "卷首语。", children: [
      { id: "c1", title: "第一章 雨夜", text: "正文内容。", children: [] },
    ],
  }];
  await writeBook(libDir, { ...first.book, nodes, author: "测" } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  return created.folder;
}

async function openSettingsDialog(app: any) {
  if (!app.shows("id:rail-settings")) {
    await app.press("id:writeRailToggle");
    await app.waitFor("id:rail-settings");
  }
  await app.press("id:rail-settings");
  await app.waitFor("id:settingsPageTitle");
}

async function openContextPanel(app: any) {
  if (!app.shows("id:settingsPage")) {
    await openSettingsDialog(app);
  }
  await app.press("id:settingsNav-context");
  await app.waitFor("id:contextDialog");
}

test("欢迎页无右下角红楔，进入书架为干净描边按钮且点击进入书架", async () => {
  const home = join("/tmp", "nsh-welcome-polish-" + randomUUID());
  try {
    await seedPolishBook(home);
    const app = await open("../../App.tsx", {
      width: 1280, height: 860, platform: "macos",
      modules: { os: { homedir: home } },
    });
    await app.waitFor("id:welcomeLibrary");
    expect(app.count("id:welcomeWedge")).toBe(0);
    const libBtn = app.viewStyle("id:welcomeLibrary")!;
    expect((libBtn.borderWidths ?? [0, 0, 0, 0]).every((w) => w >= 1)).toBe(true);
    expect((libBtn.backgroundColor ?? "transparent").toLowerCase()).not.toBe("#c3272bff");
    await app.press("id:welcomeLibrary");
    await app.waitFor("id:shelfPage");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("主页面章标题字重为 400 不加粗，设置页标题距顶与左侧内距充足且与正文对齐", async () => {
  const home = join("/tmp", "nsh-head-settings-polish-" + randomUUID());
  try {
    const folder = await seedPolishBook(home);
    const app = await open("../../App.tsx", {
      width: 1280, height: 860, platform: "macos",
      storage: { "dsh.storywriting.welcomeSeen": "1" },
      modules: { os: { homedir: home } },
    });
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + folder);
    await app.waitFor("id:renderedLayerView");
    await app.press("id:writeNode-part");
    await app.waitFor("id:renderedLayerView");
    expect(app.spanStyle("id:renderedLayerView >> text:第一卷 雾港").fontWeight).toBe(400);

    await openSettingsDialog(app);
    const titleBox = app.layout("id:settingsPageTitle")!;
    const detailBox = app.layout("id:settingsLayoutDetail")!;
    const pageBox = app.layout("id:settingsPage")!;
    expect(titleBox.y - pageBox.y).toBeGreaterThanOrEqual(18);
    expect(titleBox.x - detailBox.x).toBeCloseTo(20, 0);
    // 与主界面同关系：侧栏自身不画独立右边线（无平行双线），分界线由主面板外框 settingsDetailFrame 左缘承担且紧贴侧栏右缘。
    expect(app.viewStyle("id:settingsLayoutSidebar")!.borderWidths ?? [0, 0, 0, 0]).toEqual([0, 0, 0, 0]);
    const sbBox = app.layout("id:settingsLayoutSidebar")!;
    const dfFrameBox = app.layout("id:settingsDetailFrame")!;
    expect(Math.abs(dfFrameBox.x - (sbBox.x + sbBox.width))).toBeLessThanOrEqual(1);
    expect(app.viewStyle("id:settingsDetailFrame")!.borderWidths).toEqual([1, 1, 1, 1]);
    expect(app.viewStyle("id:settingsLayoutDetail")!.cornerRadii).toEqual([16, 16, 16, 16]);
    applyUiPalette("light");
    const lightIconSvg = decodeURIComponent(settingsPanelToggleIconUri());
    expect(lightIconSvg).toContain("#373737");
    expect(lightIconSvg).toContain('stroke-width="1.6"');
    expect(lightIconSvg).toContain('viewBox="0 0 24 24"');
    expect(lightIconSvg).not.toContain('stroke="#ffffff"');
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("打开目录选择窗标题栏有底部发丝分界线且背景统一", async () => {
  const home = join("/tmp", "nsh-picker-divider-" + randomUUID());
  try {
    const folder = await seedPolishBook(home);
    const app = await open("../../App.tsx", {
      width: 1280, height: 860, platform: "macos",
      storage: { "dsh.storywriting.welcomeSeen": "1" },
      modules: { os: { homedir: home } },
    });
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + folder);
    await app.waitFor("id:renderedLayerView");
    if (!app.shows("id:rail-open")) {
      await app.press("id:writeRailToggle");
      await app.waitFor("id:rail-open");
    }
    await app.press("id:rail-open");
    await app.waitFor("id:filePickerDialog");
    const headerBorders = app.viewStyle("id:filePickerDialogHeader")!.borderWidths ?? [];
    expect(headerBorders[2] ?? 0).toBeGreaterThan(0);
    expect((app.viewStyle("id:filePickerDialogHeader")!.borderColors ?? [])[2]).toBeTruthy();
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("上下文弹窗日间：内卡不透明白底、标题深墨高对比；深色保持深底白字", async () => {
  const home = join("/tmp", "nsh-context-contrast-" + randomUUID());
  try {
    const folder = await seedPolishBook(home);
    const app = await open("../../App.tsx", {
      width: 1280, height: 860, platform: "macos",
      storage: { "dsh.storywriting.welcomeSeen": "1" },
      modules: { os: { homedir: home } },
    });
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + folder);
    await app.waitFor("id:renderedLayerView");

    await openContextPanel(app);
    await app.waitFor("id:contextDetailCard");
    expect(String(app.viewStyle("id:contextDetailCard")!.backgroundColor ?? "").toLowerCase()).not.toBe("#ffffffff");
    await app.press("id:settingsLayoutClose");
    await app.waitUntil(() => !app.shows("id:settingsLayoutClose"));

    await openSettingsDialog(app);
    await app.press("id:settingsNav-general");
    await app.waitFor("id:appearanceModeLight");
    await app.press("id:appearanceModeLight");
    await app.waitUntil(() => app.viewStyle("id:app")?.backgroundColor?.toLowerCase() === "#fafafaff");
    await app.press("id:settingsLayoutClose");
    await app.waitUntil(() => !app.shows("id:settingsLayoutClose"));

    await openContextPanel(app);
    await app.waitFor("id:contextDetailCard");
    const cardBg = String(app.viewStyle("id:contextDetailCard")!.backgroundColor ?? "").toLowerCase();
    const titleColor = app.spanStyle("id:contextDetailHeader >> text:系统提示词").color.toLowerCase();
    expect(cardBg).toBe("#ffffffff");
    expect(titleColor).toBe("#1a1718ff");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("夜间模式不沾染日间彩色边框与玻璃环：三处保留原生深色边框、无渐变环节点、卡片悬停无渐变底", async () => {
  const home = join("/tmp", "nsh-dark-isolation-" + randomUUID());
  try {
    const folder = await seedPolishBook(home);
    const app = await open("../../App.tsx", {
      width: 1280, height: 860, platform: "macos",
      storage: { "dsh.storywriting.welcomeSeen": "1", "dsh.storywriting.appearance": "dark" },
      modules: { os: { homedir: home } },
    });
    await app.waitFor("id:shelfPage");
    await app.waitFor("id:shelf-card");
    await app.hover("id:shelf-card");
    const hoverShelfBg = String(app.viewStyle("id:shelf-card")!.backgroundColor ?? "");
    expect(hoverShelfBg.toLowerCase()).not.toBe("transparent");
    expect(hoverShelfBg.length).toBeGreaterThan(0);
    await app.hover("text:新建一本书");
    await app.press("id:shelfBook-" + folder);
    await app.waitFor("id:renderedLayerView");
    if (!app.shows("id:aiDock")) { try { await app.press("id:writeChatOpen"); } catch {} }
    await app.waitFor("id:aiDock");

    // 主面板原生外框在夜间为 1px 非透明深色边线，无渐变环。
    const wf = app.viewStyle("id:writeMainFrame")!;
    expect(wf.borderWidths).toEqual([1, 1, 1, 1]);
    expect(wf.borderColors!.every((c) => !c.endsWith("00"))).toBe(true);
    expect(app.count("id:writeMainGradRing")).toBe(0);

    // 会话框夜间原生 borderColor 非透明，无渐变环。
    const dock = app.viewStyle("id:aiDock")!;
    expect(dock.borderWidths).toEqual([1, 1, 1, 1]);
    expect(dock.borderColors!.every((c) => !c.endsWith("00"))).toBe(true);
    expect(String(dock.backgroundColor ?? "").toLowerCase()).toBe("#000000ff");
    expect(app.count("id:aiDockGradRing")).toBe(0);

    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardDialog");
    const bd = app.viewStyle("id:boardDialog")!;
    expect(bd.borderWidths).toEqual([1, 1, 1, 1]);
    expect(bd.borderColors!.every((c) => !c.endsWith("00"))).toBe(true);
    expect(String(bd.backgroundColor ?? "").toLowerCase()).toBe("#000000ff");
    expect(dock.borderColors![0]).toBe(wf.borderColors![0]);
    expect(bd.borderColors![0]).toBe(wf.borderColors![0]);
    expect(app.count("id:boardDialogGradRing")).toBe(0);

  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});


test("独立弹窗（导出书籍）外框：深色保留清晰内缩圆角边框，日间不叠内框避免双圈", async () => {
  const home = join("/tmp", "nsh-dialog-border-" + randomUUID());
  try {
    const folder = await seedPolishBook(home);
    const app = await open("../../App.tsx", {
      width: 1280, height: 860, platform: "macos",
      storage: { "dsh.storywriting.welcomeSeen": "1", "dsh.storywriting.appearance": "dark" },
      modules: { os: { homedir: home } },
    });
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + folder);
    await app.waitFor("id:renderedLayerView");
    if (!app.shows("id:rail-export")) {
      await app.press("id:writeRailToggle");
      await app.waitFor("id:rail-export");
    }
    await app.press("id:rail-export");
    await app.waitFor("id:exportDialog");
    const darkOuterBox = app.layout("id:exportDialog")!;
    const darkFrameBox = app.layout("id:exportDialogWindowBorder")!;
    expect(darkFrameBox.x - darkOuterBox.x).toBeCloseTo(2, 3);
    expect(darkFrameBox.y - darkOuterBox.y).toBeCloseTo(2, 3);
    expect(darkFrameBox.width).toBeCloseTo(darkOuterBox.width - 4, 3);
    expect(darkFrameBox.height).toBeCloseTo(darkOuterBox.height - 4, 3);
    const darkFrame = app.viewStyle("id:exportDialogWindowBorder")!;
    expect(darkFrame.borderWidths).toEqual([1, 1, 1, 1]);
    expect(darkFrame.borderColors!.every((c) => !c.endsWith("00"))).toBe(true);
    expect(darkFrame.cornerRadii).toEqual([10, 10, 10, 10]);
    await app.press("id:exportCancel");
    await app.waitUntil(() => !app.shows("id:exportDialog"));

    await openSettingsDialog(app);
    await app.press("id:settingsNav-general");
    await app.waitFor("id:appearanceModeLight");
    await app.press("id:appearanceModeLight");
    await app.waitUntil(() => app.viewStyle("id:app")?.backgroundColor?.toLowerCase() === "#fafafaff");
    await app.press("id:settingsLayoutClose");
    await app.waitUntil(() => !app.shows("id:settingsLayoutClose"));

    if (!app.shows("id:rail-export")) await app.press("id:writeRailToggle");
    await app.press("id:rail-export");
    await app.waitFor("id:exportDialog");
    // 日间原生窗口自带沿圆角的单条细框线，内框覆盖层线宽必须为 0，防止双圈边。
    const lightFrame = app.viewStyle("id:exportDialogWindowBorder")!;
    for (const w of lightFrame.borderWidths ?? [0, 0, 0, 0]) expect(w).toBe(0);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("文字颜色深浅自适应：关于页四行文字在深色为浅色高对比、切日间后为深墨色高对比（非冻结白字）", async () => {
  const maxChannel = (color: string): number => {
    const c = String(color || "").trim();
    if (c.startsWith("#")) {
      const hex = c.length === 4 ? c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c.slice(1, 7);
      return Math.max(parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16));
    }
    const nums = c.match(/[0-9.]+/g) ?? [];
    return nums.length >= 3 ? Math.max(Number(nums[0]), Number(nums[1]), Number(nums[2])) : 0;
  };
  const selectors = [
    "id:aboutDialog >> text:Planar Aviation",
    "id:aboutDialog >> text:版本 " + APP_VERSION,
    "id:aboutDialog >> text:MIT + NO CLAUDE（MITNC-1.0）",
    "id:aboutDialog >> text:© " + new Date().getFullYear() + " flyingludens",
  ];
  const home = join("/tmp", "nsh-about-contrast-" + randomUUID());
  try {
    const folder = await seedPolishBook(home);
    const app = await open("../../App.tsx", {
      width: 1280, height: 860, platform: "macos",
      storage: { "dsh.storywriting.welcomeSeen": "1", "dsh.storywriting.appearance": "dark" },
      modules: { os: { homedir: home } },
    });
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + folder);
    await app.waitFor("id:renderedLayerView");
    if (!app.shows("id:rail-about")) await app.press("id:writeRailToggle");
    await app.press("id:rail-about");
    await app.waitFor("id:aboutDialog");
    for (const sel of selectors) {
      const col = app.spanStyle(sel).color;
      expect({ sel, color: col, ok: maxChannel(col) >= 200 }).toEqual({ sel, color: col, ok: true });
    }
    await app.press("id:aboutDialogClose");
    await app.waitUntil(() => !app.shows("id:aboutDialog"));

    await openSettingsDialog(app);
    await app.press("id:settingsNav-general");
    await app.waitFor("id:appearanceModeLight");
    await app.press("id:appearanceModeLight");
    await app.waitUntil(() => app.viewStyle("id:app")?.backgroundColor?.toLowerCase() === "#fafafaff");
    await app.press("id:settingsLayoutClose");
    await app.waitUntil(() => !app.shows("id:settingsLayoutClose"));

    if (!app.shows("id:rail-about")) await app.press("id:writeRailToggle");
    await app.press("id:rail-about");
    await app.waitFor("id:aboutDialog");
    for (const sel of selectors) {
      const col = app.spanStyle(sel).color;
      expect({ sel, color: col, ok: maxChannel(col) <= 80 }).toEqual({ sel, color: col, ok: true });
    }
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

