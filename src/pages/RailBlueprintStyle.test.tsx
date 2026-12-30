import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath } from "../data/io.js";
import {
  RAIL_BLUEPRINT_DATUM_X,
  railBlueprintDatumSolidPath,
  railBlueprintSheetSvg,
  railBlueprintTopDashPath,
} from "../components/rail-blueprint";
import {
  BRAND_TITLE_FONT,
  BRAND_TITLE_LH,
  RAIL_BLUEPRINT_HATCH_TOP,
  RAIL_BLUEPRINT_HATCH_W,
} from "../components/ui-tokens";
import { RAIL_BODY_PAD_X } from "../components/rail-layout";

const TOOL_IDS = ["rail-start", "rail-shelf", "rail-open", "rail-save", "rail-export", "rail-settings", "rail-update", "rail-about"];

test("日间图纸几何：18px 剖面带贴左沟槽，竖实线与全宽顶虚线成 90° 直角平头相交（无圆角弯管），无行间网格", () => {
  expect(RAIL_BLUEPRINT_HATCH_W).toBe(RAIL_BODY_PAD_X);
  const x = RAIL_BLUEPRINT_DATUM_X;
  const top = RAIL_BLUEPRINT_HATCH_TOP;
  const svg = railBlueprintSheetSvg(267, 240);
  const paths = svg.match(/<path [^>]+>/g) ?? [];
  expect(paths.length).toBe(3);
  // 斜剖面实线 + 竖实线基准均无圆角、无弯曲、无虚线；顶部为全宽横向虚线且平头无圆角。
  for (const p of paths) {
    expect(p.includes("Q")).toBe(false);
    expect(p.includes("stroke-linecap=\"butt\"")).toBe(true);
  }
  expect(paths[0]!.includes("stroke-dasharray")).toBe(false);
  expect(paths[1]!.includes("stroke-dasharray")).toBe(false);
  expect(paths[2]!.includes('stroke-dasharray="4 3"')).toBe(true);
  expect(railBlueprintDatumSolidPath(240)).toBe(`M${x} 0L${x} 240`);
  expect(railBlueprintTopDashPath(267)).toBe(`M0 ${top}L267 ${top}`);
});

test("日间蓝图规格注记与定位线：注记在上、全宽细线居中、按钮紧贴线下方连续贴合，等宽 400 字重且夜间全不挂载", async () => {
  const home = join("/tmp", "nsh-rail-blueprint-" + randomUUID());
  try {
    const libDir = join(home, ".dsh", "storywriting", "library");
    await ensureDir(libDir);
    const created = await createBook(libDir, "图纸测试书");
    const first = await readBook(libDir, created.folder);
    await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章 起笔", level: "chapter", text: "正文。" }] } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
    const app = await open("../../App.tsx", {
      width: 1280, height: 860, platform: "macos",
      storage: { "dsh.storywriting.welcomeSeen": "1", "dsh.storywriting.appearance": "dark" },
      modules: { os: { homedir: home } },
    });
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + created.folder);
    await app.waitFor("id:rail-about");
    if (!app.shows("id:railTreeScroll")) await app.press("id:writeRailToggle");
    await app.waitFor("id:railTreeScroll");

    // 夜间：图纸层与两处注记文字均不挂载，记录按钮位置。
    expect(app.count("id:railBlueprintBg")).toBe(0);
    expect(app.count("id:railBlueprintGroupTopLine")).toBe(0);
    expect(app.count("id:railBlueprintGroupBottomLine")).toBe(0);
    expect(app.count("id:railBlueprintFirstBottomLine")).toBe(0);
    expect(app.count("id:railBlueprintSpecBook")).toBe(0);
    expect(app.count("id:railBlueprintStartBorder")).toBe(0);
    expect(app.count("id:railStartGradRing")).toBe(0);
    expect(app.count("id:railBlueprintTitleBottomLine")).toBe(0);
    expect(app.count("id:railBlueprintAuthorBottomLine")).toBe(0);
    expect(app.count("id:railBlueprintSpecTools")).toBe(0);
    expect((app.viewStyle("id:rail-start")!.borderWidths ?? [0, 0, 0, 0]).every((w: number) => w === 0)).toBe(true);
    const darkBoxes: Record<string, any> = {};
    for (const id of TOOL_IDS) darkBoxes[id] = { ...app.layout("id:" + id)! };

    await app.press("id:rail-settings");
    await app.waitFor("id:settingsPage");
    await app.press("id:settingsNav-general");
    await app.waitFor("id:appearanceModeLight");
    await app.press("id:appearanceModeLight");
    await app.waitUntil(() => app.viewStyle("id:app")?.backgroundColor?.toLowerCase() === "#fafafaff");
    await app.press("id:settingsLayoutClose");
    await app.waitUntil(() => !app.shows("id:settingsPage"));
    await app.waitFor("id:railBlueprintGroupTopLine");
    await app.waitFor("id:railBlueprintSpecTools");

    const sideBox = app.layout("id:writeSidebar")!;
    const topLine = app.layout("id:railBlueprintGroupTopLine")!;
    const bottomLine = app.layout("id:railBlueprintGroupBottomLine")!;
    const specToolsBox = app.layout("id:railBlueprintSpecTools")!;
    const firstBtn = app.layout("id:rail-start")!;
    const lastBtn = app.layout("id:rail-about")!;
    const secondBtn = app.layout("id:rail-shelf")!;
    const firstBottomLine = app.layout("id:railBlueprintFirstBottomLine")!;

    // 防多画：全组仍只有上下两条全宽细线。
    expect(app.count("id:railBlueprintGroupTopLine")).toBe(1);
    expect(app.count("id:railBlueprintGroupBottomLine")).toBe(1);
    expect(app.count("id:railBlueprintFirstBottomLine")).toBe(1);
    expect(app.count("id:railBlueprintTitleBottomLine")).toBe(1);
    expect(app.count("id:railBlueprintAuthorBottomLine")).toBe(1);

    // 三明治连续贴合：注记底 == 细线顶，细线底 == 首按钮顶；组底线贴末按钮底。
    expect(Math.abs((specToolsBox.y + specToolsBox.height) - topLine.y)).toBeLessThanOrEqual(0.5);
    expect(Math.abs((topLine.y + topLine.height) - firstBtn.y)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(bottomLine.y - (lastBtn.y + lastBtn.height))).toBeLessThanOrEqual(0.5);
    // 「开始页面」恢复干净无框：不挂渐变环、原生 borderWidth 也为 0。
    const startStyle = app.viewStyle("id:rail-start")!;
    expect((startStyle.borderWidths ?? [0, 0, 0, 0]).every((w: number) => w === 0)).toBe(true);
    expect(app.count("id:railBlueprintStartBorder")).toBe(0);
    expect(app.count("id:railStartGradRing")).toBe(0);
    // 「开始页面」下沿紧贴一条全宽细实线：线顶 == rail-start 下沿，线底 <= 书架（下一按钮）上沿，且不压字。
    expect(Math.abs(firstBottomLine.y - (firstBtn.y + firstBtn.height))).toBeLessThanOrEqual(0.5);
    expect(firstBottomLine.y + firstBottomLine.height).toBeLessThanOrEqual(secondBtn.y);
    expect(Math.abs(firstBottomLine.width - sideBox.width)).toBeLessThanOrEqual(1);

    // 全宽贯穿：细线左右与侧栏外缘对齐；注记左缘对齐按钮/内容左缘；剖面带右基准即内容左缘。
    expect(Math.abs(topLine.x - sideBox.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(topLine.width - sideBox.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(bottomLine.width - sideBox.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(specToolsBox.x - firstBtn.x)).toBeLessThanOrEqual(1);
    expect(Math.abs((sideBox.x + RAIL_BLUEPRINT_HATCH_W) - firstBtn.x)).toBeLessThanOrEqual(1);

    // 注记样式：等宽字体、字重 400 不加粗、日间墨色可见（非白字）。
    for (const txt of ["text-base text-secondary"]) {
      const st = app.spanStyle("id:writeSidebar >> text:" + txt);
      const fam = String(st.fontFamily ?? "");
      expect(fam.toLowerCase().includes("mono") || fam.includes("Menlo")).toBe(true);
      expect(st.fontWeight).toBe(400);
      const hex = st.color.replace("#", "");
      const r = hex.length >= 6 ? parseInt(hex.slice(0, 2), 16) : 0;
      expect(r).toBeLessThan(200);
    }

    // 顶栏不放置任何注记文字（彻底还给系统红绿灯与折叠按钮）。
    // 书标题下沿与作者下沿各有一条全宽线，紧贴行下沿且不碰文字/下一行。
    const bookRowBox = app.layout("id:railBookRow")!;
    const titleTextBox = app.layout("id:writeSidebarName")!;
    const authorRowBox = app.layout("id:railBookAuthorRow")!;
    const titleLineBox = app.layout("id:railBlueprintTitleBottomLine")!;
    const authorLineBox = app.layout("id:railBlueprintAuthorBottomLine")!;
    expect(titleLineBox.clipped).toBe(false);
    expect(authorLineBox.clipped).toBe(false);
    expect(Math.abs(titleLineBox.x - sideBox.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(titleLineBox.width - sideBox.width)).toBeLessThanOrEqual(1);
    expect(Math.abs((titleLineBox.y + titleLineBox.height) - (bookRowBox.y + bookRowBox.height))).toBeLessThanOrEqual(0.5);
    expect(titleLineBox.y).toBeGreaterThan(titleTextBox.y + titleTextBox.height);
    expect(Math.abs(authorLineBox.x - sideBox.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(authorLineBox.width - sideBox.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(authorLineBox.y - (authorRowBox.y + authorRowBox.height))).toBeLessThanOrEqual(0.5);
    expect(authorLineBox.y + authorLineBox.height).toBeLessThanOrEqual(authorRowBox.y + authorRowBox.height + 4);

    expect(app.count("id:railBlueprintSpecTree")).toBe(0);
    // 书名上方窄空带内的规格注记：在顶虚线下方、logo 上沿之上，等宽 400 字重。
    expect(app.count("id:railBlueprintSpecBook")).toBe(1);
    const specBookBox = app.layout("id:railBlueprintSpecBook")!;
    const logoBox = app.layout("id:railBookLogo")!;
    expect(specBookBox.y - sideBox.y).toBeGreaterThanOrEqual(RAIL_BLUEPRINT_HATCH_TOP);
    expect(specBookBox.y + specBookBox.height).toBeLessThanOrEqual(logoBox.y);
    expect(Math.abs(specBookBox.x - firstBtn.x)).toBeLessThanOrEqual(1);
    const sbStyle = app.spanStyle("id:writeSidebar >> text:serif " + BRAND_TITLE_FONT + "/" + BRAND_TITLE_LH);
    expect(sbStyle.fontWeight).toBe(400);
    const sbFam = String(sbStyle.fontFamily ?? "");
    expect(sbFam.toLowerCase().includes("mono") || sbFam.includes("Menlo")).toBe(true);

    // 8 个按钮位置与夜间完全一致。
    for (const id of TOOL_IDS) {
      const b = app.layout("id:" + id)!;
      const d = darkBoxes[id];
      expect(Math.abs(b.x - d.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.y - d.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.height - d.height)).toBeLessThanOrEqual(1);
    }
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});