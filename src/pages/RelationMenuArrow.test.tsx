import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook, writeMosaic } from "../data/store.js";
import { ensureDir, removePath, writeFileAtomic } from "../data/io.js";
import { applyUiPalette } from "../components/ui-tokens";
import { resolveBoardArrowUri } from "../components/canvas-svgs";
import { BOARD_THREAD_SELECTED_COLOR } from "../components/board/board-layout";

function decodeSvgFill(uri: string): string {
  const svg = decodeURIComponent(uri.replace("data:image/svg+xml;utf8,", ""));
  const m = /fill=\"([^\"]+)\"/.exec(svg);
  return m ? m[1] : "";
}

test("箭头颜色跟随调色板线色实时解析：浅色为深线色、深色为亮线色、选中为选中色", () => {
  applyUiPalette("light");
  expect(decodeSvgFill(resolveBoardArrowUri(false))).toBe("#373737");
  expect(decodeSvgFill(resolveBoardArrowUri(true))).toBe("#c3272b");
  applyUiPalette("dark");
  expect(decodeSvgFill(resolveBoardArrowUri(false))).toBe("#f2f2f3");
});

test("关系网画布卡片已去掉右上角三点按钮，悬停也不出现，点卡片仍打开详情", async () => {
  const home = join("/tmp", "rel-no-menu-" + randomUUID());
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  await writeFileAtomic(join(home, ".dsh", "storywriting", "settings.json"), JSON.stringify({ library: libDir }));
  const created = await createBook(libDir, "关系无菜单测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "正文内容", children: [] }] }, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  await writeMosaic(libDir, { mosaic: { entities: [{ id: "e1", kind: "character", name: "阿蘅", role: "主角" }, { id: "e2", kind: "character", name: "船夫", role: "配角" }], edges: [{ id: "ed1", from: "e1", to: "e2", truth: { kind: "相识" } }] }, folder: created.folder });
  try {
    const app = await open("../../App.tsx", { width: 1360, height: 900, platform: "macos", storage: { "dsh.storywriting.welcomeSeen": "1", "dsh.storywriting.appearance": "light" }, modules: { os: { homedir: home } } });
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + created.folder);
    await app.waitFor("id:renderedLayerView");
    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardCanvas");
    await app.press("id:boardTab-relations");
    await app.waitFor("id:relationsPage");
    await app.waitFor("id:boardNode-e1");
    await app.hover("id:boardNode-e1");
    await app.wait(250);
    expect(app.shows("id:cardMenu-e1")).toBe(false);
    expect(app.shows("id:cardMenuPopup-e1")).toBe(false);

    // 去掉菜单按钮后卡片本身点按仍打开详情页
    await app.press("id:boardNode-e1");
    await app.waitFor("id:mosaic-entity-page");
    expect(app.shows("id:cardMenuPopup-e1")).toBe(false);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});
