/**
 * 交互状态与样式复原测试（正式回归用例）。
 * 用 app.viewStyle 读渲染后的计算样式（含父链乘算后的 effectiveOpacity）、
 * app.accessibility 读真实无障碍选中态、app.layout 读实际几何，
 * 守住四类约束：悬停变色与移出恢复、选中态随面板开合切换、弹窗/抽屉进出互斥、拍立得画廊卡尺寸与悬停菜单。
 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook, writeMosaic } from "../data/store.js";
import { ensureDir, readTextFile, removePath, writeFileAtomic } from "../data/io.js";

const HOVER_HEX = "#2b2b2dff";
const SELECTED_HEX = "#3f3f40ff";
const SELECTED_HOVER_HEX = "#4a4a4cff";
const DANGER_HOVER_HEX = "#fe7676ff";
const DANGER_MENU_HOVER_HEX = "#ff6b6bff";
// 组件库 FdButton 的状态层令牌：text 悬停叠 fd-state-hover，filled 悬停叠主题色 8%。
const FD_TEXT_HOVER = "#ffffff14";
const FD_FILLED_HOVER = "#c8383cff";
const BOOKMARK_ITEMS_HEX = "#66533cff";
const BOOKMARK_CAST_HEX = "#465365ff";
const BOOKMARK_ACTIVE_HEX = "#c3272bff";

const isTransparent = (color: unknown): boolean =>
  color === undefined || color === null || color === "" || color === "transparent" || color === "#00000000";

async function seedWorkspace(home: string): Promise<{ libDir: string; folder: string; mosaicFile: string }> {
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(join(home, ".dsh", "storywriting"));
  await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({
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
  const firstBook = await createBook(libDir, "雨夜旧城");
  const firstData = await readBook(libDir, firstBook.folder);
  await writeBook(libDir, {
    ...firstData.book,
    nodes: [
      { id: "v1", title: "第一卷", level: "volume", children: [
        { id: "c1", title: "第一章 起笔", level: "chapter", text: "雨落在旧城的青石板上。", children: [] },
        { id: "c2", title: "第二章 暗线", level: "chapter", text: "灯影晃了一下。", children: [] },
      ] },
    ],
  }, { expectedToken: firstData.token, folder: firstBook.folder, expectedBoardToken: firstData.boardToken });
  await writeMosaic(libDir, {
    mosaic: {
      entities: [{ id: "e1", kind: "character", name: "林渡", role: "修表匠", summary: "雨夜来客" }],
      edges: [],
    },
    folder: firstBook.folder,
  });
  await createBook(libDir, "白塔来信");
  return {
    libDir,
    folder: firstBook.folder,
    mosaicFile: join(libDir, firstBook.folder, "mosaic.json"),
  };
}

async function openApp(home: string): Promise<any> {
  return open("../../App.tsx", {
    width: 1280,
    height: 860,
    platform: "macos",
    storage: { "dsh.storywriting.welcomeSeen": "1" },
    modules: { os: { homedir: home } },
  });
}

async function enterWrite(app: any, folder: string): Promise<void> {
  await app.waitFor("id:shelfPage");
  await app.waitFor(`id:shelfBook-${folder}`);
  await app.press(`id:shelfBook-${folder}`);
  await app.waitFor("id:writePage");
  await app.waitFor("id:writeEditor");
  await app.wait(200);
}

/** 验证某按钮：不在其上时底色透明 → 悬停 260ms（大于 150ms 过渡）变为 #2b2b2d → 移开后恢复透明。 */
async function expectHoverCycle(app: any, id: string, awaySelector: string, hoverHex: string = HOVER_HEX): Promise<void> {
  await app.hover(awaySelector);
  await app.wait(260);
  expect(isTransparent(app.viewStyle(`id:${id}`).backgroundColor)).toBe(true);

  await app.hover(`id:${id}`);
  await app.wait(260);
  expect(app.viewStyle(`id:${id}`).backgroundColor).toBe(hoverHex);

  await app.hover(awaySelector);
  await app.wait(260);
  expect(isTransparent(app.viewStyle(`id:${id}`).backgroundColor)).toBe(true);
}

test("顶栏按钮：常态透明、悬停 #2b2b2d、移出恢复；设置钮进入设置页、目录抽屉开合驱动选中色 #3f3f40", async () => {
  const home = join("/tmp", `nsh-ix-top-${randomUUID()}`);
  try {
    const seeded = await seedWorkspace(home);
    const app = await openApp(home);
    await enterWrite(app, seeded.folder);

    for (const id of ["writeRailToggle", "writeNotesOpen", "writeAnswersOpen"]) {
      await expectHoverCycle(app, id, "id:writeTitleRow");
    }

    // 调查板按钮：主题色虚线框 + 四角十字标记（截图里的 Plus 框样式），底色为浅主题色，悬停加深。
    const BOARD_BASE = "#c3272b24";
    const BOARD_STRONG = "#c3272b38";
    await app.hover("id:writeTitleRow");
    await app.wait(260);
    expect(app.viewStyle("id:writeBoardOpen").backgroundColor).toBe(BOARD_BASE);
    const boardStyle = app.viewStyle("id:writeBoardOpen");
    expect(boardStyle.borderWidths).toEqual([1, 1, 1, 1]);
    expect(boardStyle.borderColors).toEqual(["#c3272bff", "#c3272bff", "#c3272bff", "#c3272bff"]);
    // 紧凑布局：外框紧贴 12/18 文字，只比行高多 3px 上下留白；和参考图的 Plus 框一样是细窄描边标签。
    expect(app.layout("id:writeBoardOpen")!.height).toBe(24);
    expect(app.layout("id:writeBoardOpen")!.width).toBe(38);
    expect(app.layout("id:writeBoardOpen")!.height).toBeLessThan(app.layout("id:writeNotesOpen")!.height);
    await app.hover("id:writeBoardOpen");
    await app.wait(260);
    expect(app.viewStyle("id:writeBoardOpen").backgroundColor).toBe(BOARD_STRONG);
    await app.hover("id:writeTitleRow");
    await app.wait(260);
    expect(app.viewStyle("id:writeBoardOpen").backgroundColor).toBe(BOARD_BASE);
    // 顶栏只保留设置入口：模型配置收进设置页左侧分栏，右上角不再有单独的模型配置钮。
    expect(app.shows("id:writeModelsOpen")).toBe(false);

    // 设置钮打开独立设置窗口，主窗口写作页保持不动；关闭设置窗口后主窗口照旧。
    await app.press("id:rail-settings");
    await app.waitFor("id:settingsPage");
    await app.waitFor("id:generalSettingsPanel");
    expect(app.windowIds()).toEqual(["main", "settings"]);
    expect(app.shows("id:writePage")).toBe(true);
    await app.press("id:settingsLayoutClose");
    await app.waitUntil(() => !app.windowIds().includes("settings"));
    expect(app.shows("id:settingsPage")).toBe(false);
    expect(app.shows("id:writePage")).toBe(true);

    // 经典 Electron 侧栏默认展开；侧栏头部折叠钮收起后主内容区拉满，主标题栏左侧出现展开钮。
    await app.waitFor("id:railDrawerBody");
    await app.waitFor("id:writeSidebar");
    const expandedMainW = app.layout("id:writeMainColumn")!.width;
    expect(app.layout("id:writeSidebar")!.width).toBe(267);
    expect(app.viewStyle("id:writeMainColumn")!.cornerRadii).toEqual([16, 0, 0, 16]);
    await app.press("id:writeRailToggle");
    await app.waitUntil(() => !app.shows("id:railDrawerBody"));
    expect(app.shows("id:writeSidebar")).toBe(false);
    expect(app.accessibility("id:writeRailToggle")!.name).toBe("展开侧边栏");
    expect(app.layout("id:writeMainColumn")!.width).toBe(1280);
    await app.press("id:writeRailToggle");
    await app.waitFor("id:railDrawerBody");
    expect(app.shows("id:writeSidebar")).toBe(true);
    expect(app.layout("id:writeMainColumn")!.width).toBe(expandedMainW);

    // 目录树：当前章 c1 底色为 #3f3f40，悬停行尾浮现重命名/删除钮；切到 c2 后当前章底色与行尾操作随之迁移。
    await app.waitFor("id:writeNodeRow-c1");
    await app.waitFor("id:writeNodeRow-c2");
    expect(app.viewStyle("id:writeNodeRow-c1").backgroundColor).toBe(SELECTED_HEX);
    // 选中的行没有悬停时不显示操作按钮。
    expect(app.shows("id:writeRenameNode-c1")).toBe(false);
    // 目录行使用列表组件：统一行高，折叠钮为无边框大图标。
    expect(app.layout("id:writeNodeRow-c1")!.height).toBe(36);
    // 不同层级有不同的行宽：每深一级左缘右移 12px，行外框相应变窄 12px。
    expect(app.layout("id:writeNodeRow-c1")!.x - app.layout("id:writeNodeRow-v1")!.x).toBe(12);
    expect(app.layout("id:writeNodeRow-v1")!.width - app.layout("id:writeNodeRow-c1")!.width).toBe(12);
    expect(app.layout("id:railCaret-v1")!.width).toBe(26);
    expect(app.layout("id:railCaret-v1")!.height).toBe(26);
    expect(app.viewStyle("id:railCaret-v1")!.backgroundColor).toBeUndefined();
    // 书目根节点最高，目录层级字号递减，且折叠图标随字号缩放。
    expect(app.spanStyle("id:writeSidebarName >> text:雨夜旧城").fontSize).toBe(32);
    expect(app.spanStyle("id:writeNode-v1 >> text:第一卷").fontSize).toBe(16);
    expect(app.spanStyle("id:writeNode-v1 >> text:第一卷").lineHeight).toBe(24);
    expect(app.spanStyle("id:writeNode-c1 >> text:第一章 起笔").fontSize).toBe(13);
    expect(app.layout("id:railCaretIcon-v1")!.width).toBe(17);
    expect(app.layout("id:railCaretIcon-v1")!.height).toBe(17);
    await app.hover("id:writeNodeRow-c1");
    await app.wait(120);
    expect(app.shows("id:writeRenameNode-c1")).toBe(true);
    expect(app.shows("id:writeRemoveNode-c1")).toBe(true);
    expect(app.shows("id:writeRenameNode-c2")).toBe(false);

    await app.press("id:writeNodeRow-c2");
    await app.wait(200);
    expect(app.viewStyle("id:writeNodeRow-c2").backgroundColor).toBe(SELECTED_HEX);
    expect(app.viewStyle("id:writeNodeRow-c1").backgroundColor).not.toBe(SELECTED_HEX);
    // 切章后：底部状态栏跟随章节名；左侧栏仍展开时主标题不显示书名，衬线书名保留在左栏。
    expect(app.shows("id:writeBookTitle")).toBe(false);
    expect(app.texts("id:statusBookName")).toEqual(["雨夜旧城"]);
    expect(app.texts("id:statusNodePath")).toEqual(["1.2"]);
    // 字数与保存时间之间也要有分隔点。
    const statusTexts = app.texts();
    const wordCountAt = statusTexts.indexOf("7 字");
    expect(wordCountAt).toBeGreaterThan(0);
    expect(statusTexts[wordCountAt - 1]).toBe("·");
    expect(statusTexts[wordCountAt + 1]).toBe("·");
    expect(app.texts("id:writeSidebarName")).toEqual(["雨夜旧城"]);
    await app.hover("id:writeNodeRow-c2");
    await app.wait(120);
    expect(app.shows("id:writeRenameNode-c2")).toBe(true);

    // 侧栏头部折叠钮收起侧栏，主标题栏的展开钮随即可用。
    await app.press("id:writeRailToggle");
    await app.waitUntil(() => !app.shows("id:railDrawerBody"));
    expect(app.shows("id:writeSidebar")).toBe(false);
    expect(app.accessibility("id:writeRailToggle")!.name).toBe("展开侧边栏");
    // 左侧栏折叠后主标题显示当前章节层级路径；当前小节标题单独完整显示。
    await app.waitFor("id:writeBookTitle");
    expect(app.texts("id:writePathLevel-0")).toEqual(["第一卷"]);
    expect(app.texts("id:writePathCurrent")).toEqual(["第二章 暗线"]);
    const currentTitleStyle = app.spanStyle("id:writeBookTitle >> text:第二章 暗线");
    const ancestorTitleStyle = app.spanStyle("id:writeBookTitle >> text:第一卷");
    expect(currentTitleStyle.fontSize).toBe(16);
    expect(currentTitleStyle.lineHeight).toBe(24);
    expect(currentTitleStyle.fontWeight).toBe(400);
    expect(ancestorTitleStyle.fontSize).toBe(16);
    expect(ancestorTitleStyle.lineHeight).toBe(24);
    await app.press("id:writeRailToggle");
    await app.waitUntil(() => !app.shows("id:writeBookTitle"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("对齐方式胶囊：收起只显示当前图标，点击横向展开 segmented，选后立即应用到编辑器，失焦延时收回", async () => {
  const home = join("/tmp", `nsh-align-${randomUUID()}`);
  try {
    const seeded = await seedWorkspace(home);
    const app = await openApp(home);
    await enterWrite(app, seeded.folder);

    expect(app.layout("id:alignControl")!.width).toBe(28);
    expect(app.layout("id:alignControl")!.height).toBe(28);
    await app.press("id:align-left");
    await app.waitUntil(() => app.layout("id:alignControl")?.width === 165);
    expect(app.shows("id:align-center")).toBe(true);
    // 鼠标停在展开区内时不计闲置时间，长时间停留也不会收起。
    await app.hover("id:alignControl");
    await app.wait(1900);
    expect(app.layout("id:alignControl")!.width).toBe(165);
    expect(app.shows("id:align-center")).toBe(true);
    expect(app.shows("id:align-right")).toBe(true);
    expect(app.shows("id:align-justify")).toBe(true);
    await app.press("id:align-center");
    await app.waitUntil(() => app.accessibility("id:align-center")?.selected === true);
    expect(app.accessibility("id:align-center")!.selected).toBe(true);
    expect(app.accessibility("id:align-left")!.selected).toBe(false);
    await app.waitUntil(() => app.layout("id:alignControl")?.width === 152);
    expect(app.texts("id:alignControl")).toContain("居中");
    // 选中项常驻灰底；鼠标悬停时再提亮一档，移开后回到常驻灰底。
    await app.hover("id:writeTitleRow");
    await app.wait(260);
    expect(app.viewStyle("id:align-center")!.backgroundColor).toBe(SELECTED_HEX);
    await app.hover("id:align-center");
    await app.wait(260);
    expect(app.viewStyle("id:align-center")!.backgroundColor).toBe(SELECTED_HOVER_HEX);
    await app.hover("id:writeTitleRow");
    await app.wait(260);
    expect(app.viewStyle("id:align-center")!.backgroundColor).toBe(SELECTED_HEX);
    // 再次点击当前已选中的「居中」：主动折叠回单胶囊。
    await app.press("id:align-center");
    await app.waitUntil(() => app.layout("id:alignControl")?.width === 28 && app.shows("id:align-center"));
    expect(app.shows("id:align-center")).toBe(true);
    expect(app.accessibility("id:align-center")!.selected).toBe(true);
    // 重新展开后，焦点移到查找框，失焦延时后自动收回。
    await app.press("id:align-center");
    await app.waitUntil(() => app.layout("id:alignControl")?.width === 152);
    await app.press("id:writeFindOpen");
    await app.waitFor("id:writeFindInput");
    await app.waitUntil(() => app.layout("id:alignControl")?.width === 28 && app.shows("id:align-center"));
    expect(app.shows("id:align-center")).toBe(true);
    expect(app.accessibility("id:align-center")!.selected).toBe(true);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("内容区宽度拖拽：悬停边缘显示发丝线，拖动实时调整版心宽度并同步版式设置", async () => {
  const home = join("/tmp", `nsh-content-width-${randomUUID()}`);
  try {
    const seeded = await seedWorkspace(home);
    const app = await openApp(home);
    await enterWrite(app, seeded.folder);

    expect(app.layout("id:chapterDesk")!.width).toBe(760);
    expect(app.layout("id:contentWidthLine-right")!.height).toBe(80);
    expect(app.viewStyle("id:contentWidthLine-right")!.effectiveOpacity).toBe(0);
    await app.hover("id:contentWidthHandle-right");
    await app.wait(160);
    expect(app.viewStyle("id:contentWidthLine-right")!.effectiveOpacity).toBe(1);
    await app.hover("id:writeTitleRow");
    await app.wait(160);
    expect(app.viewStyle("id:contentWidthLine-right")!.effectiveOpacity).toBe(0);

    await app.dragAndHold("id:contentWidthHandle-right", { x: 100, y: 0 });
    await app.wait(60);
    expect(app.layout("id:chapterDesk")!.width).toBe(960);
    expect(app.viewStyle("id:contentWidthLine-right")!.effectiveOpacity).toBe(1);
    await app.drop();
    await app.waitUntil(() => String(app.storage()["dsh.storywriting.typography"] ?? "").includes('"width":960'));
    expect(app.layout("id:chapterDesk")!.width).toBe(960);

    // 连续第二次拖拽同一侧：位移不能累计上一次的残留值。
    await app.dragAndHold("id:contentWidthHandle-right", { x: 20, y: 0 });
    await app.wait(80);
    expect(app.layout("id:chapterDesk")!.width).toBe(1000);
    await app.drop();
    await app.waitUntil(() => String(app.storage()["dsh.storywriting.typography"] ?? "").includes('"width":1000'));

    // 改拖左侧后再切回右侧：左右手柄各自使用独立的位移基准。
    await app.dragAndHold("id:contentWidthHandle-left", { x: 10, y: 0 });
    await app.wait(80);
    expect(app.layout("id:chapterDesk")!.width).toBe(980);
    await app.drop();
    await app.waitUntil(() => String(app.storage()["dsh.storywriting.typography"] ?? "").includes('"width":980'));
    await app.dragAndHold("id:contentWidthHandle-right", { x: 10, y: 0 });
    await app.wait(80);
    expect(app.layout("id:chapterDesk")!.width).toBe(1000);
    await app.drop();
    await app.waitUntil(() => String(app.storage()["dsh.storywriting.typography"] ?? "").includes('"width":1000'));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("文字大小与段落间距胶囊：复用设置固定档位，选中立即生效并同步版式，再次点击收起", async () => {
  const home = join("/tmp", `nsh-type-caps-${randomUUID()}`);
  try {
    const seeded = await seedWorkspace(home);
    const app = await openApp(home);
    await enterWrite(app, seeded.folder);

    expect(app.layout("id:fontSizeControl")!.width).toBe(28);
    expect(app.layout("id:paragraphSpacingControl")!.width).toBe(28);
    await app.press("id:fontSize-16");
    await app.waitUntil(() => app.layout("id:fontSizeControl")?.width === 152);
    await app.press("id:fontSize-18");
    await app.waitUntil(() => app.layout("id:fontSizeControl")?.width === 139);
    await app.waitUntil(() => String(app.storage()["dsh.storywriting.typography"] ?? "").includes('"fontSize":18'));
    await app.press("id:fontSize-18");
    await app.waitUntil(() => app.layout("id:fontSizeControl")?.width === 28 && app.shows("id:fontSize-18"));
    expect(app.accessibility("id:fontSize-18")!.name).toBe("文字大小：大");

    await app.press("id:lineHeight-1.9");
    await app.waitUntil(() => app.layout("id:paragraphSpacingControl")?.width === 126);
    await app.press("id:lineHeight-2.1");
    await app.waitUntil(() => app.layout("id:paragraphSpacingControl")?.width === 113);
    await app.waitUntil(() => String(app.storage()["dsh.storywriting.typography"] ?? "").includes('"lineHeight":2.1'));
    await app.press("id:lineHeight-2.1");
    await app.waitUntil(() => app.layout("id:paragraphSpacingControl")?.width === 28 && app.shows("id:lineHeight-2.1"));
    expect(app.accessibility("id:lineHeight-2.1")!.name).toBe("段落间距：松");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("可展开胶囊互斥：打开对齐/字号/段距/查找中的任一个，其他展开项立即收起", async () => {
  const home = join("/tmp", `nsh-expand-exclusive-${randomUUID()}`);
  try {
    const seeded = await seedWorkspace(home);
    const app = await openApp(home);
    await enterWrite(app, seeded.folder);

    await app.press("id:align-left");
    await app.waitUntil(() => app.layout("id:alignControl")?.width === 165);
    await app.press("id:fontSize-16");
    await app.waitUntil(() => app.layout("id:fontSizeControl")?.width === 152 && app.layout("id:alignControl")?.width === 28);
    await app.press("id:writeFindOpen");
    await app.waitFor("id:writeFindInput");
    await app.waitUntil(() => app.layout("id:findCapsule")?.width === 232 && app.layout("id:fontSizeControl")?.width === 28);
    await app.press("id:lineHeight-1.9");
    await app.waitUntil(() => app.layout("id:paragraphSpacingControl")?.width === 126 && app.layout("id:findCapsule")?.width === 60 && !app.shows("id:writeFindInput"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("编辑器头部 4 控件：查找/润色/问答/历史悬停反馈，问答展开时呈选中态、dock 开合正确", async () => {
  const home = join("/tmp", `nsh-ix-head-${randomUUID()}`);
  try {
    const seeded = await seedWorkspace(home);
    const app = await openApp(home);
    await enterWrite(app, seeded.folder);

    for (const id of ["writeFindOpen", "writePolish", "writeChatOpen", "writeAnswersOpen"]) {
      await expectHoverCycle(app, id, "id:writeTitleRow");
    }

    // 带快捷键按钮统一 8px 横内距 + 6px 内容间距并左对齐；宽度由各自内容自然决定。
    expect(app.layout("id:findCapsule").width).toBeCloseTo(60, 1);
    expect(app.layout("id:writePolish").width).toBeCloseTo(68, 1);
    // 问答默认快捷键为原生端可用的 ⌘J（2 字符键帽），按钮宽随内容自然变为 62（锚点跟随）。
    expect(app.layout("id:writeChatOpen").width).toBeCloseTo(62, 1);
    expect(app.layout("id:writeAnswersOpen").width).toBeCloseTo(28, 1);
    expect(app.layout("id:findCapsule").height).toBe(28);
    expect(app.layout("id:writeFindOpen").width).toBe(56);
    expect(app.layout("id:writeFindOpen").height).toBe(28);
    expect(app.layout("id:writePolish").height).toBe(28);
    expect(app.layout("id:writeAnswersOpen").height).toBe(28);
    // 胶囊按钮悬停显示功能提示。
    await app.hover("id:writePolish");
    await app.wait(360);
    expect(app.texts()).toContain("润色（Tab）");
    await app.hover("id:writeTitleRow");
    const mainBox = app.layout("id:writeMainColumn")!;
    const groupBox = app.layout("id:writeActionGroup")!;
    expect(Math.abs((groupBox.x + groupBox.width / 2) - (mainBox.x + mainBox.width / 2))).toBeLessThan(1);
    const historyToggle = app.layout("id:writeAnswersOpen")!;
    expect(historyToggle.x + historyToggle.width).toBeCloseTo(mainBox.x + mainBox.width - 12, 1);

    await app.press("id:writeChatOpen");
    await app.waitFor("id:aiInput");
    await app.hover("id:writeTitleRow");
    await app.wait(260);
    expect(app.viewStyle("id:writeChatOpen").backgroundColor).toBe(SELECTED_HEX);
    expect(app.accessibility("id:writeChatOpen").selected).toBe(true);
    expect(app.shows("id:dockHairline")).toBe(false);

    await app.press("id:writeChatOpen");
    await app.waitUntil(() => !app.shows("id:aiInput"));
    await app.hover("id:writeTitleRow");
    await app.wait(260);
    expect(isTransparent(app.viewStyle("id:writeChatOpen").backgroundColor)).toBe(true);
    expect(app.shows("id:dockHairline")).toBe(true);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("目录抽屉工具钮与通用弹窗：工具钮悬停变色；检查更新/关于弹窗进出互斥且底部按钮带悬停态", async () => {
  const home = join("/tmp", `nsh-ix-rail-${randomUUID()}`);
  try {
    const seeded = await seedWorkspace(home);
    const app = await openApp(home);
    await enterWrite(app, seeded.folder);

    await app.waitFor("id:railDrawerBody");

    for (const id of ["rail-shelf", "rail-update", "rail-about"]) { // 锚点跟随：上下文已移入设置分页，不再在侧栏工具列表
      // 与设置侧栏同一套 FdSidebar 导航项：悬停叠底用主题 fd-state-hover。
      await expectHoverCycle(app, id, "id:railDrawerBody", FD_TEXT_HOVER);
    }

    // 检查更新：弹窗出现，常驻侧栏保持展开；底部「关闭」文字钮悬停变 #2b2b2d，点击关闭弹窗。
    await app.press("id:rail-update");
    await app.waitFor("id:updateDialog");
    expect(app.shows("id:railDrawerBody")).toBe(true);
    await app.hover("id:updateClose");
    await app.wait(260);
    expect(app.viewStyle("id:updateClose").backgroundColor).toBe(FD_TEXT_HOVER);
    await app.press("id:updateClose");
    await app.waitUntil(() => !app.shows("id:updateDialog"));

    // 关于：从目录进入，仅保留右上角关闭钮。
    await app.press("id:rail-about");
    await app.waitFor("id:aboutDialog");
    expect(app.shows("id:railDrawerBody")).toBe(true);
    expect(app.shows("id:aboutClose")).toBe(false);
    await app.press("id:aboutDialogClose");
    await app.waitUntil(() => !app.shows("id:aboutDialog"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("书架两步菜单：三点展开后菜单项悬停反馈、重命名预填与取消、删除确认危险钮悬停与取消", async () => {
  const home = join("/tmp", `nsh-ix-shelf-${randomUUID()}`);
  try {
    const seeded = await seedWorkspace(home);
    const app = await openApp(home);
    await app.waitFor("id:shelfPage");
    await app.waitFor(`id:shelfBook-${seeded.folder}`);

    // 重命名走「卡上 ⋯ → 重命名」两步菜单，不在主卡面常驻。
    expect(app.shows("id:shelfRenameInput")).toBe(false);
    await app.hover(`id:shelfBook-${seeded.folder}`);
    await app.wait(120);
    await app.press(`id:shelfMenu-${seeded.folder}`);
    await app.waitFor(`id:shelfRename-${seeded.folder}`);
    await app.hover(`id:shelfRename-${seeded.folder}`);
    await app.wait(260);
    expect(app.viewStyle(`id:shelfRename-${seeded.folder}`).backgroundColor).toBe(HOVER_HEX);

    await app.press(`id:shelfRename-${seeded.folder}`);
    await app.waitFor("id:shelfRenameInput");
    expect(app.value("id:shelfRenameInput")).toBe("雨夜旧城");
    await app.hover("id:shelfRenameCancel");
    await app.wait(260);
    expect(app.viewStyle("id:shelfRenameCancel").backgroundColor).toBe(FD_TEXT_HOVER);
    await app.press("id:shelfRenameCancel");
    await app.waitUntil(() => !app.shows("id:shelfRenameInput"));

    // 删除走「⋯ → 删除」：危险菜单项悬停红底，确认弹窗危险钮悬停亮红，取消后书卡仍在。
    await app.press(`id:shelfMenu-${seeded.folder}`);
    await app.waitFor(`id:shelfDelete-${seeded.folder}`);
    await app.hover(`id:shelfDelete-${seeded.folder}`);
    await app.wait(260);
    expect(app.viewStyle(`id:shelfDelete-${seeded.folder}`).backgroundColor).toBe(DANGER_MENU_HOVER_HEX);

    await app.press(`id:shelfDelete-${seeded.folder}`);
    await app.waitFor("id:deleteBookDialog");
    await app.hover("id:deleteBookDialogConfirm");
    await app.wait(260);
    expect(app.viewStyle("id:deleteBookDialogConfirm").backgroundColor).toBe(FD_FILLED_HOVER);
    await app.press("id:deleteBookDialogCancel");
    await app.waitUntil(() => !app.shows("id:deleteBookDialog"));
    expect(app.shows(`id:shelfBook-${seeded.folder}`)).toBe(true);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("调查板画廊：拍立得卡宽 184 高 223.7 比例，三点菜单常态透明、悬停卡片显现并可打开详情", async () => {
  const home = join("/tmp", `nsh-ix-board-${randomUUID()}`);
  try {
    const seeded = await seedWorkspace(home);
    const app = await openApp(home);
    await enterWrite(app, seeded.folder);

    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardTab-cast");
    // 常驻展开，悬停只产生轻微上浮，不叠发光层，不改变宽度/颜色。
    expect(app.layout("id:boardTab-items")!.width).toBeCloseTo(46, 0.6);
    expect(app.viewStyle("id:boardTabLabel-items")!.effectiveOpacity).toBe(1);
    expect(app.viewStyle("id:boardTabLabel-cast")!.effectiveOpacity).toBe(1);
    await app.press("id:boardTab-cast");
    await app.waitUntil(() => app.accessibility("id:boardTab-cast")?.selected === true);
    expect(app.accessibility("id:boardTab-cast").selected).toBe(true);
    expect(app.viewStyle("id:boardTab-cast").backgroundColor).toBe(BOOKMARK_ACTIVE_HEX);
    expect(app.shows("id:boardTabGlow-cast")).toBe(false); // 锚点跟随：去掉叠层发光，书签只有单层本体
    expect(app.viewStyle("id:boardTab-items").backgroundColor).toBe(BOOKMARK_ITEMS_HEX);
    await app.hover("id:boardTab-items");
    await app.wait(320);
    expect(app.viewStyle("id:boardTab-items").backgroundColor).toBe(BOOKMARK_ITEMS_HEX);
    expect(app.layout("id:boardTab-items")!.width).toBeCloseTo(46, 0.6);
    expect(app.viewStyle("id:boardTabLabel-items")!.effectiveOpacity).toBe(1);
    expect(app.viewStyle("id:boardTabLabel-cast")!.effectiveOpacity).toBe(1);

    const raw = JSON.parse(String(await readTextFile(seeded.mosaicFile)));
    const entity = (raw.mosaic?.entities ?? []).find((e: any) => e.name === "林渡");
    expect(entity).toBeDefined();
    const cardId = String(entity.id);

    await app.waitFor(`id:boardEntity-${cardId}`);
    await app.wait(200);
    // 直接量外卡相纸框（原版生产测量外卡 184×223.73）。
    const rect = app.layout(`id:boardCard-${cardId}`);
    expect(rect.width).toBeCloseTo(184, 1);
    expect(rect.height).toBeGreaterThan(223.4);
    expect(rect.height).toBeLessThan(224.2);

    // 常态下菜单有效透明度为 0（继承外层容器 opacity），悬停卡片后过渡为 1。
    expect(app.viewStyle(`id:cardMenu-${cardId}`).effectiveOpacity).toBe(0);
    await app.hover(`id:boardCard-${cardId}`);
    await app.wait(260);
    expect(app.viewStyle(`id:cardMenu-${cardId}`).effectiveOpacity).toBe(1);

    await app.press(`id:cardMenu-${cardId}`);
    await app.waitFor(`id:cardEdit-${cardId}`);
    await app.press(`id:cardEdit-${cardId}`);
    await app.waitFor("id:mosaic-entity-page");
    expect(app.texts()).toContain("林渡");
    await app.press("id:mosaicEntityClose");
    await app.waitFor(`id:boardEntity-${cardId}`);

    // 书签切换选中态实时跟随，且切回角色后拍立得卡仍在挂载（不是首帧静态快照）。
    await app.hover("id:boardTab-cast");
    await app.press("id:boardTab-items");
    await app.waitUntil(() => app.accessibility("id:boardTab-items")?.selected === true);
    expect(app.accessibility("id:boardTab-items").selected).toBe(true);
    expect(app.accessibility("id:boardTab-cast").selected).toBe(false);
    await app.hover("id:writeTitleRow");
    await app.wait(260);
    expect(app.viewStyle("id:boardTab-items").backgroundColor).toBe(BOOKMARK_ACTIVE_HEX);
    expect(app.viewStyle("id:boardTab-cast").backgroundColor).toBe(BOOKMARK_CAST_HEX);
    expect(app.viewStyle("id:boardTabLabel-items")!.effectiveOpacity).toBe(1);
    expect(app.viewStyle("id:boardTabLabel-cast")!.effectiveOpacity).toBe(1);
    await app.press("id:boardTab-cast");
    await app.waitUntil(() => app.accessibility("id:boardTab-cast")?.selected === true);
    await app.waitFor(`id:boardCard-${cardId}`);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("查找输入框：透明无边框、24px 高与定位图标一致，不出现纯白聚焦描边", async () => {
  const home = join("/tmp", `nsh-find-input-${randomUUID()}`);
  try {
    const seeded = await seedWorkspace(home);
    const app = await openApp(home);
    await enterWrite(app, seeded.folder);

    await app.press("id:writeFindOpen");
    await app.waitFor("id:writeFindInput");
    await app.wait(200);
    const style = app.viewStyle("id:writeFindInput")!;
    expect(isTransparent(style.backgroundColor)).toBe(true);
    expect(style.borderWidths ?? null).toBe(null);
    expect(style.boxShadow ?? null).toBe(null);
    expect(app.layout("id:writeFindInput")!.height).toBe(24);
    expect(app.layout("id:writeFindPrev")!.height).toBe(24);
    expect(app.layout("id:writeFindNext")!.height).toBe(24);
    // 展开后单击查找按钮一次即可收起。
    await app.press("id:writeFindOpen");
    await app.waitUntil(() => app.layout("id:findCapsule")?.width === 60 && !app.shows("id:writeFindInput"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
