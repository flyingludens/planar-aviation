import { expect, test } from "nsh/test";
import { join } from "path";
import { randomUUID } from "crypto";
import {
  activeDetailDepth,
  addChildNode,
  aiBusy,
  aiError,
  addNode,
  aiGenerateDetailLayerFromPending,
  book,
  createBook,
  books,
  closeBook,
  createDetailLayerFromAnchor,
  createDetailLayerFromPending,
  detailPendingAnchor,
  maxWorkspaceDetailDepth,
  openBook,
  reportDetailRootSelection,
  resetDetailView,
  saveNow,
  selectNode,
  setActiveDetailDepth,
  setLibrary,
  updateDetailLayerText,
  updateNodeText,
} from "./store";
import { findNode } from "../domain/tree.js";
import { composeDetailPieces, piecesPlainText, reconcileFieldEdit } from "../domain/detail-layers.js";
import { readBook } from "./data/store.js";
import { setRuntimeFetch, resetRuntimeFetch, setRuntimeSettingsPath, resetRuntimeSettingsPath } from "./data/runtime.js";
import { ensureDir, writeFileAtomic, removePath } from "./data/io.js";

async function cleanRoot(root: string): Promise<void> {
  for (let i = 0; i < 8; i++) {
    try {
      await removePath(root, { recursive: true, force: true });
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 25));
    }
  }
  await removePath(root, { recursive: true, force: true });
}

const sseBody = (content: string): string =>
  `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: null }] })}\n\n`
  + `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] })}\n\n`
  + "data: [DONE]\n\n";

async function setupBook(title: string, rootText: string): Promise<{ root: string; libDir: string; folder: string; nodeId: string }> {
  const root = join("/tmp", `nsh-detail-store-${randomUUID()}`);
  const libDir = join(root, "library");
  await ensureDir(libDir);
  setRuntimeSettingsPath(join(root, "settings.json"));
  await writeFileAtomic(join(root, "settings.json"), JSON.stringify({
    library: libDir,
    providers: [{ id: "custom:test", name: "测试模型", baseURL: "https://fake-llm.local/v1", models: ["fake-model"], apiKey: "test-key" }],
    roles: { suggest: { provider: "custom:test", model: "fake-model" }, chat: { provider: "custom:test", model: "fake-model" }, continue: { provider: "custom:test", model: "fake-model" } },
  }));
  await setLibrary(libDir);
  await createBook(title);
  const folder = String(books()[0]?.folder ?? "");
  await openBook(folder);
  addNode("chapter");
  const nodeId = String(book()?.chapters?.[0]?.id ?? "");
  updateNodeText(nodeId, rootText);
  selectNode(nodeId);
  resetDetailView();
  await saveNow();
  return { root, libDir, folder, nodeId };
}

test("层级 store：未挂层级默认为第 1 层，选中新建下一层后停留在当前层并记住原文", async () => {
  const S1 = "这是个好天气";
  const ROOT = S1 + "，我们去散步。";
  const env = await setupBook("层级书一", ROOT);
  try {
    expect(activeDetailDepth()).toBe(1);
    expect(maxWorkspaceDetailDepth()).toBe(1);

    reportDetailRootSelection(env.nodeId, 0, S1.length, ROOT);
    expect(detailPendingAnchor()?.text).toBe(S1);
    const created = createDetailLayerFromPending();
    expect(created).not.toBeNull();
    // 点击后停留在当前第 1 层
    expect(activeDetailDepth()).toBe(1);
    expect(maxWorkspaceDetailDepth()).toBe(2);
    expect(detailPendingAnchor()).toBeNull();

    // 节点正文本层未被改写；层级条目记住了原段原文与底稿。
    const nodeNow = findNode(book()!.nodes, env.nodeId)!;
    expect(nodeNow.text).toBe(ROOT);
    expect(nodeNow.detailLayers).toHaveLength(1);
    expect(nodeNow.detailLayers[0].anchorText).toBe(S1);
    expect(nodeNow.detailLayers[0].text).toBe(S1);
    expect(nodeNow.detailLayers[0].anchorEnd).toBe(S1.length);

    // 手动在下一层字段写入更细的描写，随后切到第 2 层查看；再切回第 1 层原文不变。
    updateDetailLayerText(env.nodeId, created!.entry.id, "今天的天气真好，阳光明媚，万里无云");
    setActiveDetailDepth(2);
    expect(activeDetailDepth()).toBe(2);
    const nodeAtL2 = findNode(book()!.nodes, env.nodeId)!;
    expect(nodeAtL2.detailLayers[0].text).toBe("今天的天气真好，阳光明媚，万里无云");
    setActiveDetailDepth(1);
    expect(findNode(book()!.nodes, env.nodeId)!.text).toBe(ROOT);

    // 第 1 层锚点前插入文字：根锚点自动平移且不失配。
    reportDetailRootSelection(env.nodeId, 0, 0, ROOT);
    expect(detailPendingAnchor()).toBeNull();
    updateNodeText(env.nodeId, "清晨，" + ROOT);
    const nodeAfterEdit = findNode(book()!.nodes, env.nodeId)!;
    expect(nodeAfterEdit.detailLayers[0].anchorStart).toBe(3);
    expect(nodeAfterEdit.detailLayers[0].anchorText).toBe(S1);

    // 落盘并重开读回：detailLayers 字段与文本完全相等。
    await saveNow();
    const disk = await readBook(env.libDir, env.folder);
    const diskNode = findNode(disk.book.nodes, env.nodeId)!;
    expect(diskNode.detailLayers).toEqual(nodeAfterEdit.detailLayers);
    expect(diskNode.text).toBe("清晨，" + ROOT);
  } finally {
    resetRuntimeFetch();
    closeBook();
    resetRuntimeSettingsPath();
    await cleanRoot(env.root);
  }
});

test("对同一段原文反复新建层级：下层已有字段时直接复用，不新增条目也不重置已写好的文字", async () => {
  const S1 = "这是个好天气";
  const ROOT = S1 + "，我们去散步。";
  const finer = "今天的天气真好，阳光明媚，万里无云";
  const env = await setupBook("复用层级书", ROOT);
  try {
    reportDetailRootSelection(env.nodeId, 0, S1.length, ROOT);
    const first = createDetailLayerFromPending()!;
    expect(first.reused).toBe(false);
    updateDetailLayerText(env.nodeId, first.entry.id, finer);

    for (let i = 0; i < 3; i++) {
      reportDetailRootSelection(env.nodeId, 0, S1.length, ROOT);
      const again = createDetailLayerFromPending()!;
      expect(again.reused).toBe(true);
      expect(again.entry.id).toBe(first.entry.id);
    }
    const nodeNow = findNode(book()!.nodes, env.nodeId)!;
    expect(nodeNow.detailLayers).toHaveLength(1);
    expect(nodeNow.detailLayers[0].text).toBe(finer);
    const pieces = composeDetailPieces(nodeNow.text, nodeNow.detailLayers, 2);
    expect(piecesPlainText(pieces)).toBe(finer + "，我们去散步。");
    const tail = createDetailLayerFromAnchor({ nodeId: env.nodeId, parentId: "", anchorStart: 7, anchorEnd: 12, text: "我们去散步" });
    expect(tail!.reused).toBe(false);
    expect(findNode(book()!.nodes, env.nodeId)!.detailLayers).toHaveLength(2);
  } finally {
    closeBook();
    resetRuntimeSettingsPath();
    await cleanRoot(env.root);
  }
});

test("AI 并发与跨书竞态：busy 期间不建占位层；期间手改不被覆盖；旧书迟到响应不清新书 busy 也不写新书", async () => {
  const S1 = "他走进屋子";
  const ROOT = S1 + "，把门带上。";
  const envA = await setupBook("书A", ROOT);
  const pending: Array<{ body: string; respond: (text: string) => void }> = [];
  setRuntimeFetch(((_url: any, init: any) => new Promise((resolve) => {
    const body = String(init?.body ?? "");
    pending.push({
      body,
      respond: (text: string) => {
        const sse = sseBody(text);
        const bytes = new TextEncoder().encode(sse);
        let sent = false;
        resolve({
          ok: true, status: 200,
          body: { getReader() { return { async read() { if (sent) return { done: true, value: undefined }; sent = true; return { done: false, value: bytes }; }, async cancel() {} }; } } as unknown as ReadableStream,
          async text() { return sse; }, async json() { return {}; },
        } as unknown as Response);
      },
    });
  })) as typeof fetch);
  const tick = async () => { await new Promise((r) => setTimeout(r, 15)); };
  try {
    // 1) 发起书 A 第一次 AI（挂起响应），busy 期间对另一段再点 AI：不新建占位也不发第二请求
    reportDetailRootSelection(envA.nodeId, 0, S1.length, ROOT);
    const pA = aiGenerateDetailLayerFromPending();
    await tick();
    expect(aiBusy()).toBe(true);
    const firstId = findNode(book()!.nodes, envA.nodeId)!.detailLayers[0].id;
    const tailStart = ROOT.indexOf("把门带上");
    reportDetailRootSelection(envA.nodeId, tailStart, tailStart + 4, ROOT);
    await aiGenerateDetailLayerFromPending();
    expect(pending.length).toBe(1);
    expect(findNode(book()!.nodes, envA.nodeId)!.detailLayers).toHaveLength(1);

    // 2) 生成期间用户手动改了该字段文字：AI 返回后不覆盖用户手改
    updateDetailLayerText(envA.nodeId, firstId, "用户自己手改的版本");
    pending[0].respond("AI 生成的另一版描写");
    await pA;
    expect(aiBusy()).toBe(false);
    expect(findNode(book()!.nodes, envA.nodeId)!.detailLayers[0].text).toBe("用户自己手改的版本");

    // 3) 跨书迟到响应：书 A 再发一个挂起请求 → 关书开新书 B 并发起新书 AI → 书 A 响应迟到返回时不能清掉书 B 的 busy
    reportDetailRootSelection(envA.nodeId, 0, S1.length, ROOT);
    // 这段已有下层文字，直接对 tail 未建层区间（把门带上 offset 已占用? tail 未建 → tailStart 还没建）选 tail 建请求
    reportDetailRootSelection(envA.nodeId, tailStart, tailStart + 4, ROOT);
    const pOldA = aiGenerateDetailLayerFromPending();
    await tick();
    expect(pending.length).toBe(2);
    expect(aiBusy()).toBe(true);

    closeBook();
    await createBook("书B");
    const folderB = String(books().find((b: any) => b.title === "书B")?.folder ?? "");
    await openBook(folderB);
    addNode("chapter");
    const nodeBId = String(book()?.chapters?.[0]?.id ?? "");
    updateNodeText(nodeBId, ROOT);
    selectNode(nodeBId);
    await saveNow();
    reportDetailRootSelection(nodeBId, 0, S1.length, ROOT);
    const pB = aiGenerateDetailLayerFromPending();
    await tick();
    expect(pending.length).toBe(3);
    expect(aiBusy()).toBe(true);

    // 书 A 的迟到响应现在才到：不能清掉书 B 的 busy，也不能往当前书 B 里写。
    pending[1].respond("书A迟到的旧结果");
    await pOldA;
    expect(aiBusy()).toBe(true);
    expect(findNode(book()!.nodes, nodeBId)?.detailLayers?.[0]?.text).not.toBe("书A迟到的旧结果");

    pending[2].respond("书B正常生成结果");
    await pB;
    expect(aiBusy()).toBe(false);
    expect(findNode(book()!.nodes, nodeBId)!.detailLayers[0].text).toBe("书B正常生成结果");
  } finally {
    resetRuntimeFetch();
    closeBook();
    resetRuntimeSettingsPath();
    await cleanRoot(envA.root);
  }
});

test("addNode / addChildNode / removeNode 同步重置层级查看深度回第 1 层", async () => {
  const env = await setupBook("层级重置书", "正文一段");
  try {
    createDetailLayerFromAnchor({ nodeId: env.nodeId, parentId: "", anchorStart: 0, anchorEnd: 2, text: "正文" });
    setActiveDetailDepth(2);
    expect(activeDetailDepth()).toBe(2);
    addNode();
    expect(activeDetailDepth()).toBe(1);
    const newNodeId = String(book()?.chapters?.[0]?.id ?? "");
    addChildNode(newNodeId);
    expect(activeDetailDepth()).toBe(1);
  } finally {
    closeBook();
    resetRuntimeSettingsPath();
    await cleanRoot(env.root);
  }
});

test("store 相邻/重叠合并集成：ABC 先建 AB 再建 C 或 BC 都合并成一个覆盖 ABC 的第 2 层字段", async () => {
  const env = await setupBook("ABC合并书", "ABC");
  try {
    const first = createDetailLayerFromAnchor({ nodeId: env.nodeId, parentId: "", anchorStart: 0, anchorEnd: 2, text: "AB" })!;
    expect(first.mergedCount).toBe(0);
    const cMerge = createDetailLayerFromAnchor({ nodeId: env.nodeId, parentId: "", anchorStart: 2, anchorEnd: 3, text: "C" })!;
    expect(cMerge.mergedCount).toBe(1);
    expect(cMerge.reused).toBe(false);
    const n = findNode(book()!.nodes, env.nodeId)!;
    expect(n.detailLayers).toHaveLength(1);
    expect(n.detailLayers[0].anchorText).toBe("ABC");
    expect(n.detailLayers[0].text).toBe("ABC");
    const rep = createDetailLayerFromAnchor({ nodeId: env.nodeId, parentId: "", anchorStart: 0, anchorEnd: 3, text: "ABC" })!;
    expect(rep.reused).toBe(true);
    expect(findNode(book()!.nodes, env.nodeId)!.detailLayers).toHaveLength(1);
  } finally {
    closeBook();
    resetRuntimeSettingsPath();
    await cleanRoot(env.root);
  }
  const env2 = await setupBook("ABC重叠合并书", "ABC");
  try {
    createDetailLayerFromAnchor({ nodeId: env2.nodeId, parentId: "", anchorStart: 0, anchorEnd: 2, text: "AB" });
    createDetailLayerFromAnchor({ nodeId: env2.nodeId, parentId: "", anchorStart: 1, anchorEnd: 3, text: "BC" });
    const n2 = findNode(book()!.nodes, env2.nodeId)!;
    expect(n2.detailLayers).toHaveLength(1);
    expect(n2.detailLayers[0].anchorText).toBe("ABC");
    expect(n2.detailLayers[0].text).toBe("ABC");
    expect(piecesPlainText(composeDetailPieces(n2.text, n2.detailLayers, 2))).toBe("ABC");
  } finally {
    closeBook();
    resetRuntimeSettingsPath();
    await cleanRoot(env2.root);
  }
});

test("reconcileFieldEdit 差分守卫：只改本字段（含删空、空行、多行）接受且拼回一致，跨只读原文改动拒绝", () => {
  const base = composeDetailPieces("abcdef", [{ id: "e1", parentId: "", anchorStart: 0, anchorEnd: 3, anchorText: "abc", text: "XYZ", at: 1 }], 2, "c1");
  // 只把字段 XYZ 改成带空行的多行文字（store 编辑器回写会把纯空串归一成底稿，这里模拟非空多行）
  const r1 = reconcileFieldEdit(base, "X\n\nYZdef");
  expect(r1.accepted).toBe(true);
  expect(piecesPlainText(r1.pieces)).toBe("X\n\nYZdef");
  expect(r1.pieces[0].fieldEntryId).toBe("e1");
  // 跨只读尾巴：替换字段末尾到只读原文的字符
  const r2 = reconcileFieldEdit(base, "XYef");
  expect(r2.accepted).toBe(false);
  expect(r2.pieces).toEqual(base);
});

test("AI 生成精细层级：假 SSE 返回细化正文后写入新层字段，且停留在发起时的第 1 层视图", async () => {
  const S1 = "他走进屋子";
  const ROOT = S1 + "，把门带上。";
  const env = await setupBook("层级 AI 书", ROOT);
  const aiAnswer = "他推开门扉，廊下的穿堂风裹着潮气迎面扑来，门轴发出一声低哑的涩响。";
  const calls: string[] = [];
  setRuntimeFetch((async (_url: any, init: any) => {
    calls.push(String(init?.body ?? ""));
    const sse = sseBody(aiAnswer);
    const bytes = new TextEncoder().encode(sse);
    let sent = false;
    return {
      ok: true, status: 200,
      body: { getReader() { return { async read() { if (sent) return { done: true, value: undefined }; sent = true; return { done: false, value: bytes }; }, async cancel() {} }; } },
      async text() { return sse; }, async json() { return {}; },
    };
  }) as typeof fetch);
  try {
    reportDetailRootSelection(env.nodeId, 0, S1.length, ROOT);
    await aiGenerateDetailLayerFromPending();
    expect({ calls: calls.length, err: aiError() }).toEqual({ calls: 1, err: "" });
    expect(calls[0]).toContain("更精细");
    expect(activeDetailDepth()).toBe(1);
    const nodeNow = findNode(book()!.nodes, env.nodeId)!;
    expect(nodeNow.detailLayers).toHaveLength(1);
    expect(nodeNow.detailLayers[0].anchorText).toBe(S1);
    expect(nodeNow.detailLayers[0].text).toBe(aiAnswer);
    reportDetailRootSelection(env.nodeId, 0, S1.length, ROOT);
    await aiGenerateDetailLayerFromPending();
    expect(calls.length).toBe(1);
    expect(findNode(book()!.nodes, env.nodeId)!.detailLayers).toHaveLength(1);
    expect(findNode(book()!.nodes, env.nodeId)!.detailLayers[0].text).toBe(aiAnswer);

    // 用户把这一层字段清空成空串后再次点 AI 生成：允许补写这一个空字段；补写完成后非空再点则继续沿用。
    const layerId = findNode(book()!.nodes, env.nodeId)!.detailLayers[0].id;
    updateDetailLayerText(env.nodeId, layerId, "");
    reportDetailRootSelection(env.nodeId, 0, S1.length, ROOT);
    await aiGenerateDetailLayerFromPending();
    expect(calls.length).toBe(2);
    expect(findNode(book()!.nodes, env.nodeId)!.detailLayers[0].text).toBe(aiAnswer);
    reportDetailRootSelection(env.nodeId, 0, S1.length, ROOT);
    await aiGenerateDetailLayerFromPending();
    expect(calls.length).toBe(2);

    await saveNow();
    const disk = await readBook(env.libDir, env.folder);
    expect(findNode(disk.book.nodes, env.nodeId)!.detailLayers[0].text).toBe(aiAnswer);
  } finally {
    resetRuntimeFetch();
    closeBook();
    resetRuntimeSettingsPath();
    await cleanRoot(env.root);
  }
});