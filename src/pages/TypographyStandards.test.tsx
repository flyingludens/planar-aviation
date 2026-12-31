/**
 * 字体规范回归：
 * - 设置页与全部弹窗组件的文本节点必须显式使用统一界面字体；
 * - 计算样式按统一字阶：窗口标题 24/32 600、分组标题 16/24 600、字段标签 13/18 500、
 *   正文 13/20 400、说明 12/18 400，不再出现 11px、14/16 行高或 20.8 行高。
 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook } from "../data/store.js";
import { ensureDir, readTextFile, removePath, writeFileAtomic } from "../data/io.js";
import { UI_FONT } from "../components/ui-tokens";
import {
  CTX_BODY_FONT,
  CTX_BODY_LH,
  CTX_LABEL_LH,
  CTX_LABEL_SIZE,
  CTX_VERSION_TIME_LH,
  CTX_VERSION_TIME_SIZE,
  CTX_VERSION_TITLE_LH,
  CTX_VERSION_TITLE_SIZE,
  NOTES_INPUT_LH,
} from "../components/dialog-layout";

const AFFECTED_FILES = [
  "src/components/TitlelessWindow.tsx",
  "src/components/ConfirmDialog.tsx",
  "src/components/ExportDialog.tsx",
  "src/components/AboutDialog.tsx",
  "src/components/NewBookDialog.tsx",
  "src/components/NotesDialog.tsx",
  "src/components/FilePickerDialog.tsx",
  "src/components/ContextDialog.tsx",
  "src/components/ModelProviderDialog.tsx",
  "src/components/board/NewCardDialog.tsx",
  "src/components/board/OverviewPage.tsx",
  "src/components/board/WritingStylesPage.tsx",
  "src/components/settings/GeneralSettingsPanel.tsx",
  "src/components/settings/TypographySettingsPanel.tsx",
  "src/components/settings/ShortcutsSettingsPanel.tsx",
  "src/components/settings/ModelSettingsPanel.tsx",
  "src/components/settings/ImageSettingsPanel.tsx",
  "src/components/settings/ProviderSettingsPanel.tsx",
  "src/components/settings/settings-panel.tsx",
  "src/pages/SettingsPage.tsx",
];

test("字体规范静态检查：设置页与弹窗的全部 Text 节点都显式使用 UI_FONT，不再出现非规范字阶", async () => {
  for (const file of AFFECTED_FILES) {
    const text = String(await readTextFile(file));
    const nodes = [...text.matchAll(/<Text\b[\s\S]*?<\/Text>/g)].map((match) => match[0]);
    for (const node of nodes) {
      const styledByShared =
        node.includes("style={SETTINGS_TITLE_STYLE}")
        || node.includes("style={SAVED_STYLE}");
      if (!(styledByShared || node.includes("fontFamily: UI_FONT"))) {
        throw new Error(file + " 有 Text 未使用 UI_FONT");
      }
      expect(styledByShared || node.includes("fontFamily: UI_FONT")).toBe(true);
    }
    if (text.includes("lineHeight: 20.8")) throw new Error(file + " 仍有 20.8 行高");
    if (text.includes("fontSize: 11")) throw new Error(file + " 仍有 11px 字号");
    expect(text.includes("lineHeight: 20.8")).toBe(false);
    expect(text.includes("fontSize: 11")).toBe(false);
  }
  expect(NOTES_INPUT_LH).toBe(20);
  expect(CTX_LABEL_SIZE).toBe(13);
  expect(CTX_LABEL_LH).toBe(18);
  expect(CTX_BODY_FONT).toBe(13);
  expect(CTX_BODY_LH).toBe(20);
  expect(CTX_VERSION_TITLE_SIZE).toBe(13);
  expect(CTX_VERSION_TITLE_LH).toBe(20);
  expect(CTX_VERSION_TIME_SIZE).toBe(12);
  expect(CTX_VERSION_TIME_LH).toBe(18);
});

const seedHome = async (home: string): Promise<string> => {
  const base = join(home, ".dsh", "storywriting");
  const libDir = join(base, "library");
  await ensureDir(libDir);
  await writeFileAtomic(join(base, "settings.json"), JSON.stringify({
    library: libDir,
    providers: [{
      id: "custom:type",
      name: "字体测试源",
      baseURL: "https://font.test/v1",
      models: ["font-model"],
      apiKey: "font-key",
    }],
    roles: {
      chat: { provider: "custom:type", model: "font-model" },
      suggest: { provider: "custom:type", model: "font-model" },
      continue: { provider: "custom:type", model: "font-model" },
      mosaic: { provider: "custom:type", model: "font-model" },
    },
  }));
  const created = await createBook(libDir, "字体规范书");
  return created.folder;
};

const openApp = async (home: string) => open("../../App.tsx", {
  width: 1280,
  height: 860,
  platform: "macos",
  storage: { "dsh.storywriting.welcomeSeen": "1" },
  modules: { os: { homedir: home } },
});

const expectType = (
  app: any,
  selector: string,
  size: number,
  lineHeight: number,
  fontWeight: number,
): void => {
  const style = app.spanStyle(selector);
  expect(style.fontFamily).toBe(UI_FONT);
  expect(style.fontSize).toBe(size);
  expect(style.lineHeight).toBe(lineHeight);
  expect(style.fontWeight).toBe(fontWeight);
};

test("字体规范渲染：设置页、提供商表格与随笔/上下文弹窗按统一字阶显示", async () => {
  const home = join("/tmp", "nsh-typography-" + randomUUID());
  try {
    const folder = await seedHome(home);
    const app = await openApp(home);
    await app.waitFor("id:shelfPage");
    await app.waitFor("id:shelfBook-" + folder);
    await app.press("id:shelfBook-" + folder);
    await app.waitFor("id:writePage");

    // 设置页：窗口标题 24/32 600，分组标题 16/24 600，字段标签 13/18 500。
    await app.press("id:rail-settings");
    await app.waitFor("id:settingsPage");
    expectType(app, "id:settingsLayoutAppbar >> text:通用", 24, 32, 400);
    expectType(app, "text:默认存书目录", 16, 24, 400);
    expectType(app, "text:自动保存", 13, 18, 400);

    // 提供商页：页内编辑页标题沿用分组标题字阶；表单标签、表格模型名分别走标签与正文。
    await app.press("id:settingsNav-providers");
    await app.waitFor("id:providerRow-custom:type");
    await app.press("id:providerNew");
    await app.waitFor("id:providerName");
    // 需求更新：添加提供商改为独立弹窗窗口，标题走窗口标题字阶 24/32 400，字段标签仍 13/18 400。
    expectType(app, "id:modelProviderDialog >> text:添加提供商", 24, 32, 400);
    expectType(app, "id:modelProviderDialog >> text:接口地址 >> nth=0", 13, 18, 400);
    await app.press("id:providerCancel");
    await app.waitUntil(() => !app.shows("id:providerName"));
    await app.press("id:providerRow-custom:type");
    await app.waitFor("id:providerModelName-custom:type-font-model");
    expectType(app, "id:modelGroup-providers >> text:font-model", 13, 20, 400);
    await app.press("id:settingsLayoutClose");
    await app.waitUntil(() => !app.windowIds().includes("settings"));

    // 随笔弹窗：窗口标题 24/32 600，空态正文 13/20 400。
    await app.press("id:writeNotesOpen");
    await app.waitFor("id:notesDialog");
    // 弹窗标题距窗口顶部保留 24px 内边距，不贴顶。
    const notesBox = app.layout("id:notesDialog")!;
    const notesTitle = app.layout("id:notesDialogTitle")!;
    expect(notesTitle.y - notesBox.y).toBeGreaterThan(22);
    expectType(app, "id:notesDialog >> text:还没有随笔。", 13, 20, 400);
    await app.press("id:notesCancel");
    await app.waitUntil(() => !app.shows("id:notesSave"));

    // 关于弹窗：静态标题走窗口标题字阶，行正文走 13/20 400。
    if (!app.shows("id:rail-about")) {
      await app.press("id:writeRailToggle");
    }
    await app.waitFor("id:rail-about");
    await app.press("id:rail-about");
    await app.waitFor("id:aboutDialog");
    expectType(app, "id:aboutDialog >> text:关于", 24, 32, 400);
    expectType(app, "id:aboutDialog >> text:Planar Aviation", 22, 28, 400);
    await app.press("id:aboutDialogClose");
    await app.waitUntil(() => !app.shows("id:aboutDialog"));

    // 上下文弹窗：详情标题 16/24 600，标签 13/18 500，正文 13/20 400。
    if (!app.shows("id:settingsPage")) {
      if (!app.shows("id:rail-settings")) {
        await app.press("id:writeRailToggle");
        await app.waitFor("id:rail-settings");
      }
      await app.press("id:rail-settings");
      await app.waitFor("id:settingsPage");
    }
    await app.press("id:settingsNav-context");
    await app.waitFor("id:contextDialog");
    await app.waitFor("id:contextPartTab-bookMeta");
    expectType(app, "id:contextDetailHeader >> text:系统提示词", 16, 24, 400);
    expectType(app, "id:contextDialog >> text:官方版本", 13, 18, 400);

    // 新建副本弹窗沿用同一套无标题窗口与字体设置。
    await app.press("id:contextNewCopy");
    await app.waitFor("id:contextCopyDialog");
    await app.press("id:contextCopyCancel");
    await app.press("id:settingsLayoutClose");
    await app.waitUntil(() => !app.shows("id:settingsLayoutClose"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
