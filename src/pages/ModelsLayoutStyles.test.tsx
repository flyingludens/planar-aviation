/**
 * 设置页「模型」相关分页回归：
 * - 左栏拆分为 通用 / 版式 / 快捷键 / 模型配置 / 提供商；
 * - 模型配置（四角色）与图像生成合并在一页，同为 340 宽同左缘、组间 16、图像类型行高 32 标签宽 52；
 * - 只有内置生图服务时不显示无意义的「服务」分段，有自定义生图服务时才出现；
 * - 提供商表格一行一个提供商，点击展开模型开关，添加/编辑进入页内配置页。
 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook } from "../data/store.js";
import { ensureDir, removePath, writeFileAtomic } from "../data/io.js";

const HOVER_HEX = "#2b2b2dff";
const ACCENT_HEX = "#c3272bff";
const ACCENT_HOVER_HEX = "#c8383cff";
const SETTINGS_W = 340;
const GROUP_GAP = 16;

const isTransparent = (color: unknown): boolean =>
  color === undefined || color === null || color === "" || color === "transparent" || color === "#00000000";

const seedModelsWorkspace = async (home: string, imageProvider = false): Promise<string> => {
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  await ensureDir(join(home, ".dsh", "storywriting"));
  const providers: any[] = [
    {
      id: "custom:test",
      name: "测试模型",
      baseURL: "https://fake-llm.local/v1",
      models: ["fake-model"],
      apiKey: "test-key",
    },
    {
      id: "custom:nokey",
      name: "无密钥源",
      baseURL: "https://nokey.local/v1",
      models: ["m-nokey"],
    },
  ];
  if (imageProvider) {
    providers.push({
      id: "custom:draw",
      name: "自绘模型",
      kind: "image",
      baseURL: "https://draw.local/v1",
      models: ["draw-1"],
      apiKey: "draw-key",
    });
  }
  await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({
    library: libDir,
    providers,
    roles: {
      chat: { provider: "custom:test", model: "fake-model" },
      suggest: { provider: "custom:test", model: "fake-model" },
      continue: { provider: "custom:test", model: "fake-model" },
      mosaic: { provider: "custom:test", model: "fake-model" },
    },
  }));
  const created = await createBook(libDir, "模型样式书");
  return created.folder;
};

const openSettingsWindow = async (home: string, folder: string, section: "models" | "providers"): Promise<any> => {
  const app = await open("../../App.tsx", {
    width: 1280,
    height: 860,
    platform: "macos",
    storage: { "dsh.storywriting.welcomeSeen": "1" },
    modules: { os: { homedir: home } },
  });
  await app.waitFor("id:shelfPage");
  await app.waitFor(`id:shelfBook-${folder}`);
  await app.press(`id:shelfBook-${folder}`);
  await app.waitFor("id:writePage");
  await app.press("id:rail-settings");
  await app.waitFor("id:settingsPage");
  await app.press(`id:settingsNav-${section}`);
  await app.waitFor(section === "models" ? "id:modelsDialog" : "id:providerSettingsPanel");
  return app;
};

const closeSettingsWindow = async (app: any): Promise<void> => {
  if (app.windowIds().includes("settings")) {
    await app.press("id:settingsLayoutClose");
    await app.waitUntil(() => !app.windowIds().includes("settings"));
  }
  await app.waitFor("id:writePage");
};

const scrollSettingsToBottom = async (app: any): Promise<void> => {
  for (let i = 0; i < 16; i++) {
    await app.scroll("id:settingsLayoutBody", -60).catch(() => {});
  }
};

const hoverBg = async (app: any, id: string, awayId: string): Promise<string> => {
  await app.hover(`id:${awayId}`);
  await app.wait(260);
  expect(isTransparent(app.viewStyle(`id:${id}`).backgroundColor)).toBe(true);
  await app.hover(`id:${id}`);
  await app.wait(260);
  const color = app.viewStyle(`id:${id}`).backgroundColor;
  await app.hover(`id:${awayId}`);
  await app.wait(260);
  expect(isTransparent(app.viewStyle(`id:${id}`).backgroundColor)).toBe(true);
  return color;
};

test("模型相关分页布局：模型配置四组与图像生成同宽同左缘，组间 16，只有内置生图服务时不显示服务分段", async () => {
  const home = join("/tmp", `nsh-models-layout-${randomUUID()}`);
  try {
    const folder = await seedModelsWorkspace(home);
    const app = await openSettingsWindow(home, folder, "models");
    await app.waitFor("id:modelGroup-mosaic");

    // 模型配置页只承载四个角色。
    const roleIds = ["modelGroup-continue", "modelGroup-suggest", "modelGroup-chat", "modelGroup-mosaic"];
    const roleBoxes = roleIds.map((id) => app.layout(`id:${id}`)!);
    for (let i = 0; i < roleBoxes.length; i++) {
      const box = roleBoxes[i];
      expect(box).not.toBeNull();
      expect(Math.abs(box.width - SETTINGS_W)).toBeLessThan(0.6);
      expect(Math.abs(box.x - roleBoxes[0].x)).toBeLessThan(0.01);
      if (i > 0) {
        const gap = box.y - (roleBoxes[i - 1].y + roleBoxes[i - 1].height);
        expect(gap).toBeGreaterThan(GROUP_GAP - 0.6);
        expect(gap).toBeLessThan(GROUP_GAP + 0.6);
      }
    }
    expect(app.shows("id:modelGroup-providers")).toBe(false);

    // 图像生成已合并进模型配置页，紧接在四个角色组之后，同宽同左缘，组间距 16。
    await scrollSettingsToBottom(app);
    await app.waitFor("id:imageSettingsPanel");
    await app.waitFor("id:modelGroup-image");
    const imageBox = app.layout("id:modelGroup-image")!;
    const lastRole = roleBoxes[roleBoxes.length - 1];
    expect(Math.abs(imageBox.width - SETTINGS_W)).toBeLessThan(0.6);
    expect(Math.abs(imageBox.x - roleBoxes[0].x)).toBeLessThan(0.01);
    const imageGap = imageBox.y - (lastRole.y + lastRole.height);
    expect(imageGap).toBeGreaterThan(GROUP_GAP - 0.6);
    expect(imageGap).toBeLessThan(GROUP_GAP + 0.6);

    // 只有内置生图服务：整行「服务 / 内置模型」都不渲染。
    expect(app.shows("id:imageProviderRow")).toBe(false);
    expect(app.texts()).not.toContain("服务");
    expect(app.texts()).not.toContain("内置模型");
    expect(app.layout("id:imageModelLabel")!.width).toBe(64);
    expect(app.layout("id:imageStyleRow")!.height).toBe(32);
    expect(app.layout("id:imageStyleLabel")!.width).toBe(64);

    // 自定义模型独立成页：服务商行与设置列同宽，名称、地址、模型与 Key 状态都呈现。
    await app.press("id:settingsNav-providers");
    await app.waitFor("id:providerSettingsPanel");
    await app.waitFor("id:modelGroup-providers");
    const groupBox = app.layout("id:modelGroup-providers")!;
    expect(groupBox.width).toBeGreaterThan(SETTINGS_W);
    expect(Math.abs(groupBox.x - roleBoxes[0].x)).toBeLessThan(0.01);
    const row = app.layout("id:providerRow-custom:test")!;
    expect(row).not.toBeNull();
    expect(Math.abs(row.width - groupBox.width)).toBeLessThan(0.6);
    expect(app.texts()).toContain("测试模型");
    expect(app.texts()).toContain("对话模型");
    expect(app.texts()).toContain("https://fake-llm.local/v1");
    expect(app.texts()).toContain("Key 已保存");
    expect(app.texts()).toContain("未填 Key");
    // 点击一行展开该提供商的模型列表。
    await app.press("id:providerRow-custom:test");
    await app.waitFor("id:providerModels-custom:test");
    await app.waitFor("id:providerModelName-custom:test-fake-model");
    expect(app.texts()).toContain("fake-model");
    await closeSettingsWindow(app);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("生图服务分段：存在自定义生图服务商时才显示，选项文字完整且切换后旧档退出选中态", async () => {
  const home = join("/tmp", `nsh-models-image-provider-${randomUUID()}`);
  try {
    const folder = await seedModelsWorkspace(home, true);
    const app = await openSettingsWindow(home, folder, "models");
    await scrollSettingsToBottom(app);
    await app.waitFor("id:imageProviderRow");
    await app.waitFor("id:imageProviderSegmented");
    await app.wait(200);

    const segmented = app.layout("id:imageProviderSegmented")!;
    const row = app.layout("id:imageProviderRow")!;
    expect(row.height).toBe(32);
    expect(segmented.width).toBeLessThan(SETTINGS_W - 52);
    const options = ["内置模型", "自绘模型"];
    for (const label of options) {
      expect(app.texts()).toContain(label);
      const optionBox = app.layout(`label:${label}`)!;
      const textBox = app.layout(`id:imageProviderSegmented >> text:${label}`)!;
      expect(optionBox.clipped).toBe(false);
      expect(optionBox.width).toBeGreaterThanOrEqual(textBox.width + 15);
    }
    expect(app.accessibility("label:内置模型")!.selected).toBe(true);
    expect(app.accessibility("label:自绘模型")!.selected).toBe(false);
    const before = app.layout("id:imageProviderSegmentedIndicator")!;

    await app.press("label:自绘模型");
    await app.wait(300);
    expect(app.accessibility("label:内置模型")!.selected).toBe(false);
    expect(app.accessibility("label:自绘模型")!.selected).toBe(true);
    const after = app.layout("id:imageProviderSegmentedIndicator")!;
    expect(after.x).toBeGreaterThan(before.x);

    await app.press("label:内置模型");
    await app.wait(300);
    const back = app.layout("id:imageProviderSegmentedIndicator")!;
    expect(back.x).toBe(before.x);
    await closeSettingsWindow(app);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("自定义模型页悬停：添加/编辑/删除、弹窗测试/取消/保存、删除确认都有悬停底色且不改布局", async () => {
  const home = join("/tmp", `nsh-models-hover-${randomUUID()}`);
  try {
    const folder = await seedModelsWorkspace(home);
    const app = await openSettingsWindow(home, folder, "providers");
    await app.waitFor("id:providerRow-custom:test");
    await app.waitFor("id:providerRow-custom:nokey");
    await scrollSettingsToBottom(app);

    // 自定义模型页：添加模型与最后一行服务商的两个文字按钮。
    expect(await hoverBg(app, "providerNew", "providerRow-custom:test")).toBe("#ffffff14");
    expect(await hoverBg(app, "providerEdit-custom:nokey", "providerRow-custom:test")).toBe("#ffffff14");
    expect(await hoverBg(app, "providerDelete-custom:nokey", "providerRow-custom:test")).toBe("#ffffff14");

    // 服务商弹窗：文字按钮悬停 #ffffff14；保存钮默认朱红、悬停深朱红。
    await app.press("id:providerNew");
    await app.waitFor("id:providerName");
    await app.hover("id:providerKind");
    await app.wait(260);
    expect(app.viewStyle("id:providerSave").backgroundColor).toBe(ACCENT_HEX);
    expect(await hoverBg(app, "providerTest", "providerKind")).toBe("#ffffff14");
    expect(await hoverBg(app, "providerCancel", "providerKind")).toBe("#ffffff14");

    await app.hover("id:providerKind");
    await app.wait(260);
    expect(app.viewStyle("id:providerSave").backgroundColor).toBe(ACCENT_HEX);
    const saveLayout = app.layout("id:providerSave")!;
    await app.hover("id:providerSave");
    await app.wait(260);
    expect(app.viewStyle("id:providerSave").backgroundColor).toBe(ACCENT_HOVER_HEX);
    const hoveredLayout = app.layout("id:providerSave")!;
    expect(hoveredLayout.x).toBe(saveLayout.x);
    expect(hoveredLayout.y).toBe(saveLayout.y);
    expect(hoveredLayout.width).toBe(saveLayout.width);
    expect(hoveredLayout.height).toBe(saveLayout.height);
    await app.hover("id:providerKind");
    await app.wait(260);
    expect(app.viewStyle("id:providerSave").backgroundColor).toBe(ACCENT_HEX);

    await app.press("id:providerCancel");
    await app.waitUntil(() => !app.shows("id:providerName"));

    // 删除确认框：取消是文字钮，确认是危险红钮。
    await app.press("id:providerDelete-custom:nokey");
    await app.waitFor("id:providerDeleteConfirm-custom:nokey");
    await app.hover("id:providerDeleteDialog");
    await app.wait(260);
    expect(app.viewStyle("id:providerDeleteConfirm-custom:nokey").backgroundColor).toBe("#c3272bff");
    await app.hover("id:providerDeleteConfirm-custom:nokey");
    await app.wait(260);
    expect(app.viewStyle("id:providerDeleteConfirm-custom:nokey").backgroundColor).toBe(ACCENT_HOVER_HEX);
    await app.hover("id:providerDeleteDialog");
    await app.wait(260);
    expect(app.viewStyle("id:providerDeleteConfirm-custom:nokey").backgroundColor).toBe("#c3272bff");
    expect(await hoverBg(app, "providerDeleteCancel-custom:nokey", "providerDeleteDialog")).toBe("#ffffff14");

    // 取消后不删除，服务商仍在列表里。
    await app.press("id:providerDeleteCancel-custom:nokey");
    await app.waitUntil(() => !app.shows("id:providerDeleteConfirm-custom:nokey"));
    expect(app.shows("id:providerRow-custom:nokey")).toBe(true);
    await closeSettingsWindow(app);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
