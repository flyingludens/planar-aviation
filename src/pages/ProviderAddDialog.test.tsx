/** 添加/编辑提供商独立弹窗：独立原生窗口挂在设置上层，下方提供商表格不被替换。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath, writeFileAtomic } from "../data/io.js";

test("点击添加与编辑提供商均打开独立原生窗口弹窗，下方表格保持显示，取消后弹窗关闭设置仍在", async () => {
  const home = join("/tmp", "provider-dialog-" + randomUUID());
  try {
    const libDir = join(home, ".dsh", "storywriting", "library");
    await ensureDir(libDir);
    await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({
      library: libDir,
      providers: [{ id: "custom:existing", name: "已有服务商", baseURL: "https://existing.local/v1", models: ["m1"], apiKey: "k" }],
      roles: {},
    }));
    const created = await createBook(libDir, "提供商弹窗书");
    const first = await readBook(libDir, created.folder);
    await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "正文" }] } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
    const app = await open("../../App.tsx", { width: 1280, height: 860, platform: "macos", storage: { "dsh.storywriting.welcomeSeen": "1" }, modules: { os: { homedir: home } } });
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + created.folder);
    await app.waitFor("id:renderedLayerView");
    if (!app.shows("id:rail-settings")) await app.press("id:writeRailToggle");
    await app.waitFor("id:rail-settings");
    await app.press("id:rail-settings");
    await app.waitFor("id:settingsPage");
    await app.press("id:settingsNav-providers");
    await app.waitFor("id:providerRow-custom:existing");

    await app.press("id:providerNew");
    await app.waitFor("id:providerName");
    const winIds = app.windowIds();
    expect(winIds.includes("settings")).toBe(true);
    expect(winIds.includes("dialog-model-provider")).toBe(true);
    // 下方提供商表格不被替换、添加按钮仍挂载着
    expect(app.shows("id:providerNew")).toBe(true);
    expect(app.shows("id:providerRow-custom:existing")).toBe(true);
    const titleSpan = app.spanStyle("id:modelProviderDialog >> text:添加提供商");
    expect(titleSpan.fontSize).toBe(24);
    expect(titleSpan.lineHeight).toBe(32);

    await app.press("id:providerCancel");
    await app.waitUntil(() => !app.shows("id:providerName"));
    expect(app.windowIds().includes("dialog-model-provider")).toBe(false);
    expect(app.windowIds().includes("settings")).toBe(true);

    // 编辑现有提供商同样走独立弹窗
    await app.press("id:providerEdit-custom:existing");
    await app.waitFor("id:providerName");
    expect(app.windowIds().includes("dialog-model-provider")).toBe(true);
    expect(String(app.value("id:providerName"))).toBe("已有服务商");
    expect(app.texts("id:modelProviderDialog").join("")).toContain("编辑提供商");
    await app.press("id:providerCancel");
    await app.waitUntil(() => !app.shows("id:providerName"));
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});