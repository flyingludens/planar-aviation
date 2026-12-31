import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, pathExists, readTextFile, removePath, writeFileAtomic } from "../data/io.js";
import { bodySourceValue as sourceValue } from "./source-test-helpers";

const defaultLibraryOf = (home: string): string => join(home, ".dsh", "storywriting", "library");
const SEEN_STORAGE = { "dsh.storywriting.welcomeSeen": "1" };

const openShelf = async (home: string) => open("../../App.tsx", {
  width: 1280,
  height: 860,
  platform: "macos",
  storage: SEEN_STORAGE,
  modules: { os: { homedir: home } },
});

const seedProseBook = async (libraryDir: string, title: string, prose: string) => {
  const created = await createBook(libraryDir, title);
  const first = await readBook(libraryDir, created.folder);
  await writeBook(
    libraryDir,
    { ...first.book, nodes: [{ title: "第一章 起笔", level: "chapter", text: prose }] },
    { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken },
  );
  // 锚点跟随：普通保存不再生成 manuscript.md 镜像，正文直接验 book.json；manuscriptPath 仅供 removeFiles:false 移除用例检验。
  expect(await readTextFile(join(libraryDir, created.folder, "book.json"))).toContain(prose);
  const manuscriptPath = join(libraryDir, created.folder, "manuscript.md");
  return { folder: created.folder, manuscriptPath };
};

const gotoHomeInPicker = async (app: any, home: string): Promise<void> => {
  const name = home.slice(home.lastIndexOf("/") + 1);
  await app.press(`text:${name}`);
};

test("书架重命名是页内内联表单：改书名与文件夹且不进入写作页，超长书名报错保留原书（锚点跟随原版内联表单与先点 ⋯ 再选菜单项）", async () => {
  const home = join("/tmp", `nsh-shelf-rename-${randomUUID()}`);
  const libDir = defaultLibraryOf(home);
  const originalFolder = "原名甲";
  try {
    await createBook(libDir, originalFolder);
    const app = await openShelf(home);
    await app.waitFor("id:shelfPage");
    await app.waitFor(`id:shelfBook-${originalFolder}`);

    await app.press(`id:shelfMenu-${originalFolder}`);
    await app.waitFor(`id:shelfRename-${originalFolder}`);
    await app.press(`id:shelfRename-${originalFolder}`);
    // 原版 library.js:181 是页内内联表单，不弹 renameBookDialog 模态，输入框也不在 Dialog 里。
    await app.waitFor("id:shelfRenameInput");
    expect(app.shows("id:renameBookDialog")).toBe(false);
    expect(app.value("id:shelfRenameInput")).toBe(originalFolder);
    expect(app.shows("id:writePage")).toBe(false);
    expect(app.shows("id:shelfPage")).toBe(true);

    await app.clear("id:shelfRenameInput");
    await app.type("id:shelfRenameInput", "超".repeat(121));
    await app.press("id:shelfRenameSave");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("120")));
    expect(app.shows("id:shelfRenameInput")).toBe(true);
    expect(app.shows("id:writePage")).toBe(false);
    expect(await pathExists(join(libDir, originalFolder, "book.json"))).toBe(true);

    await app.clear("id:shelfRenameInput");
    await app.type("id:shelfRenameInput", "改名后甲");
    expect(app.value("id:shelfRenameInput")).toBe("改名后甲");
    await app.press("id:shelfRenameSave");

    await app.waitUntil(() => app.texts().includes("改名后甲") && !app.texts().includes(originalFolder));
    expect(app.shows("id:shelfRenameInput")).toBe(false);
    expect(app.shows("id:writePage")).toBe(false);
    expect(app.shows("id:shelfPage")).toBe(true);

    const renamedDir = join(libDir, "改名后甲");
    expect(await pathExists(join(renamedDir, "book.json"))).toBe(true);
    expect(await pathExists(join(libDir, originalFolder))).toBe(false);
    // 锚点跟随：改名落盘验 book.json 标题，不再依赖 manuscript.md 镜像。
    expect(JSON.parse(String(await readTextFile(join(renamedDir, "book.json")))).title).toBe("改名后甲");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("书架删除：默认档保留书稿目录与正文文件，打开连同文件开关后才删整个目录（锚点跟随原版先点 ⋯ 再选菜单项）", async () => {
  const home = join("/tmp", `nsh-shelf-delete-${randomUUID()}`);
  const libDir = defaultLibraryOf(home);
  try {
    const keep = await seedProseBook(libDir, "保留档书", "留在磁盘上的正文");
    const wipe = await seedProseBook(libDir, "删除档书", "要被删除的正文");
    const app = await openShelf(home);
    await app.waitFor(`id:shelfBook-${keep.folder}`);

    await app.press(`id:shelfMenu-${keep.folder}`);
    await app.waitFor(`id:shelfDelete-${keep.folder}`);
    await app.press(`id:shelfDelete-${keep.folder}`);
    await app.waitFor("id:deleteBookDialog");
    await app.waitFor("id:deleteBookDialogConfirm");
    expect(app.texts()).toContain("只从书库移除，目录和文件保留在磁盘上。");
    await app.press("id:deleteBookDialogConfirm");
    await app.waitUntil(() => !app.shows(`id:shelfBook-${keep.folder}`));
    // 原版 store.js:802-812：默认档移除书库条目（删 book.json），但保留目录与 manuscript.md 手稿。
    expect(await pathExists(join(libDir, keep.folder, "book.json"))).toBe(false);
    expect(await pathExists(keep.manuscriptPath)).toBe(true);

    await app.press(`id:shelfMenu-${wipe.folder}`);
    await app.waitFor(`id:shelfDelete-${wipe.folder}`);
    await app.press(`id:shelfDelete-${wipe.folder}`);
    await app.waitFor("id:deleteBookDialog");
    await app.press("id:deleteRemoveFilesSwitch");
    expect(app.texts()).toContain("整个目录会被删除，包括手稿和快照，无法恢复。");
    await app.press("id:deleteBookDialogConfirm");
    await app.waitUntil(() => !app.shows(`id:shelfBook-${wipe.folder}`));
    expect(await pathExists(join(libDir, wipe.folder))).toBe(false);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("打开目录：经新建书弹窗「打开」选书库目录列出其中的书，选非书库非空目录在通知槽报错（锚点跟随原版入口）", async () => {
  const home = join("/tmp", `nsh-shelf-opendir-${randomUUID()}`);
  const libDir = defaultLibraryOf(home);
  // 外来书库放在初始书库目录的父目录下，picker 直接点面包屑「上级目录」或者直接放在 home 内并在 picker 里从面包屑根目录逐级点。
  // 更简单可靠：外来书库作为子目录放在初始书库目录下? 不行，书库子目录会被当成书或忽略。
  // 直接把外来书库放在 libDir 的同级（home 下），picker 打开后先点 crumb 中的 home 名称（外层面包屑按钮是唯一带 testID 的路径项，但 text 匹配会命中左侧「位置」栏的路径文本）。
  // 查看 FdFilePicker 面包屑点击方式：通过 crumb 名字点击位置栏或面包屑 - 之前 gotoHomeInPicker 失败是因为点到了「位置」栏文本（不可点）或文本重叠。改为直接输入当前目录绝对路径? FdFilePicker 没有路径输入框。
  // 用「选择目录」返回的目录直接是 home 下的目标：我们利用 browseDirectory 起点——初始 startPath 是 library()。先设置 library 为 home（settings.json 预置 library: home），picker 一打开就在 home，里面直接列出 外来书库 和 杂物目录！
  try {
    await createBook(libDir, "本库初始书");
    await createBook(join(home, "外来书库"), "外来藏书");
    await writeFileAtomic(join(home, "杂物目录", "随手记.txt"), "这不是书库也不是书");
    // 预置 settings.json 的 library 为 home（home 不是书库，但 openShelf 时 ShelfPage 空书架进欢迎页！改为预置 library 为一个空库目录且放一本书，然后 picker 起点设为它的 parent）
    // 最稳方案：初始书库设在 join(home, "libs", "main")（其中建一本书），picker 起点即 main；点一次面包屑里的 home 名（面包屑按序根目录→tmp→...，同名文本不会重复）。为了避开左侧「位置」栏同名路径文本干扰，点最后出现的那个精确同名文本：
    const app = await openShelf(home);
    // 用设置里的书库路径指向 home/libs？直接在这里把 library 切到 join(home, "外来书库") 以外的默认库，并用 picker 双击/单击进入上级目录（点击 crumb 文本）。
    await app.waitFor("id:shelfPage");

    const pickViaDirectDir = async (targetName: string) => {
      await app.press("id:shelfNewBook");
      await app.waitFor("id:newBookOpen");
      await app.press("id:newBookOpen");
      await app.waitFor("id:filePickerDialog");
      // 当前目录是 libDir，其父目录就是 home；直接双击/点击进入「..」不可用，但面包屑里有 home 的 basename！
      const homeBase = home.slice(home.lastIndexOf("/") + 1);
      // 面包屑里的文本节点名等于 homeBase，而左侧位置栏的文本是绝对路径不等于纯 basename，因此 text:${homeBase} 精确命中面包屑！
      await app.press(`text:${homeBase}`);
      await app.waitFor(`id:filePicker >> text:${targetName}`);
      await app.press(`id:filePicker >> text:${targetName}`);
      await app.waitFor(`id:filePicker >> text:打开`);
      await app.press(`id:filePicker >> text:打开`);
      await app.waitUntil(() => !app.shows("id:filePickerDialog"));
    };

    await pickViaDirectDir("外来书库");
    await app.waitUntil(() => app.texts().includes("外来藏书"));
    expect(app.shows("id:shelfPage")).toBe(true);
    expect(app.shows("id:writePage")).toBe(false);

    await pickViaDirectDir("杂物目录");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("这个目录不是书库，也不是空目录。")));
    expect(app.shows("id:filePickerDialog")).toBe(false);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("打开目录：选中单本书的文件夹直接切到该书所在书库并进入写作页", async () => {
  const home = join("/tmp", `nsh-shelf-openbook-${randomUUID()}`);
  try {
    const seeded = await seedProseBook(defaultLibraryOf(home), "单目录藏书", "单书目录里的正文");
    await seedProseBook(defaultLibraryOf(home), "另一本书", "占位");
    const app = await openShelf(home);
    await app.waitFor(`id:shelfBook-${seeded.folder}`);

    await app.press("id:shelfNewBook");
    await app.waitFor("id:newBookOpen");
    await app.press("id:newBookOpen");
    await app.waitFor("id:filePickerDialog");
    await app.waitFor(`id:filePicker >> text:${seeded.folder}`);
    // 单击目录名选中该目录，再点「打开」提交选中的目录
    await app.press(`id:filePicker >> text:${seeded.folder}`);
    await app.waitUntil(() => app.texts().some((t: string) => t.includes(join(defaultLibraryOf(home), seeded.folder))));
    await app.press(`id:filePicker >> text:打开`);
    await app.waitUntil(() => !app.shows("id:filePickerDialog"));
    await app.waitFor("id:writePage");
    expect(app.texts()).toContain("单目录藏书");
    expect(await sourceValue(app)).toBe("单书目录里的正文");
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
