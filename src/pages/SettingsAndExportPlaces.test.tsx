/** 快捷键/版式页无重复标题、按钮在日夜双主题下清晰可见、导出位置下拉为常见系统目录。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath, writeFileAtomic } from "../data/io.js";

interface Rgb { r: number; g: number; b: number; a: number }
function parseColor(s: string | null | undefined): Rgb {
  const v = String(s ?? "").trim();
  if (v.startsWith("#")) {
    const h = v.slice(1);
    if (h.length === 8) return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: parseInt(h.slice(6, 8), 16) / 255 };
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
  }
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/.exec(v);
  if (m) return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
  return { r: 0, g: 0, b: 0, a: 1 };
}
function over(fg: Rgb, bg: Rgb): Rgb {
  return { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 };
}
function lum(c: Rgb): number {
  const f = (x: number) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}
function contrast(a: Rgb, b: Rgb): number {
  const l1 = lum(a), l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test("快捷键与版式页去掉重复标题，键帽和恢复按钮在深色/浅色下都有清晰底色与描边", async () => {
  const home = join("/tmp", "nsh-shortcut-vis-" + randomUUID());
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({ library: libDir }));
  const created = await createBook(libDir, "按钮可见性书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "正文。" }] } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });

  try {
    for (const mode of ["dark", "light"] as const) {
      const app = await open("../../App.tsx", {
        width: 1280, height: 860, platform: "macos",
        storage: { "dsh.storywriting.welcomeSeen": "1", "dsh.storywriting.appearance": mode },
        modules: { os: { homedir: home } },
      });
      await app.waitFor("id:shelfPage");
      await app.press("id:shelfBook-" + created.folder);
      await app.waitFor("id:renderedLayerView");
      if (!app.shows("id:rail-settings")) await app.press("id:writeRailToggle");
      await app.waitFor("id:rail-settings");
      await app.press("id:rail-settings");
      await app.waitFor("id:settingsPage");
      await app.press("id:settingsNav-shortcuts");
      await app.waitFor("id:shortcutsSettingsPanel");

      // 面板内部不再重复出现「快捷键」组标题，顶栏标题仍是快捷键
      expect(app.texts("id:shortcutsSettingsPanel").join("").includes("快捷键")).toBe(false);
      expect(app.texts("id:settingsPageTitle")).toContain("快捷键");

      const pageBg = parseColor(app.viewStyle("id:settingsPage")?.backgroundColor);
      const keycap = app.viewStyle("id:chord-recorder-ask")!;
      const keyBox = app.layout("id:chord-recorder-ask")!;
      const reset = app.viewStyle("id:chord-reset-ask")!;
      const resetBox = app.layout("id:chord-reset-ask")!;
      // 同一行键帽与「恢复」按钮同组件同变体：圆角一致、高度一致（28），1px 描边清晰
      expect(keyBox.height).toBe(28);
      expect(resetBox.height).toBe(keyBox.height);
      expect(keycap.cornerRadii).toEqual(reset.cornerRadii);
      expect(keycap.borderWidths).toEqual([1, 1, 1, 1]);
      expect(reset.borderWidths).toEqual([1, 1, 1, 1]);
      const keyBorderContrast = contrast(over(parseColor(keycap.borderColors?.[0]), pageBg), pageBg);
      if (keyBorderContrast < 2.5) throw new Error(mode + " 键帽描边对比度不足: " + keyBorderContrast.toFixed(2));
      expect(keyBorderContrast).toBeGreaterThanOrEqual(2.5);
      expect(contrast(over(parseColor(reset.borderColors?.[0]), pageBg), pageBg)).toBeGreaterThanOrEqual(2.5);

      // 键帽点击进录制、Esc 退出录制（且不误触其它面板关闭）
      await app.press("id:chord-recorder-ask");
      await app.waitUntil(() => app.texts("id:shortcutsSettingsPanel").join("").includes("请按下组合键…"));
      await app.wait(200); // 等 CaptureBindings 键盘监听完成挂载后再发 Esc（否则同帧发键抢在绑定前）
      await app.keyboard.press("escape");
      await app.waitUntil(() => !app.texts("id:shortcutsSettingsPanel").join("").includes("请按下组合键…"));

      // 版式页同样去掉重复的「版式」组标题，恢复默认按钮清晰可见
      await app.press("id:settingsNav-typography");
      await app.waitFor("id:typographySettingsPanel");
      expect(app.texts("id:typographySettingsPanel").join("").includes("版式")).toBe(false);
      expect(app.texts("id:settingsPageTitle")).toContain("版式");
      expect(app.viewStyle("id:typeReset")!.borderWidths).toEqual([1, 1, 1, 1]);
      expect(app.layout("id:typeReset")!.height).toBe(28);
    }
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("导出位置下拉显示桌面/文稿/下载常见系统目录且默认选中桌面，选下载可真实导出文件", async () => {
  const home = join("/tmp", "nsh-export-places-" + randomUUID());
  try {
    const libDir = join(home, ".dsh", "storywriting", "library");
    await ensureDir(libDir);
    await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({ library: libDir }));
    const created = await createBook(libDir, "位置下拉书");
    const first = await readBook(libDir, created.folder);
    await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "导出正文内容。" }] } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
    await ensureDir(join(home, "Downloads"));

    const app = await open("../../App.tsx", {
      width: 1280, height: 860, platform: "macos",
      storage: { "dsh.storywriting.welcomeSeen": "1" },
      modules: { os: { homedir: home } },
    });
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + created.folder);
    await app.waitFor("id:renderedLayerView");
    if (!app.shows("id:rail-export")) await app.press("id:writeRailToggle");
    await app.waitFor("id:rail-export");
    await app.press("id:rail-export");
    await app.waitFor("id:exportDialog");
    await app.waitUntil(() => String(app.value("id:exportNameInput")).endsWith(".md"));

    await app.press("id:exportPlaceSelect");
    await app.waitFor("text:桌面");
    expect(app.texts()).toContain("文稿");
    expect(app.texts()).toContain("下载");
    expect(app.texts()).not.toContain("书籍目录");
    await app.press("text:下载");
    await app.press("id:exportConfirm");
    await app.waitUntil(() => !app.shows("id:exportDialog"));
    expect(await (async () => { const { pathExists } = await import("../data/io.js"); return pathExists(join(home, "Downloads", "位置下拉书.md")); })()).toBe(true);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});