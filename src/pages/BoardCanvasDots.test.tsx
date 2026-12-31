/** 无边画布点阵：24pt 连续网格、原生 SVG 可解析的 hex+stroke-opacity 描边、浅/深足够对比度。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath } from "../data/io.js";
import { dotGridUri, svgStrokeAttrs } from "../components/canvas-svgs";
import { BOARD_DOT_STEP, BOARD_DOT_COLOR } from "../components/board/board-layout";

function decodeSvg(uri: string): string {
  return decodeURIComponent(uri.replace("data:image/svg+xml;utf8,", ""));
}

test("点阵几何与 SVG 描边：32pt 疏朗间距在 240×240 内生成 64 个网格点，rgba 拆成 hex+stroke-opacity", () => {
  // 锚点跟随：用户要求点阵不要太细密，间距 24→32、点半径 1.25→1、透明度 0.28→0.22。
  expect(BOARD_DOT_STEP).toBe(32);
  expect(svgStrokeAttrs("rgba(26,23,24,0.22)")).toBe('stroke="#1a1718" stroke-opacity="0.22"');
  const svg = decodeSvg(dotGridUri({ width: 240, height: 240, step: BOARD_DOT_STEP, color: "rgba(26,23,24,0.22)", radius: 1, originX: 12, originY: 12 }));
  const mCount = svg.split("M").length - 1;
  expect(mCount).toBe(64);
  expect(svg).toContain('stroke-opacity="0.22"');
  expect(svg).toContain('stroke-width="2"');
});

test("白天与深色关系网画布：boardDots 点阵层覆盖整张画布且点色透明度足够可见", async () => {
  const home = join("/tmp", `nsh-dots-live-${randomUUID()}`);
  try {
    const libDir = join(home, ".dsh", "storywriting", "library");
    await ensureDir(libDir);
    const created = await createBook(libDir, "点阵测试书");
    const first = await readBook(libDir, created.folder);
    await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "正文。" }] } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });

    for (const mode of ["light", "dark"] as const) {
      const app = await open("../../App.tsx", {
        width: 1280, height: 860, platform: "macos",
        storage: { "dsh.storywriting.welcomeSeen": "1", "dsh.storywriting.appearance": mode },
        modules: { os: { homedir: home } },
      });
      await app.waitFor("id:shelfPage");
      await app.press(`id:shelfBook-${created.folder}`);
      await app.waitFor("id:renderedLayerView");
      await app.press("id:writeBoardOpen");
      await app.waitFor("id:boardDots");
      const canvasBox = app.layout("id:boardCanvas");
      const dotsBox = app.layout("id:boardDots");
      expect(dotsBox?.width).toBe(canvasBox?.width);
      expect(dotsBox?.height).toBe(canvasBox?.height);
      const alpha = Number((BOARD_DOT_COLOR.match(/,\s*([\d.]+)\s*\)$/) ?? [])[1]);
      expect(alpha).toBeGreaterThanOrEqual(0.25);
    }
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});
