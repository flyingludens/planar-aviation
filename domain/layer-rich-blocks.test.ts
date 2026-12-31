import { expect, test } from "nsh/test";
import { composeContainerLayerPieces } from "./code-layer-model.js";
import { buildLayerRichBlocks, blocksExpectedPlain, blocksToRichJson, locateSegmentsInPlain, planLayerPlainEdit, mapRichSelectionToDraft } from "./layer-rich-blocks.js";

function runEdit(pieces: any[], backingMap: Record<string, string>, editFn: (plain: string) => string) {
  const blocks = buildLayerRichBlocks(pieces, (id) => backingMap["node:" + id] ?? "");
  const expected = blocksExpectedPlain(blocks);
  const segs = locateSegmentsInPlain(blocks, expected);
  const nowPlain = editFn(expected);
  const res = planLayerPlainEdit(segs, expected, nowPlain, (s: any) => {
    if (s.headingNodeId) return backingMap["title:" + s.headingNodeId] ?? "";
    if (s.fieldEntryId !== "") return backingMap["field:" + s.fieldEntryId] ?? "";
    if (s.anchorParentId !== "") return backingMap["field:" + s.anchorParentId] ?? "";
    return backingMap["node:" + s.ownerNodeId] ?? "";
  });
  for (const op of res.ops) {
    if (op.kind === "title") backingMap["title:" + op.nodeId] = op.text;
    else if (op.kind === "field") backingMap["field:" + op.entryId] = op.text;
    else if (op.kind === "root") backingMap["node:" + op.nodeId] = op.text;
  }
  return { beforePlain: expected, afterPlain: nowPlain, ops: res.ops, backingMap };
}

test("第1层富文本局部编辑：后段含 ## 标题时正文尾部绝不丢失，frontmatter 原样保留", () => {
  const raw = "---\nfontSize: 19\n---\n\n原有正文内容\n\n## 小节标题\n\n结尾保留段落";
  const node = { id: "c1", title: "第一章", text: raw, detailLayers: [], children: [] };
  const pieces = composeContainerLayerPieces(node, () => node, 1, true, () => 2);
  const map: Record<string, string> = { "node:c1": raw, "title:c1": "第一章" };
  const blocks = buildLayerRichBlocks(pieces, () => raw);
  const plain = blocksExpectedPlain(blocks);
  expect(plain.includes("---")).toBe(false); // frontmatter 不混进正文显示
  expect(plain).toContain("原有正文内容");
  expect(plain).toContain("结尾保留段落");

  const r = runEdit(pieces, map, (p) => p.replace("结尾保留段落", "结尾保留段落加一句"));
  expect(r.ops.length).toBe(1);
  expect(r.ops[0].kind).toBe("root");
  expect(map["node:c1"]).toBe("---\nfontSize: 19\n---\n\n原有正文内容\n\n## 小节标题\n\n结尾保留段落加一句");

  // 在第一节末尾插入一段带 ## 的用户文字，原有结尾段依然完好保留在 node.text
  const r2 = runEdit(pieces, map, (p) => p.replace("原有正文内容", "原有正文内容\n\n## 新插标题\n\n新增正文"));
  expect(r2.backingMap["node:c1"].endsWith("结尾保留段落加一句")).toBe(true);
  expect(r2.backingMap["node:c1"].startsWith("---\nfontSize: 19\n---")).toBe(true);
  expect(r2.backingMap["node:c1"]).toContain("新插标题");
});

test("第2层字段内输入只改该字段 text，不污染第1层 node.text，字段前后底稿原样保留", () => {
  const rootText = "清晨的白塔港起了薄雾，阿蘅往码头走。街角早点铺刚掀开蒸笼，白汽扑面而来。远处传来钟声。";
  const fieldText = "阿蘅裹紧围巾慢慢往码头走";
  const detailLayers = [{ id: "l2a", parentId: "", anchorStart: 11, anchorEnd: 18, anchorText: rootText.slice(11, 18), text: fieldText, at: 1 }];
  const node = { id: "c1", title: "第一章", text: rootText, detailLayers, children: [] };
  const pieces = composeContainerLayerPieces(node, () => node, 2, true, () => 1);
  const map: Record<string, string> = { "node:c1": rootText, "title:c1": "第一章", "field:l2a": fieldText };

  const blocks = buildLayerRichBlocks(pieces, () => rootText);
  const plain = blocksExpectedPlain(blocks);
  expect(plain).toContain(fieldText);
  expect(plain).toContain("远处传来钟声。");

  // 在字段末尾插入两个字
  const r = runEdit(pieces, map, (p) => p.replace("往码头走", "往码头走去"));
  expect(r.ops.length).toBe(1);
  expect(r.ops[0].kind).toBe("field");
  expect(r.ops[0].entryId).toBe("l2a");
  expect(map["field:l2a"]).toBe("阿蘅裹紧围巾慢慢往码头走去");
  expect(map["node:c1"]).toBe(rootText); // 第 1 层底稿完全没被改写
  expect(r.afterPlain).toContain("白汽扑面而来。远处传来钟声。");

  // 在非字段底稿区域改字：只局部改 node.text 对应位置，其余保留
  const r2 = runEdit(pieces, map, (p) => p.replace("远处传来钟声。", "远处传来悠长钟声。"));
  expect(r2.ops.length).toBe(1);
  expect(r2.ops[0].kind).toBe("root");
  expect(map["node:c1"]).toBe("清晨的白塔港起了薄雾，阿蘅往码头走。街角早点铺刚掀开蒸笼，白汽扑面而来。远处传来悠长钟声。");
});

test("跨字段与底稿的选区替换只改选中部分，后方未选文字完整保留", () => {
  const rootText = "AAAA中段BBBB尾段CCCC保留";
  const detailLayers = [{ id: "f1", parentId: "", anchorStart: 4, anchorEnd: 6, anchorText: "BB", text: "中段", at: 1 }];
  // 用直接 composeDetailPieces 片段构造清晰对照
  const node = { id: "n1", title: "", text: rootText, detailLayers, children: [] };
  const pieces = composeContainerLayerPieces(node, () => node, 2, false, () => 1);
  const map: Record<string, string> = { "node:n1": rootText, "field:f1": "中段" };
  const blocks = buildLayerRichBlocks(pieces, () => rootText);
  const segs = locateSegmentsInPlain(blocks, blocksExpectedPlain(blocks));
  // 选中从「中段」第一个字到「尾段」结束：替换为「新内容」
  const fSeg = segs.find((s) => s.fieldEntryId === "f1")!;
  const from = fSeg.pStart;
  const to = blocksExpectedPlain(blocks).indexOf("尾段") + 2;
  const nextPlain = blocksExpectedPlain(blocks).slice(0, from) + "新内容" + blocksExpectedPlain(blocks).slice(to);
  const plan = planLayerPlainEdit(segs, blocksExpectedPlain(blocks), nextPlain, (s: any) => s.fieldEntryId === "f1" ? "中段" : rootText);
  for (const op of plan.ops) {
    if (op.kind === "field") map["field:" + op.entryId] = op.text;
    else if (op.kind === "root") map["node:" + op.nodeId] = op.text;
  }
  expect(map["node:n1"]).toContain("保留");
  expect(map["node:n1"].endsWith("保留")).toBe(true);
  expect(map["node:n1"].startsWith("AAAA")).toBe(true);
  // 组合后视觉文本 = AAAA + 新内容 + 保留
  expect(map["field:f1"] + map["node:n1"].slice(6)).toContain("新内容");
  expect(map["field:f1"] + map["node:n1"].slice(6)).toContain("保留");
});

test("句中字段高亮不改变原段落换行：字段前后相邻片段仍在同一个段落块内", () => {
  const lead = "第 01段：窗台上的旧台灯亮着，";
  const midField = "光圈里浮着细小的尘埃，";
  const rest = "风从河湾那边吹过来。";
  const rootText = lead + midField + rest;
  const detailLayers = [{ id: "f1", parentId: "", anchorStart: lead.length, anchorEnd: lead.length + midField.length, anchorText: midField, text: midField, at: 1 }];
  const node = { id: "n1", title: "标题", text: rootText, detailLayers, children: [] };
  const pieces = composeContainerLayerPieces(node, () => node, 2, true, () => 1);
  const blocks = buildLayerRichBlocks(pieces, () => rootText);
  const paras = blocks.filter((b) => b.kind === "paragraph");
  expect(paras.length).toBe(1);
  expect(paras[0].segs.length).toBe(3);
  const json = blocksToRichJson(blocks) as any[];
  const paraBlocks = json.filter((b) => b.type === "paragraph");
  expect(paraBlocks.length).toBe(1);
  expect(blocksExpectedPlain(blocks)).toBe("标题\n" + rootText); // 句子内部没有任何多余换行
});

test("富文本选区映射：第2层字段内选段生成下级锚点时 parentId 为字段 id、坐标相对字段文字", () => {
  const rootText = "一二三四五六七八九十";
  const detailLayers = [{ id: "f1", parentId: "", anchorStart: 2, anchorEnd: 8, anchorText: "三四五六七八", text: "甲段扩写文字内容", at: 1 }];
  const node = { id: "n1", title: "标题", text: rootText, detailLayers, children: [] };
  const pieces = composeContainerLayerPieces(node, () => node, 2, true, () => 1);
  const blocks = buildLayerRichBlocks(pieces, () => rootText);
  const plain = blocksExpectedPlain(blocks);
  const segs = locateSegmentsInPlain(blocks, plain);
  const pos = plain.indexOf("扩写文字");
  const draft = mapRichSelectionToDraft(segs, pos, pos + 4);
  expect(draft).not.toBeNull();
  expect(draft!.parentId).toBe("f1");
  expect(draft!.anchorStart).toBe(2);
  expect(draft!.anchorEnd).toBe(6);
  expect("甲段扩写文字内容".slice(draft!.anchorStart, draft!.anchorEnd)).toBe("扩写文字");
});
