import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { ensureDir, readTextFile, removePath, writeFileAtomic } from "../data/io.js";
import { createBook, listBooks } from "../data/store.js";

const settingsFileOf = (home: string): string => join(home, ".dsh", "storywriting", "settings.json");

const seedBookForEntry = async (home: string): Promise<string> => {
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  const created = await createBook(libDir, "设置入口书");
  return created.folder;
};

const writeSeedSettings = async (home: string) => {
  await ensureDir(join(home, ".dsh", "storywriting"));
  await writeFileAtomic(settingsFileOf(home), JSON.stringify({
    library: join(home, ".dsh", "storywriting", "library"),
    providers: [
      {
        id: "custom:test",
        name: "测试模型",
        baseURL: "https://fake-llm.local/v1",
        models: ["fake-model"],
        apiKey: "test-key",
      },
      {
        id: "custom:second",
        name: "二号模型",
        baseURL: "https://second-llm.local/v1",
        models: ["m-alpha", "m-beta"],
        apiKey: "second-key",
      },
      {
        id: "custom:nokey",
        name: "无密钥源",
        baseURL: "https://nokey.local/v1",
        models: ["m-nokey"],
      },
    ],
    roles: {
      chat: { provider: "custom:test", model: "fake-model" },
      suggest: { provider: "custom:test", model: "fake-model" },
      continue: { provider: "custom:test", model: "fake-model" },
      mosaic: { provider: "custom:test", model: "fake-model" },
    },
  }));
};

const readDiskSettings = async (home: string) =>
  JSON.parse(String(await readTextFile(settingsFileOf(home))));

const openShelf = async (home: string, network?: Record<string, unknown>) => {
  await seedBookForEntry(home);
  return open("../../App.tsx", {
    width: 1280,
    height: 860,
    platform: "macos",
    storage: { "dsh.storywriting.welcomeSeen": "1" },
    modules: { os: { homedir: home } },
    ...(network === undefined ? {} : { network: network as never }),
  });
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

const scrollToBottom = async (app: any): Promise<void> => {
  for (let i = 0; i < 12; i++) {
    await app.scroll("id:settingsLayoutBody", -60).catch(() => {});
  }
};

const scrollToTop = async (app: any): Promise<void> => {
  for (let i = 0; i < 12; i++) {
    await app.scroll("id:settingsLayoutBody", 60).catch(() => {});
  }
};

const openWrite = async (app: any, home: string): Promise<void> => {
  const libDir = join(home, ".dsh", "storywriting", "library");
  let rows = await listBooks(libDir);
  if (!rows.some((r: any) => r.title === "设置入口书")) {
    await seedBookForEntry(home);
    rows = await listBooks(libDir);
  }
  await app.waitFor("id:shelfPage");
  const target = rows.find((r: any) => r.title === "设置入口书") ?? rows[0];
  await app.waitFor(`id:shelfBook-${target.folder}`);
  await app.press(`id:shelfBook-${target.folder}`);
  await app.waitFor("id:writePage");
};

type SettingsSectionId = "general" | "typography" | "shortcuts" | "models" | "providers" | "context";

const SECTION_PANEL: Record<SettingsSectionId, string> = {
  general: "generalSettingsPanel",
  typography: "typographySettingsPanel",
  shortcuts: "shortcutsSettingsPanel",
  models: "modelsDialog",
  providers: "providerSettingsPanel",
  context: "contextDialog",
};

const openSettings = async (app: any, home: string, section: SettingsSectionId): Promise<void> => {
  await openWrite(app, home);
  await app.press("id:rail-settings");
  await app.waitFor("id:settingsPage");
  expect(app.windowIds()).toEqual(["main", "settings"]);
  if (section !== "general") {
    await app.press(`id:settingsNav-${section}`);
  }
  await app.waitFor(`id:${SECTION_PANEL[section]}`);
};

const closeSettings = async (app: any): Promise<void> => {
  if (app.windowIds().includes("settings")) {
    await app.press("id:settingsLayoutClose");
    await app.waitUntil(() => !app.windowIds().includes("settings"));
  }
  await app.waitFor("id:writePage");
  expect(app.shows("id:settingsPage")).toBe(false);
};

const reopenModels = async (app: any): Promise<void> => {
  await closeSettings(app);
  await app.press("id:rail-settings");
  await app.waitFor("id:settingsPage");
  await app.press("id:settingsNav-models");
  await app.waitFor("id:modelRole-chat");
};

test("提供商模型开关：展开行逐个控制模型是否在模型配置中可选，并持久化到设置文件", async () => {
  const home = join("/tmp", `nsh-provider-model-toggle-${randomUUID()}`);
  try {
    await writeSeedSettings(home);
    await seedBookForEntry(home);
    const app = await openShelf(home);

    await openSettings(app, home, "providers");
    await app.waitFor("id:providerRow-custom:second");
    await app.press("id:providerRow-custom:second");
    await app.waitFor("id:providerModelRow-custom:second-m-alpha");
    await app.waitFor("id:providerModelSwitch-custom:second-m-alpha");

    // 默认全部开启；关闭 m-alpha 后写入 enabled:false。
    await app.press("id:providerModelSwitch-custom:second-m-alpha");
    await waitForDisk("模型开关关闭写入磁盘", async () => {
      const saved = await readDiskSettings(home);
      const provider = (saved.providers ?? []).find((p: any) => p.id === "custom:second");
      const model = (provider?.models ?? []).find((m: any) => m.id === "m-alpha");
      return model?.enabled === false;
    });

    // 模型配置下拉只列出开启的模型。
    await app.press("id:settingsNav-models");
    await app.waitFor("id:modelRole-chat");
    await app.press("id:modelRole-chat");
    await app.waitFor("text:m-beta");
    expect(app.texts()).toContain("m-beta");
    expect(app.texts()).not.toContain("m-alpha");

    // 回到提供商页重新打开开关，模型恢复可选。
    await app.press("id:settingsNav-providers");
    await app.waitFor("id:providerRow-custom:second");
    await app.press("id:providerRow-custom:second");
    await app.waitFor("id:providerModelSwitch-custom:second-m-alpha");
    await app.press("id:providerModelSwitch-custom:second-m-alpha");
    await waitForDisk("模型开关重新开启写入磁盘", async () => {
      const saved = await readDiskSettings(home);
      const provider = (saved.providers ?? []).find((p: any) => p.id === "custom:second");
      const model = (provider?.models ?? []).find((m: any) => m.id === "m-alpha");
      return model?.enabled === true;
    });
    await closeSettings(app);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("模型配置页：角色下拉换模型写入 settings.json 且保留其他角色，选「跟随默认」清除覆盖", async () => {
  const home = join("/tmp", `nsh-models-role-${randomUUID()}`);
  try {
    await writeSeedSettings(home);
    await seedBookForEntry(home);
    const app = await openShelf(home);

    await openSettings(app, home, "models");
    await app.waitFor("id:modelRole-chat");

    await app.press("id:modelRole-chat");
    await app.waitFor("text:m-beta");
    await app.press("text:m-beta");

    await waitForDisk("chat 角色写入 custom:second/m-beta", async () => {
      const saved = await readDiskSettings(home);
      return saved.roles?.chat?.provider === "custom:second" && saved.roles?.chat?.model === "m-beta";
    });
    const afterPick = await readDiskSettings(home);
    expect(afterPick.roles.suggest).toEqual({ provider: "custom:test", model: "fake-model" });
    expect(afterPick.roles.continue).toEqual({ provider: "custom:test", model: "fake-model" });

    // 关掉设置页再进模型配置：下拉仍显示刚选的模型。
    await reopenModels(app);
    await app.waitUntil(() => app.texts().includes("m-beta"));
    expect(app.texts()).toContain("m-beta");

    // 选回「跟随默认」：只删 chat 的覆盖，其他角色不动。
    await app.press("id:modelRole-chat");
    await app.waitFor("text:跟随默认");
    await app.press("text:跟随默认");
    await waitForDisk("chat 覆盖被移除", async () => {
      const saved = await readDiskSettings(home);
      return saved.roles?.chat === undefined && saved.roles?.suggest?.model === "fake-model";
    });

    await closeSettings(app);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("模型配置页：连接测试打 /models 并显示成败原因，保存密钥进磁盘但界面不出现明文", async () => {
  const home = join("/tmp", `nsh-models-test-${randomUUID()}`);
  try {
    await writeSeedSettings(home);
    const app = await openShelf(home, {
      "GET https://provider-two.local/v1/models": {
        status: 200,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ data: [{ id: "model-a" }, { id: "model-b" }] }),
      },
      "GET https://bad.local/v1/models": {
        status: 401,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ error: { message: "bad key" } }),
      },
    });

    await openSettings(app, home, "providers");
    await app.waitFor("id:providerRow-custom:test");
    await scrollToBottom(app);

    await app.press("id:providerNew");
    await app.waitFor("id:providerName");
    await app.type("id:providerName", "二号新源");
    await app.type("id:providerBaseUrl", "https://provider-two.local/v1");
    await app.type("id:providerApiKey", "new-provider-key");
    // 接口地址合法后 500ms 防抖自动拉取模型，模型以 chip 展示。
    await app.waitFor("id:providerModel-model-a", { timeout: 5000 });
    await app.waitFor("id:providerModel-model-b");
    expect(app.shows("id:providerModelsLoading")).toBe(false);

    await app.press("id:providerTest");
    await app.waitFor("text:连接正常，2 个模型");
    expect(app.shows("id:providerTestOk")).toBe(true);
    const getModels = app.requests().filter((r: { url: string; method: string }) =>
      r.method === "GET" && r.url === "https://provider-two.local/v1/models");
    // 一次自动拉取、一次手动测试，两次都带同一个 Key。
    expect(getModels.length).toBeGreaterThanOrEqual(2);
    expect(getModels.every((r: { headers: Record<string, string> }) => r.headers.authorization === "Bearer new-provider-key")).toBe(true);

    // 改成会 401 的坏地址：显示失败原因，不再显示上次的成功提示。
    await app.clear("id:providerBaseUrl");
    await app.type("id:providerBaseUrl", "https://bad.local/v1");
    await app.press("id:providerTest");
    await app.waitFor("id:providerTestError");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("HTTP 401")));
    expect(app.shows("id:providerTestOk")).toBe(false);

    // 改回可用地址：等自动拉取结束（芯片回来）后再保存，此时保存钮恢复可点。
    await app.clear("id:providerBaseUrl");
    await app.type("id:providerBaseUrl", "https://provider-two.local/v1");
    await app.waitFor("id:providerModel-model-a", { timeout: 5000 });
    await app.press("id:providerSave");
    await app.waitUntil(() => !app.shows("id:providerName"));

    await waitForDisk("新服务商写入 settings.json", async () => {
      const saved = await readDiskSettings(home);
      const row = (saved.providers ?? []).find((p: { baseURL: string }) => p.baseURL === "https://provider-two.local/v1");
      return row !== undefined
        && row.name === "二号新源"
        && row.apiKey === "new-provider-key"
        && Array.isArray(row.models)
        && row.models.length === 2;
    });
    await app.waitUntil(() => app.texts().includes("二号新源"));

    // 密钥绝不作为可见文本出现；列表把接口地址、模型名与 Key 状态分行展示。
    expect(app.texts().some((t: string) => t.includes("new-provider-key"))).toBe(false);
    expect(app.texts().includes("Key 已保存")).toBe(true);
    expect(app.texts().includes("未填 Key")).toBe(true);
    expect(app.texts().includes("https://nokey.local/v1")).toBe(true);
    // 提供商表格默认收起模型，点开行后显示该服务商的模型。
    await app.press("id:providerRow-custom:nokey");
    await app.waitFor("id:providerModelName-custom:nokey-m-nokey");
    expect(app.texts().includes("m-nokey")).toBe(true);

    await closeSettings(app);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("模型配置页：编辑服务商留空密钥保留原 Key，删除服务商经确认后移除并释放其角色", async () => {
  const home = join("/tmp", `nsh-models-edit-del-${randomUUID()}`);
  try {
    await writeSeedSettings(home);
    await seedBookForEntry(home);
    const app = await openShelf(home);

    await openSettings(app, home, "providers");
    await app.waitFor("id:providerRow-custom:second");
    await scrollToBottom(app);

    // 编辑：密钥框留空，保存后原 Key 不被抹掉。
    await app.press("id:providerEdit-custom:second");
    await app.waitUntil(() => app.value("id:providerBaseUrl") === "https://second-llm.local/v1");
    expect(app.value("id:providerApiKey")).toBe("");
    await app.clear("id:providerName");
    await app.type("id:providerName", "二号改名");
    await scrollToBottom(app);
    await app.press("id:providerSave");

    await waitForDisk("改名且保留原 apiKey", async () => {
      const saved = await readDiskSettings(home);
      const row = (saved.providers ?? []).find((p: { id: string }) => p.id === "custom:second");
      return row?.name === "二号改名" && row?.apiKey === "second-key";
    });

    // 把 chat 指到 custom:second（模型配置分页），验证删除后角色覆盖一并释放。
    await app.press("id:settingsNav-models");
    await app.waitFor("id:modelRole-chat");
    await app.press("id:modelRole-chat");
    await app.waitFor("text:m-alpha");
    await app.press("text:m-alpha");
    await waitForDisk("chat 指向 custom:second", async () => {
      const saved = await readDiskSettings(home);
      return saved.roles?.chat?.provider === "custom:second";
    });

    await app.press("id:settingsNav-providers");
    await app.waitFor("id:providerRow-custom:second");
    await scrollToBottom(app);
    await app.press("id:providerDelete-custom:second");
    await app.waitFor("id:providerDeleteConfirm-custom:second");
    const stillThere = await readDiskSettings(home);
    expect((stillThere.providers ?? []).some((p: { id: string }) => p.id === "custom:second")).toBe(true);

    await app.press("id:providerDeleteConfirm-custom:second");
    await waitForDisk("服务商移除且 chat 覆盖释放", async () => {
      const saved = await readDiskSettings(home);
      const exists = (saved.providers ?? []).some((p: { id: string }) => p.id === "custom:second");
      return !exists && saved.roles?.chat === undefined && saved.roles?.suggest?.provider === "custom:test";
    });
    await app.waitUntil(() => !app.texts().includes("二号改名"));

    await closeSettings(app);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("设置页通用分栏：自动保存与卡片风格写进 Storage，书库目录经路径框/选择目录弹窗选目录落盘（锚点跟随原版选目录即存）", async () => {
  const home = join("/tmp", `nsh-app-settings-${randomUUID()}`);
  try {
    await writeSeedSettings(home);
    const altLibrary = join(home, "alt-library");
    await ensureDir(altLibrary);

    const app = await openShelf(home);
    await openSettings(app, home, "general");

    await app.press("id:autoSave60000");
    await app.waitUntil(() => app.storage()["planar.autoSaveMs"] === "60000");
    expect(app.storage()["planar.autoSaveMs"]).toBe("60000");

    await app.press("id:autoSave30000");
    await app.waitUntil(() => app.storage()["planar.autoSaveMs"] === "30000");
    expect(app.storage()["planar.autoSaveMs"]).toBe("30000");

    await app.press("id:cardStyleGame");
    await app.waitUntil(() => app.storage()["planar.cardStyle"] === "game");
    expect(app.storage()["planar.cardStyle"]).toBe("game");

    await app.press("id:cardStylePrint");
    await app.waitUntil(() => app.storage()["planar.cardStyle"] === "print");
    expect(app.storage()["planar.cardStyle"]).toBe("print");

    // 锚点跟随原版 settings.js:164-174：存书目录不再手打路径，而是点击路径框或「选择目录」弹出目录选择器、选完即存。
    const homeBase = home.slice(home.lastIndexOf("/") + 1);
    const pickDirInSettings = async (targetName: string): Promise<void> => {
      await app.press("id:libraryChoose");
      await app.waitFor("id:filePickerDialog");
      // 锚点跟随新默认尺寸：选择目录器为紧凑独立窗口 840×540，内容铺满、标题距顶约 24px。
      const dialogBox = app.layout("id:filePickerDialog")!;
      const pickerBox = app.layout("id:filePicker")!;
      const titleBox = app.layout("id:filePickerDialogTitle")!;
      expect(dialogBox.width).toBe(840);
      expect(dialogBox.height).toBe(540);
      // 锚点跟随原生 1px 外框：flush 内容区位于外框内侧，左右各内缩 1px（横向差 <=1，总宽差 <=2）。
      expect(Math.abs(pickerBox.x - dialogBox.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(pickerBox.width - dialogBox.width)).toBeLessThanOrEqual(2);
      expect(titleBox.y - dialogBox.y).toBeGreaterThan(22);
      expect(pickerBox.y - dialogBox.y).toBeGreaterThanOrEqual(80);
      await app.press(`text:${homeBase}`);
      await app.waitFor(`id:filePicker >> text:${targetName}`);
      await app.press(`id:filePicker >> text:${targetName}`);
      await app.waitFor(`id:filePicker >> text:打开`);
      await app.press(`id:filePicker >> text:打开`);
      await app.waitUntil(() => !app.shows("id:filePickerDialog"));
    };

    // 选择 altLibrary 文件夹后 settings.json 落盘，路径按钮文字同步更新。
    await pickDirInSettings("alt-library");
    await waitForDisk("library 字段写入 altLibrary", async () => {
      return (await readDiskSettings(home)).library === altLibrary;
    });
    await app.waitUntil(() => app.texts().includes(altLibrary));
    expect(app.shows("id:libraryPathInput")).toBe(false);

    // 通过路径框（.st-library-path 按钮）再次打开选择器切到另一个已建目录 thirdLibrary，验证两个入口等效且二次切换仍写盘。
    const thirdLibrary = join(home, "third-library");
    await ensureDir(thirdLibrary);
    await app.press("id:libraryPathCurrent");
    await app.waitFor("id:filePickerDialog");
    await app.press(`text:${homeBase}`);
    await app.waitFor(`id:filePicker >> text:third-library`);
    await app.press(`id:filePicker >> text:third-library`);
    await app.waitFor(`id:filePicker >> text:打开`);
    await app.press(`id:filePicker >> text:打开`);
    await app.waitUntil(() => !app.shows("id:filePickerDialog"));
    await waitForDisk("library 字段切到 thirdLibrary", async () => {
      return (await readDiskSettings(home)).library === thirdLibrary;
    });
    await app.waitUntil(() => app.texts().includes(thirdLibrary));

    await closeSettings(app);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("模型配置页：下拉选项按原版规则——内置组名「内置模型」用预设名无尾注，自定义项用模型名并把模型 id 作尾注", async () => {
  const home = join("/tmp", `nsh-models-select-${randomUUID()}`);
  try {
    await writeSeedSettings(home);
    await seedBookForEntry(home);
    const app = await openShelf(home);

    await openSettings(app, home, "models");
    await app.waitFor("id:modelRole-chat");

    await app.press("id:modelRole-chat");
    await app.waitFor("text:内置模型");
    const roleTexts = app.texts();
    // 内置模型：分组「内置模型」，选项用共享预设名，不重复服务商名。
    expect(roleTexts).toContain("内置模型");
    expect(roleTexts).toContain("preset-3.0-flash");
    expect(roleTexts.some((t) => t.includes("Agnes · agnes-3.0-flash"))).toBe(false);

    // 自定义服务商：分组标题是服务商名，选项是模型名，不拼「服务商 · 模型」。
    expect(roleTexts).toContain("测试模型");
    expect(roleTexts).toContain("fake-model");
    expect(roleTexts.some((t) => t.includes("测试模型 · fake-model"))).toBe(false);

    // 选一个内置预设名，值应写回为 provider=agnes / model=agnes-3.0-flash。
    await app.press("text:preset-3.0-flash");
    await waitForDisk("chat 角色切到内置模型", async () => {
      const saved = await readDiskSettings(home);
      return saved.roles?.chat?.provider === "agnes" && saved.roles?.chat?.model === "agnes-3.0-flash";
    });

    // 关闭设置页再进入模型配置，选中的内置项显示为预设名而不是模型 id。
    await reopenModels(app);
    await app.waitUntil(() => app.texts().includes("preset-3.0-flash"));

    // 图像生成已合并到模型配置页：图像下拉同样用单分组规则，组名「内置模型」，选项为预设名。
    await scrollToBottom(app);
    await app.waitFor("id:imageSettingsPanel");
    await app.waitFor("id:imageModelSelect");
    await app.press("id:imageModelSelect");
    await app.waitFor("text:preset-image-2.1-flash");
    const imageTexts = app.texts();
    expect(imageTexts.some((t) => t.includes("Agnes"))).toBe(false);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("分段选择：轨道按内容自适应宽度，自动保存四个选项文字都不省略；切换后旧档退出选中态并移动滑块", async () => {
  const home = join("/tmp", `nsh-segmented-autosave-${randomUUID()}`);
  try {
    await writeSeedSettings(home);
    const app = await openShelf(home);
    await openSettings(app, home, "general");
    await app.waitFor("id:autoSaveSegmented");

    const rows = [
      ["30 秒", "autoSave30000"],
      ["1 分钟", "autoSave60000"],
      ["5 分钟", "autoSave300000"],
      ["10 分钟", "autoSave600000"],
    ] as const;
    for (const [label, id] of rows) {
      expect(app.texts()).toContain(label);
      const textBox = app.layout(`text:${label}`);
      expect(textBox!.clipped).toBe(false);
      const optionBox = app.layout(`id:${id}`)!;
      expect(Math.round(optionBox.width)).toBeGreaterThanOrEqual(Math.round(textBox!.width) + 15);
    }
    const track = app.layout("id:autoSaveSegmented")!;
    expect(track.width).toBeLessThan(256);
    expect(track.x + track.width).toBeLessThanOrEqual(1280 - 20);

    // 轨道/选项是圆矩形而非胶囊；选中滑块只有填充，不再叠第二圈描边（单层框）。
    const indicatorStyle = app.viewStyle("id:autoSaveSegmentedIndicator")!;
    expect(indicatorStyle.cornerRadii).toEqual([4, 4, 4, 4]);
    expect(indicatorStyle.boxShadow ?? null).toBe(null);
    expect(app.viewStyle("id:autoSave30000")!.cornerRadii).toEqual([4, 4, 4, 4]);

    expect(app.accessibility("id:autoSave300000")!.selected).toBe(true);
    const first = app.layout("id:autoSaveSegmentedIndicator")!;
    await app.press("id:autoSave60000");
    await app.wait(300);
    expect(app.accessibility("id:autoSave300000")!.selected).toBe(false);
    expect(app.accessibility("id:autoSave60000")!.selected).toBe(true);
    const second = app.layout("id:autoSaveSegmentedIndicator")!;
    expect(second.x).toBeLessThan(first.x);

    await app.press("id:autoSave600000");
    await app.wait(300);
    expect(app.accessibility("id:autoSave60000")!.selected).toBe(false);
    expect(app.accessibility("id:autoSave600000")!.selected).toBe(true);
    const third = app.layout("id:autoSaveSegmentedIndicator")!;
    expect(third.x).toBeGreaterThan(first.x);
    expect(third.width).toBeGreaterThan(0);
    await closeSettings(app);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("设置页入口：顶栏设置钮与目录抽屉「设置」都打开独立设置窗口，左侧五个分栏切换各自内容，关闭回主窗口", async () => {
  const home = join("/tmp", `nsh-settings-entry-${randomUUID()}`);
  try {
    await writeSeedSettings(home);
    await seedBookForEntry(home);
    const app = await openShelf(home);

    await openWrite(app, home);
    expect(app.shows("id:writeModelsOpen")).toBe(false);
    await app.press("id:rail-settings");
    await app.waitFor("id:settingsPage");
    await app.waitFor("id:settingsLayoutSidebar");
    expect(app.windowIds()).toEqual(["main", "settings"]);
    // 无标题框设置窗口不画系统红绿灯，关闭走详情头右上角的应用自绘关闭钮。
    expect(app.shows("id:settingsLayoutClose")).toBe(true);
    // 侧栏导航必须真实撑满剩余高度（不能只剩标题和折叠钮成空白）。
    expect(app.layout("id:settingsNavList")!.height).toBeGreaterThan(200);
    expect(app.layout("id:settingsNav-general")!.width).toBeGreaterThan(80);
    expect(app.layout("id:settingsNav-general")!.height).toBeGreaterThan(20);
    // 标题与内容之间、分组之间都不画分隔线，只靠间距区分。
    expect(app.viewStyle("id:settingsLayoutAppbar")!.borderWidths).toBe(undefined);
    // 主窗口保持写作页，不再被设置页整页替换。
    expect(app.shows("id:writePage")).toBe(true);
    expect(app.shows("id:generalSettingsPanel")).toBe(true);
    for (const label of ["通用", "版式", "快捷键", "模型配置", "提供商"]) {
      expect(app.texts()).toContain(label);
    }

    await app.press("id:settingsNav-typography");
    await app.waitFor("id:typographySettingsPanel");
    expect(app.shows("id:typePreview")).toBe(true);
    expect(app.shows("id:typeReset")).toBe(true);
    await app.press("id:settingsNav-shortcuts");
    await app.waitFor("id:shortcutsSettingsPanel");
    expect(app.shows("id:chords-reset")).toBe(true);

    await app.press("id:settingsNav-models");
    await app.waitFor("id:modelsDialog");
    expect(app.shows("id:generalSettingsPanel")).toBe(false);
    expect(app.viewStyle("id:modelGroup-suggest")!.borderWidths).toBe(undefined);
    await scrollToBottom(app);
    await app.waitFor("id:imageSettingsPanel");
    expect(app.shows("id:imageStyleSegmented")).toBe(true);
    await app.press("id:settingsNav-providers");
    await app.waitFor("id:providerSettingsPanel");
    expect(app.shows("id:providerNew")).toBe(true);

    await app.press("id:settingsNav-general");
    await app.waitFor("id:generalSettingsPanel");
    expect(app.shows("id:modelsDialog")).toBe(false);
    await closeSettings(app);

    // 设置窗口已开时再次点「设置」只聚焦同一窗口，不重复开窗。
    await app.press("id:rail-settings");
    await app.waitFor("id:settingsPage");
    expect(app.windowIds()).toEqual(["main", "settings"]);
    await closeSettings(app);

    // 常驻侧边栏底部工具列表有「设置」，点击进入同一个设置窗口，主窗口侧边栏保持展开。
    await app.waitFor("id:rail-settings");
    expect(app.accessibility("id:rail-settings")!.name).toBe("设置");
    await app.press("id:rail-settings");
    await app.waitFor("id:settingsPage");
    expect(app.windowIds()).toEqual(["main", "settings"]);
    expect(app.shows("id:railDrawerBody")).toBe(true);
    await app.press("id:settingsNav-models");
    await app.waitFor("id:modelsDialog");
    await closeSettings(app);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("设置页侧边栏：经典折叠结构——侧栏顶部可收起，收起后主内容区拉满并在标题栏左侧展开恢复", async () => {
  const home = join("/tmp", `nsh-settings-sidebar-collapse-${randomUUID()}`);
  try {
    await writeSeedSettings(home);
    await seedBookForEntry(home);
    const app = await openShelf(home);
    await openWrite(app, home);
    await app.press("id:rail-settings");
    await app.waitFor("id:settingsPage");
    await app.waitFor("id:settingsLayoutSidebar");

    const expandedDetail = app.layout("id:settingsLayoutDetail")!;
    expect(app.layout("id:settingsLayoutSidebar")!.width).toBe(200);
    // 与主界面一致：侧栏与主面板零间距紧贴，主面板外框宽 = 860 - 200 = 660，边框由覆盖层绘制。
    expect(expandedDetail.width).toBe(660);
    expect(app.viewStyle("id:settingsDetailFrame")!.borderWidths).toEqual([1, 1, 1, 1]);
    expect(app.viewStyle("id:settingsLayoutDetail")!.cornerRadii).toEqual([16, 16, 16, 16]);
    expect(app.shows("id:settingsSidebarCollapse")).toBe(true);
    expect(app.shows("id:settingsSidebarExpand")).toBe(false);

    // 点侧栏顶部折叠钮：侧栏整列收起，主内容区占满窗口宽度；展开钮移到主标题栏左侧。
    await app.press("id:settingsSidebarCollapse");
    await app.waitUntil(() => !app.shows("id:settingsLayoutSidebar"));
    await app.waitFor("id:settingsSidebarExpand");
    expect(app.layout("id:settingsLayoutDetail")!.width).toBe(860); // 收起侧栏后主面板占满窗口宽（与主界面齐平逻辑一致）
    expect(app.layout("id:settingsLayoutDetail")!.width).toBeGreaterThan(expandedDetail.width);
    // 点标题栏左侧展开钮：侧栏恢复，主内容区回到 660 宽，展开钮消失，可继续切换分页。
    await app.press("id:settingsSidebarExpand");
    await app.waitFor("id:settingsLayoutSidebar");
    expect(app.shows("id:settingsSidebarExpand")).toBe(false);
    expect(app.layout("id:settingsLayoutDetail")!.width).toBe(expandedDetail.width);
    await app.press("id:settingsNav-typography");
    await app.waitFor("id:typographySettingsPanel");
    await closeSettings(app);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

