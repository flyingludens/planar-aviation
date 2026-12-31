/** 代码决定真实排版参数、上层胶囊仅作临时显示覆盖的端到端测试。 */
import { expect, open, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath } from "../data/io.js";

test("编码层 fontSize 参数决定数字层真实字号；顶部字号胶囊只改临时显示且不动代码与编码层字号，切节点后恢复真实字号", async () => {
  const home = join("/tmp", "code-real-fs-" + randomUUID());
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  const created = await createBook(libDir, "字号控制书");
  const first = await readBook(libDir, created.folder);
  const c1Text = "---\nfontSize: 20\nlineHeight: 2.2\n---\n\n正文甲段内容";
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章 参数", level: "chapter", text: c1Text, children: [] }, { id: "c2", title: "第二章 无参", level: "chapter", text: "无参正文乙", children: [] }] }, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  try {
    const app = await open("../../App.tsx", { width: 1280, height: 860, platform: "macos", storage: { "dsh.storywriting.welcomeSeen": "1" }, modules: { os: { homedir: home } } });
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + created.folder);
    await app.waitFor("id:renderedLayerView");
    const paraStyle = () => app.spanStyle("id:renderedLayerView >> text:正文甲段内容");
    const safeFs = () => { try { return app.spanStyle("id:renderedLayerView >> text:正文甲段内容")?.fontSize ?? 0; } catch { return 0; } };
    for (let i = 0; i < 40 && safeFs() !== 20; i++) await app.wait(100);
    expect(paraStyle().fontSize).toBe(20); // 代码 fontSize:20 决定真实字号（全局默认是 16）
    expect(app.texts("id:renderedLayerView").join("")).not.toContain("fontSize"); // 参数块不混入正文

    // 顶部字号胶囊选 14：只改数字层临时显示预览字号，代码里的真实参数不变
    for (const cand of ["fontSize-16", "fontSize-14"]) { try { await app.press("id:" + cand); } catch {} await app.wait(60); if ((app.layout("id:fontSizeControl")?.width ?? 0) > 30) break; }
    await app.waitFor("id:fontSize-14");
    await app.press("id:fontSize-14");
    for (let i = 0; i < 40 && safeFs() !== 14; i++) await app.wait(100);
    expect(paraStyle().fontSize).toBe(14);

    // 切到编码层：代码仍带 fontSize:20，且工具栏显示字号对编码层显示同样生效（预览 14 字号）
    await app.press("id:detailStackPoly-code");
    await app.waitFor("id:codeLayerEditor");
    expect(String(app.value("id:codeLayerEditor") ?? "")).toContain("fontSize: 20");
    expect(app.spanStyle("id:codeLayerEditor >> text:正文甲段内容").fontSize).toBe(14);

    // 切走再切回该节点：临时预览覆盖清掉，恢复代码定义的真实字号 20
    if (!app.shows("id:writeNode-c2")) { await app.press("id:writeRailToggle"); await app.waitFor("id:writeNode-c2"); }
    await app.press("id:writeNode-c2");
    await app.waitFor("id:renderedLayerView");
    await app.press("id:writeNode-c1");
    await app.waitFor("id:renderedLayerView");
    for (let i = 0; i < 40 && safeFs() !== 20; i++) await app.wait(100);
    expect(app.spanStyle("id:renderedLayerView >> text:正文甲段内容").fontSize).toBe(20);
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});

test("上层数字层可直接打字修改内容（合法编辑），编码层同步最新内容且代码格式参数不丢失", async () => {
  const home = join("/tmp", "upper-write-" + randomUUID());
  const libDir = join(home, ".dsh", "storywriting", "library");
  await ensureDir(libDir);
  const created = await createBook(libDir, "上层书写书");
  const first = await readBook(libDir, created.folder);
  const c1Text = "---\nfontSize: 19\n---\n\n原有正文内容";
  await writeBook(libDir, { ...first.book, nodes: [{ id: "c1", title: "第一章", level: "chapter", text: c1Text, children: [] }] }, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  try {
    const app = await open("../../App.tsx", { width: 1280, height: 860, platform: "macos", storage: { "dsh.storywriting.welcomeSeen": "1" }, modules: { os: { homedir: home } } });
    await app.waitFor("id:shelfPage");
    await app.press("id:shelfBook-" + created.folder);
    await app.waitFor("id:renderedLayerView");
    await app.type("id:renderedLayerView", "，上层直接补写一句");
    await app.waitUntil(() => app.texts("id:renderedLayerView").join("").includes("上层直接补写一句"));
    await app.press("id:detailStackPoly-code");
    await app.waitFor("id:codeLayerEditor");
    await app.waitUntil(() => String(app.value("id:codeLayerEditor") ?? "").includes("上层直接补写一句"));
    expect(String(app.value("id:codeLayerEditor"))).toContain("fontSize: 19");
    if (!app.shows("id:rail-save")) { await app.press("id:writeRailToggle"); await app.waitFor("id:rail-save"); }
    await app.press("id:rail-save");
    await app.waitUntil(() => app.texts().some((t: string) => t.includes("已保存")));
    const loaded = await readBook(libDir, created.folder);
    const savedText = String((loaded.book.nodes as any[])[0]?.text ?? "");
    expect(savedText).toContain("上层直接补写一句");
    expect(savedText).toContain("fontSize: 19");
  } finally {
    await removePath(home, { recursive: true, force: true }).catch(() => {});
  }
});