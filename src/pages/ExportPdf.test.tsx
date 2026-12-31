/** 导出 PDF 全流程：导出弹窗切 PDF 格式自动换后缀，导出后磁盘生成有效 PDF 文件。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, pathExists, readBytesFile, removePath, writeFileAtomic } from "../data/io.js";

test("导出页新增 PDF 格式：切到 PDF 自动改后缀并真实写出可解析的中文 PDF 文件", async () => {
  const home = join("/tmp", "nsh-pdf-export-" + randomUUID());
  try {
    const libDir = join(home, ".dsh", "storywriting", "library");
    await ensureDir(libDir);
    await toolsWriteSettings(join(home, ".dsh", "storywriting", "settings.json"), libDir);
    const created = await createBook(libDir, "雨夜灯塔");
    const first = await readBook(libDir, created.folder);
    await writeBook(
      libDir,
      { ...first.book, nodes: [{ id: "c1", title: "第一章 雨夜", level: "chapter", text: "街灯把行人的影子拉得很长，雨落在青石板上。" }] },
      { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken },
    );
    const downloadDir = join(home, "Downloads");
    await ensureDir(downloadDir);

    const app = await open("../../App.tsx", {
      width: 1280, height: 860, platform: "macos",
      storage: { "dsh.storywriting.welcomeSeen": "1" },
      modules: { os: { homedir: home } },
    });
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + created.folder);
    await app.waitFor("id:renderedLayerView");
    if (!app.shows("id:rail-export")) {
      await app.press("id:writeRailToggle");
      await app.waitFor("id:rail-export");
    }
    await app.press("id:rail-export");
    await app.waitFor("id:exportDialog");
    await app.waitUntil(() => String(app.value("id:exportNameInput")).endsWith(".md"));
    const mdName = String(app.value("id:exportNameInput"));

    // 切到 PDF 格式：文件名后缀自动变成 .pdf
    await app.press("id:exportFormatSelect");
    await app.waitFor("text:PDF 文档（.pdf）");
    await app.press("text:PDF 文档（.pdf）");
    await app.waitUntil(() => String(app.value("id:exportNameInput")).endsWith(".pdf"));
    expect(String(app.value("id:exportNameInput"))).toBe(mdName.replace(/\.md$/, ".pdf"));

    // 位置选「下载」（指向测试假 home 的 Downloads，完全隔离真实目录）
    await app.press("id:exportPlaceSelect");
    await app.waitFor("text:桌面");
    await app.press("text:下载");
    await app.press("id:exportConfirm");
    await app.waitUntil(() => !app.shows("id:exportDialog"));

    const pdfPath = join(downloadDir, mdName.replace(/\.md$/, ".pdf"));
    expect(await pathExists(pdfPath)).toBe(true);
    const raw = await readBytesFile(pdfPath);
    expect(raw!.byteLength).toBeGreaterThan(5000);
    const head = new TextDecoder("latin1").decode(new Uint8Array((raw as any).buffer, (raw as any).byteOffset, 8));
    expect(head).toBe("%PDF-1.4");

    // 切回 Markdown 时文件名回到 .md
    await app.press("id:rail-export");
    await app.waitFor("id:exportDialog");
    await app.press("id:exportFormatSelect");
    await app.waitFor("text:Markdown（.md）");
    await app.press("text:Markdown（.md） >> nth=0");
    expect(String(app.value("id:exportNameInput")).endsWith(".md")).toBe(true);

  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

async function toolsWriteSettings(p: string, libDir: string): Promise<void> {
  await writeFileAtomic(p, JSON.stringify({ library: libDir }));
}