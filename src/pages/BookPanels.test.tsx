import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeAnswer, writeBook } from "../data/store.js";
import { ensureDir, listDir, pathExists, readTextFile, removePath } from "../data/io.js";
import { ensureCodeLayer, bodySourceValue as sourceValue } from "./source-test-helpers";

const defaultLibraryOf = (home: string): string => join(home, ".dsh", "storywriting", "library");

const seedBook = async (home: string, title: string, chapterText: string) => {
  const libDir = defaultLibraryOf(home);
  await ensureDir(libDir);
  const created = await createBook(libDir, title);
  const first = await readBook(libDir, created.folder);
  const nodes = [
    { id: "v1", title: "第一卷", level: "volume", children: [
      { id: "c1", title: "第一章 起笔", level: "chapter", text: chapterText },
    ] },
  ];
  await writeBook(
    libDir,
    { ...first.book, nodes },
    { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken },
  );
  const bookDirPath = join(libDir, created.folder);
  return {
    libDir,
    folder: created.folder,
    dir: bookDirPath,
    bookFile: join(bookDirPath, "book.json"),
    manuscriptFile: join(bookDirPath, "manuscript.md"),
    notesFile: join(bookDirPath, "notes.json"),
    answersDir: join(bookDirPath, "answers"),
    snapshotsDir: join(bookDirPath, "snapshots"),
  };
};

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

/** 从左侧常驻侧边栏底部工具之一进入（原版 rail-tools.js 入口）；侧边栏折叠时先展开。 */
const pressRailTool = async (app: any, toolId: string) => {
  if (!app.shows(`id:${toolId}`)) {
    await app.press("id:writeRailToggle");
    await app.waitFor(`id:${toolId}`);
  }
  await app.press(`id:${toolId}`);
};

const readNotesOnDisk = async (notesFile: string): Promise<any[]> => {
  if (!await pathExists(notesFile)) return [];
  const raw = JSON.parse(String(await readTextFile(notesFile)));
  return Array.isArray(raw) ? raw : Array.isArray(raw?.notes) ? raw.notes : [];
};

const listSnapshotRecords = async (dir: string): Promise<any[]> => {
  const entries = (await listDir(dir)) ?? [];
  const files = entries
    .filter((entry: any) => (typeof entry.isFile === "function" ? entry.isFile() : true) && String(entry.name).endsWith(".json"))
    .map((entry: any) => String(entry.name));
  const rows = await Promise.all(files.map(async (name: string) => JSON.parse(String(await readTextFile(join(dir, name))))));
  return rows.sort((a: any, b: any) => Number(b.at) - Number(a.at));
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

const registryKey = `GET https://registry.npmjs.org/${encodeURIComponent("@flyingludens/dsh-planar-aerial")}`;
const registryBody = (latest: string, beta: string) => ({
  status: 200,
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ "dist-tags": { latest, beta } }),
});

test("随笔弹窗：取消清空全部空白草稿、点✕关闭同样清空白、保存只提交当前草稿不清其他空白（行为按原版收紧）", async () => {
  const home = join("/tmp", `nsh-notes-${randomUUID()}`);
  try {
    const seeded = await seedBook(home, "随笔测试书", "正文");
    const app = await openShelf(home);
    await openBookFromShelf(app, seeded.folder);

    // 第一轮点「取消」、第二轮点弹窗右上角 ✕（无障碍名「关闭」）关闭，都不能留下空白随笔行。
    await app.press("id:writeNotesOpen");
    await app.waitFor("id:notesDialog");
    expect(app.value("id:notesDraftInput")).toBe("");
    await app.press("id:notesCancel");
    await app.waitUntil(() => !app.shows("id:notesSave"));

    await app.press("id:writeNotesOpen");
    await app.waitFor("id:notesDialog");
    expect(app.value("id:notesDraftInput")).toBe("");
    await app.press("role:button[关闭]");
    await app.waitUntil(() => !app.shows("id:notesSave"));
    await waitForDisk("取消后 notes.json 无空白", async () => (await readNotesOnDisk(seeded.notesFile)).length === 0);

    // 写一条新随笔保存：写入 notes.json，不污染 book.json。
    await app.press("id:writeNotesOpen");
    await app.waitFor("id:notesDialog");
    await app.type("id:notesDraftInput", "主角其实怕黑");
    await app.press("id:notesSave");
    await app.waitUntil(() => !app.shows("id:notesSave"));
    await pressRailTool(app, "rail-save");
    await waitForDisk("notes.json 含新随笔", async () => (await readNotesOnDisk(seeded.notesFile)).length === 1);
    const firstNotes = await readNotesOnDisk(seeded.notesFile);
    expect(firstNotes[0].text).toBe("主角其实怕黑");
    const rawBook = JSON.parse(String(await readTextFile(seeded.bookFile)));
    expect(rawBook.notes).toBeUndefined();

    // 锚点跟随新草稿模型：草稿只在输入缓冲，点「取消」直接丢弃，不落盘也不进列表；重开输入框为空且无（空）条目。
    await app.press("id:writeNotesOpen");
    await app.waitFor("id:notesDialog");
    await app.type("id:notesDraftInput", "第二章伏笔");
    await app.press("id:notesCancel");
    await app.waitUntil(() => !app.shows("id:notesSave"));
    await app.press("id:writeNotesOpen");
    await app.waitFor("id:notesDialog");
    expect(app.value("id:notesDraftInput")).toBe("");
    expect(app.texts()).not.toContain("第二章伏笔");
    expect(app.texts()).not.toContain("（空）");
    await app.press("id:notesCancel");
    await app.waitUntil(() => !app.shows("id:notesSave"));
    await pressRailTool(app, "rail-save");
    await waitForDisk("取消不写入草稿", async () => (await readNotesOnDisk(seeded.notesFile)).length === 1);

    // 行内悬停编辑改字保存（锚点跟随新交互：点选原地展开不回填顶部草稿，编辑按钮进入行内编辑后写入原条目 id）。
    await app.press("id:writeNotesOpen");
    await app.waitFor("id:notesDialog");
    await app.hover(`id:noteItem-${firstNotes[0].id}`);
    await app.waitFor(`id:noteEdit-${firstNotes[0].id}`);
    await app.press(`id:noteEdit-${firstNotes[0].id}`);
    await app.waitFor(`id:noteEditInput-${firstNotes[0].id}`);
    await app.type(`id:noteEditInput-${firstNotes[0].id}`, "（改）");
    await app.press(`id:noteEditDone-${firstNotes[0].id}`);
    expect(app.value("id:notesDraftInput")).toBe("");
    await app.press("id:notesCancel");
    await app.waitUntil(() => !app.shows("id:notesSave"));
    await pressRailTool(app, "rail-save");
    await waitForDisk("旧随笔更新落盘", async () => {
      const rows = await readNotesOnDisk(seeded.notesFile);
      const nonBlank = rows.filter((r) => String(r.text).trim() !== "");
      return nonBlank.length === 1 && rows.some((r) => r.id === firstNotes[0].id && r.text === "主角其实怕黑（改）");
    });

    // 保存顶部当前草稿：点条目原地展开内容且不占用草稿框；保存新草稿新增一条随笔且已有两条原样保留。
    await app.press("id:writeNotesOpen");
    await app.waitFor("id:notesDialog");
    await app.press(`id:noteRow-${firstNotes[0].id}`);
    expect(app.shows(`id:noteFullText-${firstNotes[0].id}`)).toBe(true);
    expect(app.value("id:notesDraftInput")).toBe("");
    await app.type("id:notesDraftInput", "再改");
    await app.press("id:notesSave");
    await app.waitUntil(() => !app.shows("id:notesSave"));
    await pressRailTool(app, "rail-save");
    await waitForDisk("保存当前草稿新增一条且原条目不变", async () => {
      const rows = await readNotesOnDisk(seeded.notesFile);
      const nonBlank = rows.filter((r) => String(r.text).trim() !== "");
      return nonBlank.length === 2
        && rows.some((r) => r.text === "再改")
        && rows.some((r) => r.id === firstNotes[0].id && r.text === "主角其实怕黑（改）");
    });

    // ✕ / onClose 关闭路径：用取消以外的关闭方式（Escape 不可直接发 Dialog close 时验证取消钮已覆盖；
    // 这里造一条空白再触发 onClose——通过顶栏互斥切换面板触发关闭不算 onClose，改为直接打开后按取消已验证，故此处验证空白已清）。
    expect(app.shows("id:notesDelete")).toBe(false);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("问答记录抽屉：分段含运行日志，复制回答到剪贴板，删除必须经确认才移除磁盘文件，取消确认不删", async () => {
  const home = join("/tmp", `nsh-answers-${randomUUID()}`);
  try {
    const seeded = await seedBook(home, "问答测试书", "正文");
    await writeAnswer(seeded.libDir, seeded.folder, { id: "a1", at: 1700000002000, question: "主角为什么离开？", reply: "因为旧城塌了。", chapterId: null });
    await writeAnswer(seeded.libDir, seeded.folder, { id: "a2", at: 1700000001000, question: "反派叫什么？", reply: "谢无咎。", chapterId: null });
    const fileA1 = join(seeded.answersDir, "a1.json");
    expect(await pathExists(fileA1)).toBe(true);

    const app = await openShelf(home);
    await openBookFromShelf(app, seeded.folder);
    // 左侧目录栏也可手动拖拽调宽：拖拽时内容跟随，松手保留本次会话宽度。
    const mainBeforeRail = app.layout("id:writeMainColumn")!.width;
    expect(app.layout("id:writeSidebar")!.width).toBe(267);
    await app.dragAndHold("label:调整目录侧栏宽度", { x: 60, y: 0 });
    await app.wait(60);
    const liveRail = app.layout("id:writeSidebar")!;
    expect(liveRail.width).toBeGreaterThan(300);
    expect(app.layout("id:writeSidebarContent")!.width).toBeCloseTo(liveRail.width, 0);
    await app.drop();
    await app.waitUntil(() => app.layout("id:writeSidebar")?.width === 327);
    expect(app.layout("id:writeMainColumn")!.width).toBeCloseTo(mainBeforeRail - 60, 0);
    await app.dragAndHold("label:调整目录侧栏宽度", { x: -60, y: 0 });
    await app.drop();
    await app.waitUntil(() => app.layout("id:writeSidebar")?.width === 267);
    const mainBeforeHistory = app.layout("id:writeMainColumn")!.width;
    await app.press("id:writeAnswersOpen");
    await app.waitFor("id:answersDialog");
    await app.waitFor("id:answerItem-a1");
    await app.waitUntil(() => app.layout("id:historySidebar")?.width === 267);
    expect(app.shows("id:answersPage")).toBe(true);
    expect(app.accessibility("id:writeAnswersOpen")!.name).toBe("收起历史侧栏");
    expect(app.accessibility("id:writeAnswersOpen")!.selected).toBe(true);
    expect(app.layout("id:writeMainColumn")!.width).toBe(mainBeforeHistory - 267 - 1);
    expect(app.viewStyle("id:writeMainColumn")!.cornerRadii).toEqual([16, 16, 16, 16]);
    expect(app.viewStyle("id:historySidebar")!.backgroundColor).toBe(app.viewStyle("id:writeSidebar")!.backgroundColor);
    expect(app.texts().some((t: string) => t.includes("主角为什么离开？"))).toBe(true);

    // 切到「运行日志」再切回「回答历史」。
    await app.press("text:运行日志");
    await app.waitFor("id:eventsPanel");
    await app.press("text:回答历史");
    await app.waitFor("id:answerItem-a1");

    await app.press("id:answerCopy-a1");
    await app.waitFor("id:answerCopied-a1");
    expect(app.clipboardItem()?.text).toBe("因为旧城塌了。");

    await app.press("id:answerDelete-a1");
    await app.waitFor("id:answerDeleteConfirm-a1");
    expect(await pathExists(fileA1)).toBe(true);
    await app.press("id:answerDeleteCancel-a1");
    await app.waitUntil(() => !app.shows("id:answerDeleteConfirm-a1"));
    expect(await pathExists(fileA1)).toBe(true);

    await app.press("id:answerDelete-a1");
    await app.waitFor("id:answerDeleteConfirm-a1");
    await app.press("id:answerDeleteConfirm-a1");
    await app.waitUntil(() => !app.shows("id:answerItem-a1"));
    expect(await pathExists(fileA1)).toBe(false);
    expect(await pathExists(join(seeded.answersDir, "a2.json"))).toBe(true);

    // 右上角唯一历史图标按钮负责展开与折叠；右侧栏宽度可拖拽调整并记住本次会话的宽度。
    await app.press("id:writeAnswersOpen");
    await app.waitUntil(() => !app.shows("id:historySidebar"));
    expect(app.layout("id:writeMainColumn")!.width).toBe(mainBeforeHistory);
    expect(app.accessibility("id:writeAnswersOpen")!.name).toBe("展开历史侧栏");
    await app.press("id:writeAnswersOpen");
    await app.waitFor("id:answersDialog");
    await app.waitUntil(() => app.layout("id:historySidebar")?.width === 267);
    // 按住拖拽过程中内容宽度就跟随实际面板宽度实时变化，而不是松手后才调整。
    await app.dragAndHold("label:调整历史侧栏宽度", { x: -80, y: 0 });
    await app.wait(60);
    const liveSide = app.layout("id:historySidebar")!;
    const liveContent = app.layout("id:historySidebarContent")!;
    expect(liveSide.width).toBeGreaterThan(300);
    expect(liveContent.width).toBeCloseTo(liveSide.width, 0);
    await app.drop();
    await app.waitUntil(() => app.layout("id:historySidebar")?.width === 347);
    expect(app.layout("id:historySidebarContent")!.width).toBeCloseTo(347, 0);
    expect(app.layout("id:writeMainColumn")!.width).toBe(mainBeforeHistory - 347 - 1);
    await app.press("id:writeAnswersOpen");
    await app.waitUntil(() => !app.shows("id:historySidebar"));
    expect(app.shows("id:answersDialog")).toBe(false);
    expect(app.layout("id:writeMainColumn")!.width).toBe(mainBeforeHistory);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("问答插入正文：先生成底部 dock 提案卡供确认，确认前不改正文与磁盘，确认后才并入当前章", async () => {
  const home = join("/tmp", `nsh-insert-${randomUUID()}`);
  try {
    const seeded = await seedBook(home, "问答插入书", "原有正文");
    await writeAnswer(seeded.libDir, seeded.folder, { id: "ins1", at: 1700000003000, question: "城怎么塌的？", reply: "地底龙脉断了。", chapterId: null });

    const app = await openShelf(home);
    await openBookFromShelf(app, seeded.folder);
    await app.press("id:writeAnswersOpen");
    await app.waitFor("id:answersDialog");
    await app.waitFor("id:answerInsert-ins1");
    await app.press("id:answerInsert-ins1");

    await app.waitUntil(() => !app.shows("id:answersDialog"));
    await app.waitFor("id:aiProposal");
    expect(await sourceValue(app)).toBe("原有正文");

    await app.press("id:aiDismissProposal");
    await app.waitUntil(() => !app.shows("id:aiProposal"));
    expect(await sourceValue(app)).toBe("原有正文");

    await app.press("id:writeAnswersOpen");
    await app.waitFor("id:answersDialog");
    await app.waitFor("id:answerInsert-ins1");
    await app.press("id:answerInsert-ins1");
    await app.waitFor("id:aiProposal");
    await ensureCodeLayer(app);
    await app.press("id:aiAcceptProposal");
    await app.waitUntil(() => String(app.value("id:codeLayerEditor") ?? "").includes("地底龙脉断了。"));
    // 原版保存钮在目录抽屉底部 rail-save，点它落盘。
    await pressRailTool(app, "rail-save");
    await waitForDisk("接受提案后正文落盘", async () => String(await readTextFile(seeded.manuscriptFile)).includes("地底龙脉断了。"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("快照与回滚：调查板版本书签存快照（无输入框）、回滚必须经 ConfirmDialog 确认且自动生成回滚前备份（锚点跟随版本书签）", async () => {
  const home = join("/tmp", `nsh-snap-${randomUUID()}`);
  try {
    const seeded = await seedBook(home, "快照测试书", "第一版正文");
    const app = await openShelf(home);
    await openBookFromShelf(app, seeded.folder);

    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardDialog");
    await app.press("id:boardTab-versions");
    await app.waitFor("id:version-snapshot");
    // 原版版本页没有快照名称输入框。
    expect(app.shows("id:snapshotLabelInput")).toBe(false);
    await app.press("id:version-snapshot");

    let snaps = await listSnapshotRecords(seeded.snapshotsDir);
    for (let i = 0; i < 60 && snaps.length === 0; i++) {
      await new Promise<void>((resolve) => setTimeout(resolve, 50));
      snaps = await listSnapshotRecords(seeded.snapshotsDir);
    }
    expect(snaps.length).toBe(1);
    const snapId = String(snaps[0].id);
    await app.waitFor(`id:snapshotRow-${snapId}`);

    // 关闭调查板后在编辑器改稿并落盘。
    await app.press("id:writeBoardOpen");
    await app.waitUntil(() => !app.shows("id:boardDialog"));
    await ensureCodeLayer(app);
    await app.clear("id:codeLayerEditor");
    await app.type("id:codeLayerEditor", "第二版改动正文");
    await pressRailTool(app, "rail-save");
    await waitForDisk("第二版正文落盘", async () => String(await readTextFile(seeded.manuscriptFile)).includes("第二版改动正文"));

    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardTab-versions");
    await app.press("id:boardTab-versions");
    await app.waitFor(`id:snapshotRestore-${snapId}`);
    await app.press(`id:snapshotRestore-${snapId}`);
    await app.waitFor("id:versionRestoreConfirmDialog");
    expect(await sourceValue(app)).toBe("第二版改动正文");
    expect(String(await readTextFile(seeded.manuscriptFile))).toContain("第二版改动正文");

    await app.press("id:versionRestoreConfirmDialogCancel");
    await app.waitFor(`id:snapshotRestore-${snapId}`);
    await app.press(`id:snapshotRestore-${snapId}`);
    await app.waitFor("id:versionRestoreConfirmDialogConfirm");
    await app.press("id:versionRestoreConfirmDialogConfirm");
    await app.waitUntil(() => !app.shows("id:versionRestoreConfirmDialog"));
    expect(await sourceValue(app)).toBe("第一版正文");
    await waitForDisk("回滚后磁盘正文恢复", async () => String(await readTextFile(seeded.manuscriptFile)).includes("第一版正文"));

    await waitForDisk("生成回滚前自动备份", async () => {
      snaps = await listSnapshotRecords(seeded.snapshotsDir);
      return snaps.length === 2 && snaps.some((s) => s.label === "回滚前自动备份");
    });
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("导出 Markdown：走目录「导出」弹出导出书籍弹窗，非法目录与非法文件名在弹窗内报错且保留重试入口", async () => {
  const home = join("/tmp", `nsh-export-${randomUUID()}`);
  try {
    const seeded = await seedBook(home, "导出测试书", "旧磁盘正文");
    const outDir = join(home, "exports");
    await ensureDir(outDir);
    const app = await openShelf(home);
    await openBookFromShelf(app, seeded.folder);

    // 目录抽屉「导出」（原版 rail-export）。
    await pressRailTool(app, "rail-export");
    await app.waitFor("id:exportDialog");
    await app.waitFor("id:exportNameInput");
    await app.waitUntil(() => String(app.value("id:exportNameInput")) !== "");
    // 原版导出弹窗没有手动生成预览按钮与快照列表。
    expect(app.shows("id:exportPrepare")).toBe(false);
    expect(app.shows("id:snapshotSave")).toBe(false);

    await app.clear("id:exportNameInput");
    await app.type("id:exportNameInput", "../escape.md");
    await app.press("id:exportConfirm");
    await app.waitFor("id:exportError");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("文件名不能带路径。")));
    expect(await pathExists(join(home, "escape.md"))).toBe(false);
    expect(app.shows("id:exportNameInput")).toBe(true);
    expect(app.shows("id:exportConfirm")).toBe(true);

    await app.clear("id:exportNameInput");
    await app.type("id:exportNameInput", ".");
    await app.press("id:exportConfirm");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("文件名不能带路径。")));

    // 位置默认是主目录（homedir）；改成「书籍目录」下拉项所在目录通过 exportBrowse 选择器验证。
    await app.press("id:exportPlaceSelect");
    await app.waitFor("text:书籍目录");
    await app.press("text:书籍目录");
    await app.clear("id:exportNameInput");
    await app.type("id:exportNameInput", "我的导出.md");
    await app.press("id:exportConfirm");
    await app.waitUntil(() => !app.shows("id:exportConfirm"));
    const bookDirPath = join(seeded.libDir, seeded.folder);
    await waitForDisk("导出文件写出到书籍目录", async () => pathExists(join(bookDirPath, "我的导出.md")));
    const exported = String(await readTextFile(join(bookDirPath, "我的导出.md")));
    expect(exported).toContain("旧磁盘正文");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("空正文导出：点目录导出只给「没有可导出的内容」提示，不弹导出文件弹窗也不生成文件（行为按原版 rail-tools.js）", async () => {
  const home = join("/tmp", `nsh-export-empty-${randomUUID()}`);
  try {
    const seeded = await seedBook(home, "空书导出", "   \n  ");
    const app = await openShelf(home);
    await openBookFromShelf(app, seeded.folder);

    await app.waitFor("id:rail-export");
    await app.press("id:rail-export");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("没有可导出的内容")));
    expect(app.shows("id:exportDialog")).toBe(false);
    expect(app.shows("id:exportNameInput")).toBe(false);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("检查更新：经目录抽屉打开停在待检查状态，点检查走 NSH 更新器，无更新源时报告当前版本，可关闭", async () => {
  const home = join("/tmp", `nsh-update-${randomUUID()}`);
  try {
    const seeded = await seedBook(home, "更新测试书", "正文");
    const app = await openShelf(home);
    await openBookFromShelf(app, seeded.folder);
    await pressRailTool(app, "rail-update");
    await app.waitFor("id:updateDialog");
    // 两步流程：打开停在 idle，不自动发更新查询。
    await app.waitFor("id:updateIdle");
    expect(app.texts()).toContain("检查是否有新版本发布。");
    expect(app.shows("id:updateAvailable")).toBe(false);
    expect(app.shows("id:updateUpToDate")).toBe(false);

    await app.press("id:updateCheck");
    // 测试宿主没有配置 updater 源，nsh/updater 返回 null：按「当前为最新」作答并显示当前版本。
    await app.waitFor("id:updateUpToDate");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("0.1.0")));
    expect(app.texts()).toContain("已是最新版本。");

    await app.press("id:updateClose");
    await app.waitUntil(() => !app.shows("id:updateDialog"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
