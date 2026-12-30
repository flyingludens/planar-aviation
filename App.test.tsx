import { expect, open, test } from "nsh/test";
import { removePath } from "./src/data/io.js";

/**
 * 三屏链路（原版 core.js:1001-1058）：
 * 首次访问且书架为空 → 欢迎页「planar aviation / 开始你的旅程」→ 开始你的旅程弹「新建一本书」→
 * 创建后进入该书写作屏 → 目录「书架」去书架（保留当前书，书架出现「回到《书名》」返回钮）→ 点返回回到该书写作屏。
 * 测试把 os.homedir 指向临时目录，不碰用户真实 ~/.dsh/storywriting。
 */
test("三屏链路：首访欢迎页建书进写作页，目录去书架后可点返回回到原书", async () => {
  const TEST_HOME = `/tmp/nsh-storywriting-test-${Date.now()}`;
  try {
    const app = await open("./App.tsx", {
      width: 1280,
      height: 860,
      platform: "macos",
      modules: { os: { homedir: TEST_HOME } },
    });

    // 首访：欢迎页（位面飞行品牌字 + Planar Aviation 副标 + 导语 + 开始你的旅程），不出现书架卡片网格与流派入口。
    await app.waitFor("id:welcomePage");
    expect(app.texts()).toContain("位面");
    expect(app.texts()).toContain("飞行");
    expect(app.texts()).toContain("Planar Aviation");
    expect(app.texts()).toContain("以字为翼，从此间飞往彼界。");
    expect(app.shows("id:welcomeLibrary")).toBe(false);
    expect(app.shows("id:shelfStyleOpen")).toBe(false);

    await app.press("id:welcomeBegin");
    await app.waitFor("id:newBookDialog");
    expect(app.shows("id:newBookTitle")).toBe(true);
    expect(app.value("id:newBookTitle")).toBe("");
    await app.type("id:newBookTitle", "测试之书");
    expect(app.value("id:newBookTitle")).toBe("测试之书");
    await app.press("id:newBookDialogSubmit");

    // 建书成功直接进入写作页（新建的书还没有章节，按原版 core.js:850 显示「还没有章节，先新建一章。」）。
    await app.waitFor("id:writePage");
    expect(app.shows("id:newBookDialog")).toBe(false);
    expect(app.texts()).toContain("测试之书");
    expect(app.texts()).toContain("还没有章节，先新建一章。");

    // 侧边栏默认展开，工具列表直接可用（不关书、不写死 screen 之外的 book 引用）。
    await app.waitFor("id:rail-shelf");
    await app.press("id:rail-shelf");
    await app.waitFor("id:shelfPage");
    expect(app.shows("id:writePage")).toBe(false);
    expect(app.texts()).toContain("我的书库");
    expect(app.texts()).toContain("共 1 本");
    // 书架头部没有自造的模型/设置/更新/流派按钮。
    expect(app.shows("id:shelfModelsOpen")).toBe(false);
    expect(app.shows("id:shelfSettingsOpen")).toBe(false);
    expect(app.shows("id:shelfUpdateOpen")).toBe(false);
    expect(app.shows("id:shelfStyleOpen")).toBe(false);
    expect(app.shows("id:shelfOpenDirectory")).toBe(false);

    // 最近打开的书让书架左上角出现「回到《测试之书》」返回钮，点击直接回到该书写作页。
    await app.waitFor("id:libraryBack");
    expect(app.accessibility("id:libraryBack")?.label).toBe("回到《测试之书》");
    await app.press("id:libraryBack");
    await app.waitFor("id:writePage");
    expect(app.texts()).toContain("测试之书");
  } finally {
    await removePath(TEST_HOME, { recursive: true, force: true });
  }
});
