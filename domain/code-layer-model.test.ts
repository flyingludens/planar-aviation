import { expect, test } from "nsh/test";
import {
  activeLineIndexForOffsets,
  composeBaseCodeSourcePieces,
  codePiecesPlainText,
  composeCodeLayerPieces,
  composeContainerLayerPieces,
  reconcileCodeLayerEdit,
} from "./code-layer-model.js";

const rootText = "他推开门，走进夜色。";
const layers = [
  { id: "l2a", parentId: "", anchorStart: 0, anchorEnd: 4, anchorText: "他推开门", text: "他缓缓推开沉重木门", at: 1 },
  { id: "l3a", parentId: "l2a", anchorStart: 0, anchorEnd: 5, anchorText: "他缓缓推开", text: "他以肩膀撞开", at: 2 },
];

test("编码层文本默认取最高数字层：有第 3 层时编码层显示第 3 层文本而非第 1 层", () => {
  const node = { id: "c1", text: rootText, detailLayers: layers, children: [] };
  const p1 = composeCodeLayerPieces(node, 1);
  const p3 = composeCodeLayerPieces(node, 3);
  expect(codePiecesPlainText(p1)).toBe("他推开门，走进夜色。");
  expect(codePiecesPlainText(p3)).toBe("他以肩膀撞开沉重木门，走进夜色。");
});

test("编码层写回最高层字段：改第 3 层文字写回 l3a 字段并拼回一致，跨结构分隔拒绝", () => {
  const node = { id: "c1", text: rootText, detailLayers: layers, children: [] };
  const pieces = composeCodeLayerPieces(node, 3);
  const plain = codePiecesPlainText(pieces);
  const next = plain.replace("肩膀", "脊背");
  const r = reconcileCodeLayerEdit(pieces, next, () => rootText);
  expect(r.accepted).toBe(true);
  expect(r.fieldUpdates).toEqual([{ nodeId: "c1", layerId: "l3a", text: "他以脊背撞开" }]);

  // 改未细化根正文（尾巴里的「夜色」）写回 node.text
  const next2 = plain.replace("夜色", "暮色");
  const r2 = reconcileCodeLayerEdit(pieces, next2, () => rootText);
  expect(r2.accepted).toBe(true);
  expect(r2.nodeTextUpdates).toEqual([{ nodeId: "c1", text: "他推开门，走进暮色。" }]);
});

test("含子节点容器：编码片段含卷标题与全部子章标题，改子章正文只写回对应子章", () => {
  const ws = {
    id: "v1", title: "第一卷", text: "", children: [
      { id: "c1", title: "第一章 起笔", text: "他推门。", detailLayers: [{ id: "e1", parentId: "", anchorStart: 0, anchorEnd: 4, anchorText: "他推门。", text: "他轻轻推门。", at: 1 }], children: [] },
      { id: "c2", title: "第二章 入城", text: "她进城。", detailLayers: [], children: [] },
    ],
  };
  const fullMap: Record<string, any> = { v1: ws, c1: ws.children[0], c2: ws.children[1] };
  const pieces = composeContainerLayerPieces(ws, (id: string) => fullMap[id], 2);
  const md = codePiecesPlainText(pieces);
  expect(md).toContain("# 第一卷");
  expect(md).toContain("## 第一章 起笔");
  expect(md).toContain("## 第二章 入城");
  expect(md).toContain("他轻轻推门。");
  expect(md).toContain("她进城。");

  const next = md.replace("她进城。", "她在雨里进城。");
  const r = reconcileCodeLayerEdit(pieces, next, (id: string) => String(fullMap[id]?.text ?? ""));
  expect(r.accepted).toBe(true);
  expect(r.nodeTextUpdates).toEqual([{ nodeId: "c2", text: "她在雨里进城。" }]);

  // 试图把「## 第二章 入城」整行删掉（跨结构分隔）→ 拒绝
  const bad = reconcileCodeLayerEdit(pieces, md.replace("## 第二章 入城\n\n", ""), (id: string) => String(fullMap[id]?.text ?? ""));
  expect(bad.accepted).toBe(false);
});

test("activeLineIndexForOffsets：光标落在各行内取对号", () => {
  const starts = [0, 6, 14, 15];
  expect(activeLineIndexForOffsets(starts, 0)).toBe(0);
  expect(activeLineIndexForOffsets(starts, 5)).toBe(0);
  expect(activeLineIndexForOffsets(starts, 6)).toBe(1);
  expect(activeLineIndexForOffsets(starts, 99)).toBe(3);
});

test("叶子节点（含三级标题）统一走容器组合器：首行带 # 标题且正文为指定最高层真实文本", () => {
  const leaf = { id: "sub3", title: "三级小节", text: rootText, detailLayers: layers, children: [] };
  const pieces = composeContainerLayerPieces(leaf, null, 3, true);
  expect(codePiecesPlainText(pieces)).toBe("# 三级小节\n\n" + "他以肩膀撞开沉重木门，走进夜色。");
  const edited = codePiecesPlainText(pieces).replace("三级小节", "改后标题");
  const tr = reconcileCodeLayerEdit(pieces, edited, () => "");
  expect(tr.accepted).toBe(true);
  expect(tr.titleUpdates).toEqual([{ nodeId: "sub3", title: "改后标题" }]);
});

test("标题 # 级别按全书固定树深度：同一章节在父卷视图里和单独选中它时 # 数量完全一致", () => {
  const c1 = { id: "c1", title: "第一章", text: "正文A", detailLayers: [], children: [] };
  const v1 = { id: "v1", title: "第一卷", text: "", detailLayers: [], children: [c1] };
  const map: Record<string, number> = { v1: 1, c1: 2 };
  const depthOf = (id: string) => map[id] ?? 1;
  const inParent = codePiecesPlainText(composeContainerLayerPieces(v1, (id: string) => (id === "c1" ? c1 : v1), 1, true, depthOf));
  const alone = codePiecesPlainText(composeContainerLayerPieces(c1, () => c1, 1, true, depthOf));
  expect(inParent).toContain("## 第一章");
  expect(alone.startsWith("## 第一章\n\n")).toBe(true);
});

test("编码层基础源码只由 title/text/固定树深度决定：不含字段切片，整段正文编辑直接写回 node.text", () => {
  const a = composeBaseCodeSourcePieces("第一章", "# 子标\n\n底稿正文", 2, "c1");
  expect(codePiecesPlainText(a)).toBe("## 第一章\n\n# 子标\n\n底稿正文");
  const b = composeBaseCodeSourcePieces("第一章", "# 子标\n\n底稿正文改", 2, "c1");
  const r = reconcileCodeLayerEdit(a, codePiecesPlainText(b), () => "# 子标\n\n底稿正文");
  expect(r.accepted).toBe(true);
  expect(r.fieldUpdates).toEqual([]);
  expect(r.nodeTextUpdates).toEqual([{ nodeId: "c1", text: "# 子标\n\n底稿正文改" }]);
});

test("空文档/清空后重新输入：写回目标根节点正文不丢失", () => {
  const r = reconcileCodeLayerEdit([], "新写的一段代码", () => "", "c1");
  expect(r.accepted).toBe(true);
  expect(r.nodeTextUpdates).toEqual([{ nodeId: "c1", text: "新写的一段代码" }]);
});
