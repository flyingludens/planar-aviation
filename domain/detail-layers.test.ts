import { expect, test } from "nsh/test";
import {
  ROOT_LAYER_DEPTH,
  buildDetailDoc,
  composeDetailPieces,
  createLayerEntry,
  mergeLayerForSelection,
  reconcileFieldEdit,
  layerDepth,
  mapDocSelectionToAnchor,
  maxLayerDepth,
  normalizeDetailLayers,
  piecesPlainText,
  plainOffsetFromPmPos,
  pmPosFromPlainOffset,
  removeLayerEntry,
  shiftRootAnchorsAfterEdit,
  updateLayerEntryText,
} from "./detail-layers.js";
import { normalizeBook } from "./book.js";

const S1 = "这是个好天气";
const S2 = "我们去散步";
const ROOT = S1 + "，" + S2 + "。";
const L2_TEXT = "今天的天气真好，阳光明媚，万里无云";

function makeTwoLayer() {
  const r = createLayerEntry([], {
    parentId: "",
    anchorStart: ROOT.indexOf(S1),
    anchorEnd: ROOT.indexOf(S1) + S1.length,
    anchorText: S1,
    text: L2_TEXT,
    at: 10,
  });
  return { layers: r.layers, entry: r.entry, root: ROOT };
}

test("未挂层级的文字默认属于第 1 层；条目深度沿父链递增且坏形状/成环被清洗", () => {
  expect(ROOT_LAYER_DEPTH).toBe(1);
  expect(maxLayerDepth([])).toBe(1);
  expect(maxLayerDepth(null)).toBe(1);
  const { layers, entry } = makeTwoLayer();
  expect(layerDepth(layers, entry.id)).toBe(2);
  expect(maxLayerDepth(layers)).toBe(2);
  const s3 = "今天的天气";
  const r3 = createLayerEntry(layers, { parentId: entry.id, anchorStart: 0, anchorEnd: s3.length, anchorText: s3, text: "", at: 20 });
  expect(layerDepth(r3.layers, r3.entry.id)).toBe(3);
  expect(maxLayerDepth(r3.layers)).toBe(3);

  const dirty = [null, { id: "" }, { id: "a", parentId: "b", anchorStart: -3 }, { id: "a", text: "重复" }, { id: "b", parentId: "a" }, { id: "s", parentId: "s" }];
  const clean = normalizeDetailLayers(dirty);
  expect(clean.map((e) => e.id).sort()).toEqual(["a", "b", "s"]);
  expect(layerDepth(clean, "a")).toBeGreaterThanOrEqual(2);
});

test("组合片段：第 1 层显示原文，第 2 层原位置替换已有字段、其余原文原位置保留且只读", () => {
  const { layers, root } = makeTwoLayer();
  const p1 = composeDetailPieces(root, layers, 1, "c1");
  expect(piecesPlainText(p1)).toBe(root);
  expect(p1[0].fieldEntryId).toBe("");

  const p2 = composeDetailPieces(root, layers, 2, "c1");
  expect(piecesPlainText(p2)).toBe(L2_TEXT + "，" + S2 + "。");
  expect(p2).toHaveLength(2);
  expect(p2[0].fieldEntryId).toBe(layers[0].id);
  expect(p2[0].sourceDepth).toBe(2);
  expect(p2[1].fieldEntryId).toBe("");
  expect(p2[1].text).toBe("，" + S2 + "。");
  expect(p2[1].anchorParentId).toBe("");
  expect(p2[1].anchorOffset).toBe(S1.length);
});

test("第 3 层视图：有第 3 层的区间换成第 3 层，未细化的上层文字在原位置保留", () => {
  const { layers, entry, root } = makeTwoLayer();
  const s3 = "今天的天气";
  const r3 = createLayerEntry(layers, { parentId: entry.id, anchorStart: 0, anchorEnd: s3.length, anchorText: s3, text: s3, at: 20 });
  const p3 = composeDetailPieces(root, r3.layers, 3);
  expect(piecesPlainText(p3)).toBe(L2_TEXT + "，" + S2 + "。");
  expect(p3.map((p) => p.sourceDepth)).toEqual([3, 2, 1]);
  expect(p3[0].text).toBe(s3);
  expect(p3[0].fieldEntryId).toBe(r3.entry.id);
  expect(p3[1].fieldEntryId).toBe("");
});

test("编辑第 1 层后根锚点自动平移且不错位；删除条目连带后代不殃及旁支", () => {
  const { layers, entry } = makeTwoLayer();
  const nextRoot = "从前，" + ROOT;
  const shifted = shiftRootAnchorsAfterEdit(layers, ROOT, nextRoot);
  expect(shifted[0].anchorStart).toBe(3);
  expect(shifted[0].anchorEnd).toBe(3 + S1.length);
  expect(shifted[0].anchorText).toBe(S1);
  const p = composeDetailPieces(nextRoot, shifted, 2);
  expect(piecesPlainText(p)).toBe("从前，" + L2_TEXT + "，" + S2 + "。");

  const r3 = createLayerEntry(shifted, { parentId: entry.id, anchorStart: 0, anchorEnd: 2, anchorText: "今天", at: 30 });
  const sib = createLayerEntry(r3.layers, { parentId: "", anchorStart: 12, anchorEnd: 15, anchorText: "散步", at: 31 });
  const removed = removeLayerEntry(sib.layers, entry.id);
  expect(removed.map((e) => e.id)).toEqual([sib.entry.id]);
});

test("ProseMirror 文档构建/字段文本提取/选区映射一致（含多 run 混排与换行）", () => {
  const { layers } = makeTwoLayer();
  const s2Start = ROOT.indexOf(S2);
  const r2 = createLayerEntry(layers, { parentId: "", anchorStart: s2Start, anchorEnd: s2Start + S2.length, anchorText: S2, text: "我们去了河边的公园散步", at: 15 });
  const pieces = composeDetailPieces(ROOT, r2.layers, 2, "node-1");
  const built = buildDetailDoc(pieces);
  expect(built.plainText).toBe(piecesPlainText(pieces));

  const anchorMap = mapDocSelectionToAnchor(pieces, built.runs, 1, 5)!;
  expect(anchorMap).not.toBeNull();
  expect(anchorMap.anchorParentId).toBe(pieces[0].fieldEntryId);
  expect(anchorMap.anchorStart).toBe(0);
  expect(anchorMap.anchorEnd).toBe(4);

  const commaPieceIdx = pieces.findIndex((p) => p.text === "，");
  expect(commaPieceIdx).toBeGreaterThan(0);
  const commaRun = built.runs.find((r) => r.pieceIndex === commaPieceIdx)!;
  const mapGap = mapDocSelectionToAnchor(pieces, built.runs, commaRun.from, commaRun.to)!;
  expect(mapGap.anchorParentId).toBe("");
  expect(mapGap.anchorStart).toBe(S1.length);
  expect(mapGap.anchorEnd).toBe(S1.length + 1);

  const plainFull = built.plainText;
  const nextPlain = "今日天朗气清\n惠风和畅" + plainFull.slice(pieces[0].text.length);
  const rec = reconcileFieldEdit(pieces, nextPlain);
  expect(rec.accepted).toBe(true);
  expect(rec.pieces[0].text).toBe("今日天朗气清\n惠风和畅");
  expect(piecesPlainText(rec.pieces)).toBe(nextPlain);
});

test("相邻或重叠的下层字段合并：AB 后接 C 或对 BC 合并成 ABC 一个字段，已有下层文字保留且重叠不重复计", () => {
  // 例子 1：对 AB 建层级后，再对相邻的 C 建层级 → 合并 ABC。
  const r1 = mergeLayerForSelection([], "ABC", { parentId: "", anchorStart: 0, anchorEnd: 2 });
  expect(r1.mergedCount).toBe(0);
  const r2 = mergeLayerForSelection(r1.layers, "ABC", { parentId: "", anchorStart: 2, anchorEnd: 3 });
  expect(r2.mergedCount).toBe(1);
  expect(r2.layers).toHaveLength(1);
  expect(r2.entry.anchorStart).toBe(0);
  expect(r2.entry.anchorEnd).toBe(3);
  expect(r2.entry.anchorText).toBe("ABC");
  expect(r2.entry.text).toBe("ABC");
  expect(r2.entry.id).toBe(r1.entry.id);

  // 例子 2：对 AB 建层级后，再对部分重叠的 BC 建层级 → 同样合并 ABC，不会出现 ABBC 重复字母。
  const ov = mergeLayerForSelection(r1.layers, "ABC", { parentId: "", anchorStart: 1, anchorEnd: 3 });
  expect(ov.layers).toHaveLength(1);
  expect(ov.entry.anchorText).toBe("ABC");
  expect(ov.entry.text).toBe("ABC");

  // 已有 AB 的下层文字已被改写为更细的 T1 时，相邻 C 合并保留 T1 只把 C 的底稿接在对应末尾。
  const editedAB = updateLayerEntryText(r1.layers, r1.entry.id, "比AB更细的描写");
  const mAdj = mergeLayerForSelection(editedAB, "ABC", { parentId: "", anchorStart: 2, anchorEnd: 3 });
  expect(mAdj.entry.text).toBe("比AB更细的描写C");
  expect(mAdj.entry.anchorText).toBe("ABC");

  // 左侧相接扩展：已选 BC，再选 A → 合并区间 ABC，A 的底稿放在前面而非末尾。
  const rBC = mergeLayerForSelection([], "ABC", { parentId: "", anchorStart: 1, anchorEnd: 3 });
  const mLeft = mergeLayerForSelection(rBC.layers, "ABC", { parentId: "", anchorStart: 0, anchorEnd: 1 });
  expect(mLeft.entry.anchorText).toBe("ABC");
  expect(mLeft.entry.text).toBe("ABC");

  // 传桥接合并：已有互不相邻的两段字段，一次选区横跨桥接它们时三者并成一个。
  const b1 = mergeLayerForSelection([], "ABCDE", { parentId: "", anchorStart: 0, anchorEnd: 1 });
  const b2 = mergeLayerForSelection(b1.layers, "ABCDE", { parentId: "", anchorStart: 4, anchorEnd: 5 });
  expect(b2.layers).toHaveLength(2);
  const b3 = mergeLayerForSelection(b2.layers, "ABCDE", { parentId: "", anchorStart: 1, anchorEnd: 4 });
  expect(b3.layers).toHaveLength(1);
  expect(b3.entry.anchorText).toBe("ABCDE");
  expect(b3.entry.text).toBe("ABCDE");

  // 完全重复点同一选段：区间与文字均不变（纯复用）。
  const again = mergeLayerForSelection(r2.layers, "ABC", { parentId: "", anchorStart: 0, anchorEnd: 3 });
  expect(again.layers).toEqual(r2.layers);

  // 组合视图兜底：历史脏数据里的重复锚点仍不拼接重复文字。
  const { layers: baseLayers } = makeTwoLayer();
  const dup = { ...baseLayers[0], id: "l2-dup", text: L2_TEXT, at: 200 };
  expect(piecesPlainText(composeDetailPieces(ROOT, [...baseLayers, dup], 2))).toBe(L2_TEXT + "，" + S2 + "。");
});

test("选区映射：同来源跨段落与段落间隙精确对应字符，跨不同来源不强行映射成错位锚点", () => {
  const multiText = "第一行细化\n第二行细化";
  const tail = "，尾巴原文";
  const pieces = [
    { ownerNodeId: "c1", text: multiText, fieldEntryId: "e1", anchorParentId: "e1", anchorOffset: 0, sourceDepth: 2 },
    { ownerNodeId: "c1", text: tail, fieldEntryId: "", anchorParentId: "", anchorOffset: S1.length, sourceDepth: 1 },
  ];
  const built = buildDetailDoc(pieces);
  const tailRun = built.runs[built.runs.length - 1];
  // 跨字段与只读尾巴的选区收在起始字段片段末尾（anchorParentId 为字段 id，区间不吞尾巴也不截成 1 字）。
  const cross = mapDocSelectionToAnchor(pieces, built.runs, 1, tailRun.from + 2)!;
  expect(cross.anchorParentId).toBe("e1");
  expect(cross.anchorStart).toBe(0);
  expect(cross.anchorEnd).toBe(multiText.length);
  // 同一字段内跨段落选区与引擎选中字符逐字一致。
  const r0 = built.runs[0], r1 = built.runs[1];
  const sameField = mapDocSelectionToAnchor(pieces, built.runs, r0.to - 2, r1.from + 2)!;
  expect(multiText.slice(sameField.anchorStart, sameField.anchorEnd)).toBe("细化\n第二");
  // 段落分隔间隙 [r0.to, r1.from) 应映射为来源里的换行符本身，而不是下一行文字（fuzz 报告的 off-by-one）。
  const singleP = [{ ownerNodeId: "c1", text: "ab\ncd", fieldEntryId: "e1", anchorParentId: "e1", anchorOffset: 0, sourceDepth: 2 }];
  const singleB = buildDetailDoc(singleP);
  const rA = singleB.runs[0], rB = singleB.runs[1];
  const gapSel = mapDocSelectionToAnchor(singleP, singleB.runs, rA.to, rB.from)!;
  expect("ab\ncd".slice(gapSel.anchorStart, gapSel.anchorEnd)).toBe("\n");
});

test("字段被清空成空串时回落底稿 anchorText，保持带标记可编辑不塌成零宽洞", () => {
  const { layers } = makeTwoLayer();
  const cleared = updateLayerEntryText(layers, layers[0].id, "");
  const p = composeDetailPieces(ROOT, cleared, 2);
  expect(piecesPlainText(p)).toBe(S1 + "，" + S2 + "。");
  expect(p.some((piece) => piece.fieldEntryId === layers[0].id && piece.text === S1)).toBe(true);
});

test("合并父条目时下级子条目锚点同步平移：子层文本在下一层视图里不重叠不丢失", () => {
  const root = "0123456789";
  const layers = [
    { id: "A", parentId: "", anchorStart: 0, anchorEnd: 2, anchorText: "01", text: "aabb", at: 1 },
    { id: "B", parentId: "", anchorStart: 3, anchorEnd: 5, anchorText: "34", text: "ccdd", at: 2 },
    { id: "cA", parentId: "A", anchorStart: 0, anchorEnd: 1, anchorText: "a", text: "AA0", at: 3 },
    { id: "cB", parentId: "B", anchorStart: 0, anchorEnd: 1, anchorText: "c", text: "BB0", at: 4 },
  ];
  const res = mergeLayerForSelection(layers, root, { parentId: "", anchorStart: 0, anchorEnd: 4 });
  expect(res.layers).toHaveLength(3); // A 与 B 合并成 1 个 + cA + cB
  const children = res.layers.filter((e) => e.parentId === res.entry.id);
  expect(children).toHaveLength(2);
  // 两子条目区间不重叠且 anchorText 与新位置切片一致
  const sorted = [...children].sort((a, b) => a.anchorStart - b.anchorStart);
  expect(sorted[1].anchorStart).toBeGreaterThanOrEqual(sorted[0].anchorEnd);
  for (const c of children) expect(res.entry.text.slice(c.anchorStart, c.anchorEnd)).toBe(c.anchorText);
  const p3 = piecesPlainText(composeDetailPieces(root, res.layers, 3));
  expect(p3).toContain("AA0");
  expect(p3).toContain("BB0");
});

test("根锚点跨编辑区平移不产生重叠区间；L1 删掉锚点原文后级联清理零宽锚点与后代、不留下空层", () => {
  const layers = [
    { id: "A", parentId: "", anchorStart: 1, anchorEnd: 3, anchorText: "12", text: "FA", at: 1 },
    { id: "B", parentId: "", anchorStart: 4, anchorEnd: 6, anchorText: "45", text: "FB", at: 2 },
    { id: "cA", parentId: "A", anchorStart: 0, anchorEnd: 1, anchorText: "F", text: "sub", at: 3 },
  ];
  const shifted = shiftRootAnchorsAfterEdit(layers, "01234567", "01ZZZ567");
  const roots = shifted.filter((e) => e.parentId === "").sort((a, b) => a.anchorStart - b.anchorStart);
  expect(roots.length).toBe(2);
  expect(roots[1].anchorStart).toBeGreaterThanOrEqual(roots[0].anchorEnd);

  // 把 A 的原文 "12" 从 "01234567" 中删掉（oldText -> 去掉索引 1..3）：A 的锚点坍缩被清理，cA 也级联清理，B 保留
  const afterDel = shiftRootAnchorsAfterEdit(layers, "01234567", "034567");
  expect(afterDel.find((e) => e.id === "A")).toBeUndefined();
  expect(afterDel.find((e) => e.id === "cA")).toBeUndefined();
  expect(afterDel.find((e) => e.id === "B")).toBeDefined();
});

test("纯文本 UTF-16 下标与 ProseMirror 位置互转：多段落与空段落每个边界往返恒等", () => {
  const b = buildDetailDoc([{ text: "第一行abc\n\n第三行中文字", fieldEntryId: "", anchorParentId: "", anchorOffset: 0, sourceDepth: 1 }]);
  const full = b.plainText;
  for (let k = 0; k <= full.length; k++) {
    const pm = pmPosFromPlainOffset(b.doc, k);
    expect(plainOffsetFromPmPos(b.doc, pm)).toBe(k);
  }
  const emptyDoc = buildDetailDoc([]).doc;
  expect(plainOffsetFromPmPos(emptyDoc, pmPosFromPlainOffset(emptyDoc, 0))).toBe(0);
});

test("书稿归一化保留区间版 detailLayers，重开读回不丢", () => {
  const book = normalizeBook({
    title: "层级书",
    nodes: [{ id: "c1", title: "第一章", level: "chapter", text: S1, detailLayers: [{ id: "l2", parentId: "", anchorStart: 0, anchorEnd: S1.length, anchorText: S1, text: "今天的天气真好", at: 100 }] }],
  });
  expect(book.nodes[0].detailLayers).toHaveLength(1);
  expect(book.nodes[0].detailLayers[0].anchorEnd).toBe(S1.length);
  const round = normalizeBook(JSON.parse(JSON.stringify(book)));
  expect(round.nodes[0].detailLayers).toEqual(book.nodes[0].detailLayers);
  expect(normalizeBook({ nodes: [{ id: "c2", text: "没层级" }] }).nodes[0].detailLayers).toEqual([]);
});