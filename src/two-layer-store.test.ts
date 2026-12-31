import { expect, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import { activeDetailDepth, isCodeLayerOpen, maxWorkspaceDetailDepth, selectNode, setActiveDetailDepth, openCodeLayer } from "./store/ui";
import { saveNow } from "./store/save";
import { createBook, book, books, openBook, workspaceLayerPieces, applyLayerRichPlainEdit, applyCodeLayerEdit, setLibrary } from "./store/book";
import { piecesPlainText } from "../domain/detail-layers.js";
import { buildLayerRichBlocks, blocksExpectedPlain, locateSegmentsInPlain } from "../domain/layer-rich-blocks.js";
import { setRuntimeSettingsPath, resetRuntimeSettingsPath } from "./data/runtime.js";
import { readBook, writeBook } from "./data/store.js";
import { ensureDir, removePath } from "./data/io.js";

test("固定两层：最大数字层恒为1，显示层忽略旧detailLayers字段拼贴完整显示node.text，切标题保持当前显示或编码层", async () => {
  const root = join("/tmp", "two-layer-store-" + randomUUID());
  const libDir = join(root, "library");
  await ensureDir(libDir);
  setRuntimeSettingsPath(join(root, "settings.json"));
  try {
    await setLibrary(libDir);
    await createBook("两层店测书");
    const folder = String(books()[0]?.folder ?? "");
    await openBook(folder);
    const first = await readBook(libDir, folder);
    const baseText = "完整底稿正文内容一字不少。";
    const nodes = [
      { id: "ca", title: "甲章", level: "chapter", text: baseText, detailLayers: [{ id: "bad", parentId: "", anchorStart: 0, anchorEnd: baseText.length, anchorText: baseText, text: "坏字段短字", at: 1 }], children: [] },
      { id: "cb", title: "乙章", level: "chapter", text: "乙章底稿内容", children: [] },
    ];
    await writeBook(libDir, { ...first.book, nodes }, { expectedToken: first.token, folder, expectedBoardToken: first.boardToken });
    await openBook(folder);

    expect(maxWorkspaceDetailDepth()).toBe(1);
    selectNode("ca");
    setActiveDetailDepth(2); // 即便外部请求第2层也收敛到显示层
    expect(activeDetailDepth()).toBe(1);
    expect(piecesPlainText(workspaceLayerPieces())).toContain(baseText);
    expect(piecesPlainText(workspaceLayerPieces())).not.toContain("坏字段短字");

    // 切标题保持显示层
    selectNode("cb");
    expect(isCodeLayerOpen()).toBe(false);
    expect(activeDetailDepth()).toBe(1);
    // 编码层改源码后切回显示层（或点目录标题回显示层），正文立即同步最新源码
    openCodeLayer();
    expect(isCodeLayerOpen()).toBe(true);
    selectNode("ca");
    expect(isCodeLayerOpen()).toBe(false); // 点目录标题进入该标题显示层
    expect(activeDetailDepth()).toBe(1);

    // 编码层改源码写 node.text（旧 detailLayers 不参与显示）
    const okCode = applyCodeLayerEdit("# 甲章\n\n" + baseText + "【编码层新增句】");
    expect(okCode).toBe(true);
    const b = book();
    const all: any[] = [];
    const walk = (arr: any[]) => arr.forEach((n: any) => { all.push(n); walk(n.children ?? []); });
    walk(b?.nodes ?? []);
    expect(String(all.find((n: any) => n.id === "ca")?.text)).toContain("编码层新增句");
  } finally {
    resetRuntimeSettingsPath();
    await removePath(root, { recursive: true, force: true }).catch(() => {});
  }
});