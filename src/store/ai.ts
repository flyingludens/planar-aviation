/** store 模型与 AI 域：模型/服务商/生图配置、润色/续写/问答/审阅/锐评/精细层生成、提案采纳重试与调查 AI。 */
import { flattenDetailLayers, mergeLayerForSelection, updateLayerEntryText } from "../../domain/detail-layers";
import { hashText } from "../../domain/hash";
import { findNode, mapNode } from "../../domain/tree";
import * as boardData from "../data/board-ops";
import * as libraryData from "../data/library";
import * as modelSettingsData from "../data/model-settings";
import * as writingData from "../data/writing";
import { aiBusySignal, aiErrorSignal, aiNoteSignal, answersSignal, boardBusySignal, boardDecisionsSignal, boardProposalSignal, boardTokenSignal, bookSignal, bookTokenSignal, catalogSignal, chatEffortsSignal, chatSignal, clampOffset, currentFolderSignal, detailPendingAnchorSignal, editorSelectionKnownSignal, editorSelectionSignal, errorText, imageSignal, inheritedSignal, librarySignal, modelsFileSignal, notify, overridesSignal, polishRunningSignal, proposalSignal, proposalStreamTextSignal, providersSignal, roleModelsSignal, runtimeState, savedAtSignal, scanSignal, setBookState, storeFailure } from "./base";
import type { ChatState, DetailAnchorDraft, EditorContext } from "./base";
import { applyBoardChanges, book, chapterId, chapterOf, createDetailLayerFromAnchor, editorContext, loadProposals, patchBoardEntity, resetBoardDecisions, setProposalStatus, sourceTextForAnchor, updateNodeText } from "./book";
import { commitNodes, saveNow } from "./save";
import { setDockOpen } from "./ui";

export const roleModels = (): any | null => roleModelsSignal();

export const catalog = (): any[] => catalogSignal();

export const chatEfforts = (): any[] => chatEffortsSignal();

export const providers = (): any[] => providersSignal();

export const imageSettings = (): any => imageSignal();

export const modelOverrides = (): any => overridesSignal();

export const inheritedModel = (): any => inheritedSignal();

export const modelsFile = (): string => modelsFileSignal();

export const proposal = (): any | null => proposalSignal();

export const aiError = (): string => aiErrorSignal();

export const aiBusy = (): boolean => aiBusySignal();

export const scan = (): any | null => scanSignal();

export const chat = (): ChatState => chatSignal();

export const boardProposal = (): any | null => boardProposalSignal();

export const boardDecisions = (): Record<number, string> => boardDecisionsSignal();

export const boardBusy = (): boolean => boardBusySignal();

async function runDetailAiWrite(nodeId: string, layerId: string, anchorText: string, parentContext: string, depth: number, expectedCurrentText: string): Promise<void> {
  if (aiBusySignal()) {
    notify("AI 正在生成中，稍后再试", "warn");
    return;
  }
  const seq = ++runtimeState.detailAiRequestSeq;
  const folderAtStart = currentFolderSignal();
  aiErrorSignal.set("");
  aiNoteSignal.set("生成第 " + String(depth) + " 层细化描写");
  aiBusySignal.set(true);
  try {
    const res = await writingData.generateDetailLayer({
      bookFolder: folderAtStart,
      chapterId: nodeId,
      anchorText,
      parentContext,
      depth,
    });
    // 旧请求迟到（期间切了书或发起了更新的生成）：不碰当前会话的 busy/错误，也不往当前书里写。
    if (seq !== runtimeState.detailAiRequestSeq || currentFolderSignal() !== folderAtStart) return;
    const nextText = String(res?.text ?? "").trim();
    if (nextText === "") {
      aiErrorSignal.set("这次没有生成出细化内容，可以再试一次。");
      return;
    }
    const latest = bookSignal();
    if (latest === null) return;
    // 生成期间用户已在该字段里手动改过字时，不覆盖用户手改。
    const curNode = findNode(latest.nodes, nodeId);
    const curEntry = curNode ? flattenDetailLayers(curNode.detailLayers).find((e) => e.id === layerId) : undefined;
    if (curEntry !== undefined && curEntry.text !== expectedCurrentText) {
      notify("生成期间该字段有手动修改，已保留你写的版本", "info");
      return;
    }
    const nextNodes = mapNode(latest.nodes, nodeId, (node: any) => ({
      ...node,
      detailLayers: updateLayerEntryText(node.detailLayers, layerId, nextText),
    }));
    commitNodes(nextNodes, false);
  } catch (failure) {
    if (seq === runtimeState.detailAiRequestSeq && currentFolderSignal() === folderAtStart) aiErrorSignal.set(errorText(failure));
  } finally {
    if (seq === runtimeState.detailAiRequestSeq) {
      aiBusySignal.set(false);
      aiNoteSignal.set("");
    }
  }
}

export async function aiGenerateDetailLayerFromPending(): Promise<void> {
  await aiGenerateDetailLayerFromAnchor(detailPendingAnchorSignal());
}

export async function aiGenerateDetailLayerFromAnchor(anchorInput: DetailAnchorDraft | null): Promise<void> {
  const a = anchorInput;
  if (a === null || a.text.trim() === "") return;
  // busy 前置拦截：不在 AI 进行中创建占位层再丢弃请求。
  if (aiBusySignal()) {
    notify("AI 正在生成中，稍后再试", "warn");
    return;
  }
  const current = bookSignal();
  if (current === null) return;
  const n = findNode(current.nodes, a.nodeId);
  if (n === undefined) return;
  const srcText = sourceTextForAnchor(n, a.parentId);
  const s0 = Math.max(0, Math.min(srcText.length, a.anchorStart));
  const s1 = Math.max(s0, Math.min(srcText.length, a.anchorEnd));
  const mergedProbe = mergeLayerForSelection(n.detailLayers, srcText, { parentId: a.parentId, anchorStart: s0, anchorEnd: s1 });
  if (mergedProbe.mergedCount > 0) {
    const res = createDetailLayerFromAnchor(a);
    if (res !== null && String(res.entry.text ?? "").trim() === "") {
      await runDetailAiWrite(res.nodeId, res.entry.id, String(res.entry.anchorText || a.text), srcText, res.depth, String(res.entry.text ?? ""));
    }
    return;
  }
  const created = createDetailLayerFromAnchor(a);
  if (created === null || created.mergedCount !== 0) return;
  // parentContext 传直接父层文本 srcText（生成第 3 层时就是上层 L2 描写正文，而不是第 1 层根正文）。
  await runDetailAiWrite(created.nodeId, created.entry.id, String(created.entry.anchorText ?? ""), srcText, created.depth, String(created.entry.text ?? ""));
}

export async function refreshModels(): Promise<void> {
  try {
    const roleMeta = await modelSettingsData.getMeta();
    roleModelsSignal.set(roleMeta.roles ?? null);
  } catch (failure) {
    roleModelsSignal.set(null);
    throw storeFailure(failure, "REFRESH_MODELS_FAILED");
  }
  try {
    const modelCatalog = await modelSettingsData.listModelCatalog();
    catalogSignal.set(Array.isArray(modelCatalog.groups) ? modelCatalog.groups : []);
  } catch (failure) {
    catalogSignal.set([]);
    throw storeFailure(failure, "REFRESH_MODELS_FAILED");
  }
}

export async function loadChatEfforts(): Promise<void> {
  const selected = roleModelsSignal()?.chat;
  if (selected === null || selected === undefined) {
    chatEffortsSignal.set([]);
    return;
  }
  try {
    const effortCatalog = await modelSettingsData.modelEfforts({ provider: selected.provider, model: selected.model });
    chatEffortsSignal.set(Array.isArray(effortCatalog.efforts) ? effortCatalog.efforts : []);
  } catch (failure) {
    chatEffortsSignal.set([]);
    throw storeFailure(failure, "LOAD_CHAT_EFFORTS_FAILED");
  }
}

export async function loadModelsPage(): Promise<void> {
  try {
    const settings = await modelSettingsData.getModelSettings();
    roleModelsSignal.set(settings.roles ?? null);
    overridesSignal.set(settings.overrides ?? {});
    inheritedSignal.set(settings.inherited ?? null);
    imageSignal.set(settings.image ?? imageSignal());
    modelsFileSignal.set(typeof settings.file === "string" ? settings.file : "");
    if (typeof settings.library === "string" && settings.library !== "") librarySignal.set(settings.library);
    const list = await modelSettingsData.listCustomProviders();
    providersSignal.set(Array.isArray(list.providers) ? list.providers : []);
    await refreshModels();
  } catch (failure) {
    notify(errorText(failure), "error", "settings");
    throw storeFailure(failure, "LOAD_MODELS_PAGE_FAILED");
  }
}

export async function setModel(role: string, selection: any): Promise<boolean> {
  try {
    await modelSettingsData.setRoleModel({ role: role, selection: selection });
    await loadModelsPage();
    notify("已生效", "info", "settings");
    return true;
  } catch (failure) {
    notify(errorText(failure), "error", "settings");
    throw storeFailure(failure, "SET_MODEL_FAILED");
  }
}

export async function setImage(image: any): Promise<boolean> {
  try {
    await modelSettingsData.setImageSettings({ image: image });
    await loadModelsPage();
    return true;
  } catch (failure) {
    notify(errorText(failure), "error", "settings");
    throw storeFailure(failure, "SET_IMAGE_FAILED");
  }
}

export async function saveProvider(provider: any): Promise<{ ok: boolean; error?: string }> {
  try {
    await modelSettingsData.saveCustomProvider({ provider: provider });
    await loadModelsPage();
    return { ok: true };
  } catch (failure) {
    const error = errorText(failure);
    notify(error, "error");
    throw storeFailure(failure, "SAVE_PROVIDER_FAILED");
  }
}

export async function setProviderModelEnabled(providerId: string, modelId: string, enabled: boolean): Promise<boolean> {
  try {
    const result = await modelSettingsData.setCustomModelEnabled({ providerId, modelId, enabled });
    providersSignal.set(Array.isArray(result.providers) ? result.providers : []);
    await loadModelsPage();
    return true;
  } catch (failure) {
    notify(errorText(failure), "error", "settings");
    throw storeFailure(failure, "SET_PROVIDER_MODEL_FAILED");
  }
}

export async function deleteProvider(id: string): Promise<boolean> {
  try {
    await modelSettingsData.deleteCustomProvider({ id: id });
    await loadModelsPage();
    return true;
  } catch (failure) {
    notify(errorText(failure), "error", "settings");
    throw storeFailure(failure, "DELETE_PROVIDER_FAILED");
  }
}

export async function testProvider(provider: any): Promise<any> {
  try {
    return { ok: true, ...(await modelSettingsData.testProvider(provider)) };
  } catch (failure) {
    throw storeFailure(failure, "TEST_PROVIDER_FAILED");
  }
}

export async function providerModels(input: any): Promise<{ ok: boolean; models: any[]; error?: string }> {
  try {
    const providerCatalog = await modelSettingsData.fetchCustomProviderModels(input);
    return { ok: true, models: Array.isArray(providerCatalog.models) ? providerCatalog.models : [] };
  } catch (failure) {
    throw storeFailure(failure, "PROVIDER_MODELS_FAILED");
  }
}

export async function loadImageModels(): Promise<any[]> {
  try {
    const imageCatalog = await modelSettingsData.listImageModels(imageSignal() ?? {});
    return Array.isArray(imageCatalog.models) ? imageCatalog.models : [];
  } catch (failure) {
    throw storeFailure(failure, "LOAD_IMAGE_MODELS_FAILED");
  }
}

export function clearScan(): void {
  scanSignal.set(null);
}

export function dismissProposal(): void {
  proposalSignal.set(null);
  aiErrorSignal.set("");
}

export function closeChatComposer(): void {
  chatSignal.update((c) => ({ ...c, open: false }));
}

export function toggleChatComposer(): void {
  const next = !chatSignal().open;
  clearScan();
  chatSignal.update((c) => ({ ...c, open: next }));
  if (next) {
    setDockOpen(true);
    void loadChatEfforts().catch(() => {});
  }
}

export function setChatOpen(open: boolean): void {
  if (open) clearScan();
  chatSignal.update((c) => ({ ...c, open }));
  if (open) {
    setDockOpen(true);
    void loadChatEfforts().catch(() => {});
  }
}

export function setChatDraft(draft: string): void {
  chatSignal.update((c) => ({ ...c, draft }));
}

export function setScanSteer(value: string): void {
  scanSignal.update((s) => (s === null ? s : { ...s, steer: value }));
}

export async function runReview(): Promise<void> {
  const chapter = chapterOf();
  if (chapter === undefined) return;
  clearScan();
  aiErrorSignal.set("");
  chatSignal.update((c) => ({ ...c, open: false }));
  scanSignal.set({ kind: "review", busy: true, error: "", issues: [], truncated: false });
  setDockOpen(true);
  try {
    const review = await writingData.reviewChapter({ bookFolder: currentFolderSignal(), chapterId: chapter.id, text: String(chapter.text ?? "") });
    scanSignal.set({ kind: "review", busy: false, error: "", issues: review.issues ?? [], truncated: review.truncated === true });
  } catch (failure) {
    scanSignal.set({ kind: "review", busy: false, error: errorText(failure), issues: [], truncated: false });
    throw storeFailure(failure, "RUN_REVIEW_FAILED");
  }
}

export async function runCritique(direction: string, options?: { reuseContext?: boolean }): Promise<void> {
  const chapter = chapterOf();
  if (chapter === undefined) return;
  const text = String(chapter.text ?? "");
  let context: { before: string; after: string };
  if (options?.reuseContext === true && runtimeState.lastCritiqueCaret !== null && runtimeState.lastCritiqueCaret.chapterId === chapter.id) {
    context = runtimeState.lastCritiqueCaret;
  } else {
    const live = editorContext({ lead: 1200, trail: 400 });
    context = { before: live.before, after: live.after };
    runtimeState.lastCritiqueCaret = { chapterId: chapter.id, ...context };
  }
  clearScan();
  aiErrorSignal.set("");
  chatSignal.update((c) => ({ ...c, open: false }));
  aiNoteSignal.set(String(direction ?? "").trim());
  scanSignal.set({ kind: "critique", busy: true, error: "", issues: [], critique: null, truncated: false });
  setDockOpen(true);
  try {
    const critique = await writingData.critiqueChapter({
      bookFolder: currentFolderSignal(),
      chapterId: chapter.id,
      before: context.before,
      after: context.after,
      text,
      direction,
    });
    scanSignal.set({ kind: "critique", busy: false, error: "", issues: [], critique: critique.critique ?? null, truncated: critique.truncated === true });
  } catch (failure) {
    scanSignal.set({ kind: "critique", busy: false, error: errorText(failure), issues: [], critique: null, truncated: false });
    throw storeFailure(failure, "RUN_CRITIQUE_FAILED");
  } finally {
    aiNoteSignal.set("");
  }
}

async function askSelectionWith(
  selection: string,
  wholeText: string,
  range: { start: number; end: number },
  context: EditorContext | null,
  instruction: string,
): Promise<void> {
  const chapter = chapterOf();
  if (chapter === undefined) return;
  if (selection.trim() === "") {
    aiErrorSignal.set("先选中一段文字，再让 AI 润色。");
    return;
  }
  clearScan();
  chatSignal.update((c) => ({ ...c, open: false }));
  aiErrorSignal.set("");
  runtimeState.polishAbortController?.abort();
  const ctrl = new AbortController();
  runtimeState.polishAbortController = ctrl;
  polishRunningSignal.set(true);
  aiBusySignal.set(true);
  proposalSignal.set(null);
  proposalStreamTextSignal.set("");
  aiNoteSignal.set(instruction.trim());
  setDockOpen(true);
  try {
    const ask = instruction.trim() !== "" ? instruction.trim() : "只改选中的这段（保持长度相近）";
    const current = context ?? editorContext({ lead: 400, trail: 200 });
    const before = current.before.slice(-400);
    const after = current.after.slice(0, 200);
    const rewriteResult = await writingData.suggestRewrite({
      bookFolder: currentFolderSignal(),
      chapterId: chapter.id,
      text: selection,
      instruction: ask,
      role: undefined,
      before,
      after,
      signal: ctrl.signal,
      onDelta: (partial: string) => {
        if (!ctrl.signal.aborted) proposalStreamTextSignal.set(previewStreamText(partial));
      },
    });
    if (ctrl.signal.aborted) return;
    const proposed = String(rewriteResult?.suggestion?.proposedText ?? "").trim();
    if (proposed === "") {
      aiErrorSignal.set("这一段没有可改的内容。");
      return;
    }
    proposalSignal.set({
      ...(rewriteResult.suggestion ?? {}),
      kind: "rewrite",
      chapterId: chapter.id,
      baseText: selection,
      proposedText: proposed,
      wholeText,
      from: range.start,
      to: range.end,
      context: current,
    });
  } catch (failure) {
    if (ctrl.signal.aborted || (failure as any)?.name === "AbortError") return;
    aiErrorSignal.set(errorText(failure));
  } finally {
    if (runtimeState.polishAbortController === ctrl) {
      runtimeState.polishAbortController = null;
      proposalStreamTextSignal.set("");
      polishRunningSignal.set(false);
      aiBusySignal.set(false);
      aiNoteSignal.set("");
      if (ctrl.signal.aborted && proposalSignal() === null && scan() === null) setDockOpen(false);
    }
  }
}

export function polishRunning(): boolean {
  return polishRunningSignal();
}

export function proposalStreamText(): string {
  return proposalStreamTextSignal();
}

function previewStreamText(raw: string): string {
  return String(raw ?? "")
    .replace(/```[\s\S]*$/, "")
    .replace(/^(改写|修改后|建议|续写|继续|接着写)[：:]\s*/, "")
    .replace(/^\s+/, "");
}

export function stopPolish(): void {
  runtimeState.polishAbortController?.abort();
}

export function stopPolishIfRunning(): boolean {
  if (!polishRunningSignal()) return false;
  stopPolish();
  return true;
}

export async function askSelection(instruction: string): Promise<void> {
  const chapter = chapterOf();
  if (chapter === undefined) return;
  const context = editorContext({ lead: 400, trail: 200 });
  await askSelectionWith(context.selection, context.text, { start: context.start, end: context.end }, context, instruction);
}

async function askContinueAt(chapterId: string, snapshotText: string, at: number): Promise<void> {
  const chapter = chapterOf();
  if (chapter === undefined) return;
  const text = String(snapshotText ?? "");
  const cursor = clampOffset(at, text.length);
  const before = text.slice(0, cursor);
  const after = text.slice(cursor);
  if (before.trim() === "") {
    aiErrorSignal.set("先写一点内容，AI 才能接着往下写。");
    return;
  }
  clearScan();
  chatSignal.update((c) => ({ ...c, open: false }));
  aiErrorSignal.set("");
  runtimeState.polishAbortController?.abort();
  const ctrl = new AbortController();
  runtimeState.polishAbortController = ctrl;
  polishRunningSignal.set(true);
  aiBusySignal.set(true);
  proposalSignal.set(null);
  proposalStreamTextSignal.set("");
  aiNoteSignal.set("");
  setDockOpen(true);
  try {
    const continuationResult = await writingData.continueWriting({
      bookFolder: currentFolderSignal(),
      chapterId,
      text,
      before,
      after,
      role: undefined,
      signal: ctrl.signal,
      onDelta: (partial: string) => {
        if (!ctrl.signal.aborted) proposalStreamTextSignal.set(previewStreamText(partial));
      },
    });
    if (ctrl.signal.aborted) return;
    const next = String(continuationResult.continuation ?? "");
    if (next === "") {
      aiErrorSignal.set("这一段没有可续写的内容。");
      return;
    }
    proposalSignal.set({
      id: `cont-${Date.now()}`,
      kind: "continue",
      chapterId: chapter.id,
      baseText: "",
      proposedText: next,
      at: cursor,
      caret: cursor,
      chapterTextAtAsk: text,
    });
  } catch (failure) {
    if (ctrl.signal.aborted || (failure as any)?.name === "AbortError") return;
    aiErrorSignal.set(errorText(failure));
  } finally {
    if (runtimeState.polishAbortController === ctrl) {
      runtimeState.polishAbortController = null;
      proposalStreamTextSignal.set("");
      polishRunningSignal.set(false);
      aiBusySignal.set(false);
      aiNoteSignal.set("");
      if (ctrl.signal.aborted && proposalSignal() === null && scan() === null) setDockOpen(false);
    }
  }
}

export async function askContinue(): Promise<void> {
  const chapter = chapterOf();
  if (chapter === undefined) return;
  const text = String(chapter.text ?? "");
  const sel = editorSelectionSignal();
  const at = editorSelectionKnownSignal()
    ? clampOffset(sel.start, text.length)
    : text.length;
  await askContinueAt(chapter.id, text, at);
}

function castMarks(cast: any, book: any): any[] {
  const rows: any[] = [];
  if (cast === null || cast === undefined || typeof cast !== "object") return rows;
  const entities = Array.isArray(book?.mosaic?.entities) ? book.mosaic.entities : [];
  const known = (kind: string, field: string, value: string): boolean =>
    entities.some((entity: any) => entity?.kind === kind && String(entity?.[field] ?? "").trim() === value);
  for (const raw of cast.characters ?? []) {
    const name = String(raw?.name ?? "").trim();
    if (name === "") continue;
    rows.push({
      target: "character",
      label: name,
      verb: known("character", "name", name) ? "update" : "add",
      detail: [raw?.role, raw?.goal].filter((p: any) => typeof p === "string" && p !== "").join(" · "),
    });
  }
  for (const raw of cast.settings ?? []) {
    const title = String(raw?.title ?? "").trim();
    if (title === "") continue;
    const kind = ["place", "faction", "item", "event"].includes(raw?.kind) ? raw.kind : "place";
    rows.push({
      target: "setting",
      label: title,
      verb: known(kind, "name", title) ? "update" : "add",
      detail: String(raw?.description ?? raw?.body ?? "").slice(0, 60),
    });
  }
  for (const raw of cast.relationships ?? []) {
    const from = String(raw?.from ?? "").trim();
    const to = String(raw?.to ?? "").trim();
    if (from === "" || to === "") continue;
    rows.push({ target: "relationship", label: `${from} — ${to}`, verb: "add", detail: String(raw?.kind ?? "") });
  }
  return rows;
}

async function askChatWith(question: string, selectionText: string, context: EditorContext): Promise<boolean> {
  const text = String(question ?? "").trim();
  if (text === "") return false;
  const chapter = chapterOf();
  if (chapter === undefined) return false;
  clearScan();
  aiErrorSignal.set("");
  runtimeState.chatAbortController?.abort();
  const chatCtrl = new AbortController();
  runtimeState.chatAbortController = chatCtrl;
  chatSignal.update((c) => ({ ...c, open: false, question: text, busy: true, reply: "" }));
  proposalSignal.set(null);
  proposalStreamTextSignal.set("");
  // 选中一段文字后从底部会话框提问，是对该选区的改写指令，走 chat 角色的改写路由并产出 diff 提案。
  if (selectionText.trim() !== "") {
    try {
      const rewriteResult = await writingData.suggestRewrite({
        bookFolder: currentFolderSignal(),
        chapterId: chapter.id,
        text: selectionText,
        instruction: text,
        role: "chat",
        before: context.before.slice(-400),
        after: context.after.slice(0, 200),
        signal: chatCtrl.signal,
        onDelta: (partial: string) => {
          if (!chatCtrl.signal.aborted) proposalStreamTextSignal.set(previewStreamText(partial));
        },
      });
      if (chatCtrl.signal.aborted) {
        chatSignal.update((c) => ({ ...c, busy: false }));
        return false;
      }
      const proposed = String(rewriteResult?.suggestion?.proposedText ?? "").trim();
      chatSignal.update((c) => ({ ...c, busy: false, reply: "" }));
      if (proposed === "") {
        aiErrorSignal.set("这一段没有可改的内容。");
        return false;
      }
      proposalSignal.set({
        ...(rewriteResult.suggestion ?? {}),
        id: rewriteResult?.suggestion?.id ?? `chat-rewrite-${Date.now()}`,
        kind: "rewrite",
        chapterId: chapter.id,
        baseText: selectionText,
        proposedText: proposed,
        question: text,
        wholeText: context.text,
        from: context.start,
        to: context.end,
        context,
      });
      return true;
    } catch (failure) {
      chatSignal.update((c) => ({ ...c, busy: false }));
      if (chatCtrl.signal.aborted || (failure as any)?.name === "AbortError") return false;
      aiErrorSignal.set(errorText(failure));
      return false;
    } finally {
      if (runtimeState.chatAbortController === chatCtrl) {
        runtimeState.chatAbortController = null;
        proposalStreamTextSignal.set("");
      }
    }
  }
  const history = Array.isArray(chatSignal().history) ? chatSignal().history : [];
  try {
    const discussion = await writingData.chatAboutBook({
      bookFolder: currentFolderSignal(),
      history,
      message: text,
      chapterId: chapter.id,
      before: context.before,
      after: context.after,
      selection: "",
      signal: chatCtrl.signal,
      onDelta: (partial: string) => {
        if (chatCtrl.signal.aborted) return;
        proposalStreamTextSignal.set(previewStreamText(partial));
        chatSignal.update((c) => ({ ...c, reply: partial }));
      },
    });
    if (chatCtrl.signal.aborted) {
      chatSignal.update((c) => ({ ...c, busy: false }));
      return false;
    }
    const reply = String(discussion.reply ?? "").trim();
    chatSignal.update((c) => ({
      ...c,
      busy: false,
      reply,
      truncated: discussion.truncated === true,
      history: [...c.history, { role: "user", text }, { role: "assistant", text: reply }].slice(-8),
    }));
    const marks = castMarks(discussion.proposal, bookSignal());
    if (reply !== "") {
      const entry = { question: text, reply, at: Date.now(), chapterId: chapter.id };
      answersSignal.update((rows) => [entry, ...rows].slice(0, 50));
      try {
        // 等回答落盘完成再返回，避免调用方关闭书或清理目录时与后台写入竞争。
        const saved = await libraryData.saveAnswer({ bookFolder: currentFolderSignal(), answer: entry });
        const id = saved?.answer?.id;
        if (typeof id === "string" && id !== "") {
          answersSignal.update((rows) => rows.map((row) => (row === entry ? { ...row, id } : row)));
        }
      } catch {
        // 回答仍保留在当前会话中；写入失败不阻断本次对话展示。
      }
    }
    if (marks.length > 0) {
      proposalSignal.set({ id: `cast-${Date.now()}`, kind: "cast", chapterId: chapter.id, question: text, reply, cast: discussion.proposal, marks });
      return true;
    }
    if (reply !== "") {
      proposalSignal.set({
        id: `chat-${Date.now()}`,
        kind: "chat",
        chapterId: chapter.id,
        baseText: "",
        proposedText: reply,
        question: text,
        chatQuestion: text,
        at: context.start,
        context,
      });
    }
    return true;
  } catch (failure) {
    chatSignal.update((c) => ({ ...c, busy: false, open: true }));
    if (chatCtrl.signal.aborted || (failure as any)?.name === "AbortError") return false;
    aiErrorSignal.set(errorText(failure));
    setDockOpen(true);
    return false;
  } finally {
    if (runtimeState.chatAbortController === chatCtrl) {
      runtimeState.chatAbortController = null;
      proposalStreamTextSignal.set("");
    }
  }
}

export async function askChat(question: string): Promise<boolean> {
  const context = editorContext();
  return askChatWith(question, context.selection, context);
}

async function applyCast(cast: any): Promise<void> {
  try {
    await saveNow();
    const applied = await boardData.applyProposal({ bookFolder: currentFolderSignal(), proposal: cast });
    const current = bookSignal();
    if (current !== null && applied.book !== undefined) {
      setBookState({ ...current, mosaic: applied.book.mosaic ?? current.mosaic });
    }
    if (typeof applied.token === "string") bookTokenSignal.set(applied.token);
    if (typeof applied.boardToken === "string") boardTokenSignal.set(applied.boardToken);
    if (Number.isFinite(applied.savedAt)) savedAtSignal.set(Number(applied.savedAt));
    notify("已写入书中", "info");
  } catch (failure) {
    aiErrorSignal.set(errorText(failure));
  }
}

export function acceptProposal(): void {
  const p = proposalSignal();
  if (p === null) return;
  const chapter = chapterOf();
  proposalSignal.set(null);
  if (chapter === undefined) return;
  if (p.kind === "cast") {
    void applyCast(p.cast);
    return;
  }
  if (p.kind === "rewrite") {
    const whole = String(chapter.text ?? "");
    const from = Number.isInteger(p.from) ? Math.max(0, Math.min(whole.length, p.from)) : 0;
    const to = Number.isInteger(p.to) ? Math.max(from, Math.min(whole.length, p.to)) : from;
    updateNodeText(chapter.id, whole.slice(0, from) + String(p.proposedText ?? "") + whole.slice(to));
    return;
  }
  if (p.kind === "continue" || p.kind === "chat") {
    const current = String(chapter.text ?? "");
    const proposed = String(p.proposedText ?? "");
    const at = Number.isInteger(p.at) ? Math.max(0, Math.min(current.length, p.at)) : current.length;
    updateNodeText(chapter.id, current.slice(0, at) + proposed + current.slice(at));
  }
}

export async function sendChatDraft(): Promise<boolean> {
  const text = chatSignal().draft.trim();
  if (text === "" || chatSignal().busy) return false;
  const ok = await askChat(text);
  if (ok && aiErrorSignal() === "") {
    setChatDraft("");
    return true;
  }
  setDockOpen(true);
  return false;
}

export async function retryProposal(direction: string): Promise<void> {
  const p = proposalSignal();
  if (p === null) return;
  setDockOpen(true);
  const chapter = chapterOf();
  if (chapter === undefined) return;
  if (p.kind === "continue") {
    const snapshot = typeof p.chapterTextAtAsk === "string" ? p.chapterTextAtAsk : String(chapter.text ?? "");
    const at = Number.isInteger(p.caret) ? p.caret : (Number.isInteger(p.at) ? p.at : snapshot.length);
    await askContinueAt(chapter.id, snapshot, at);
    return;
  }
  if (p.kind === "chat") {
    const context: EditorContext = p.context ?? editorContext();
    await askChatWith(String(p.chatQuestion ?? p.question ?? ""), String(p.baseText ?? ""), context);
    return;
  }
  const whole = typeof p.wholeText === "string" ? p.wholeText : String(chapter.text ?? "");
  const from = Number.isInteger(p.from) ? clampOffset(p.from, whole.length) : 0;
  const to = Number.isInteger(p.to) ? Math.max(from, clampOffset(p.to, whole.length)) : from;
  const selected = String(p.baseText ?? whole.slice(from, to));
  const context: EditorContext = p.context ?? {
    start: from,
    end: to,
    selection: selected,
    before: whole.slice(Math.max(0, from - 400), from),
    after: whole.slice(to, to + 200),
    text: whole,
  };
  await askSelectionWith(selected, whole, { start: from, end: to }, context, direction);
}

export function setChatFromAnswer(entry: any): void {
  chatSignal.update((c) => ({ ...c, open: true, question: entry.question, reply: entry.reply, busy: false }));
}

export function clearBoardProposal(): void {
  boardProposalSignal.set(null);
  resetBoardDecisions();
}

export async function runMosaicCheck(): Promise<{ ok: boolean; notice: string }> {
  const chapter = chapterOf();
  if (chapter === undefined) return { ok: false, notice: "先选一个章节。" };
  resetBoardDecisions();
  boardBusySignal.set(true);
  try {
    const checkResult = await boardData.mosaicCheck({ bookFolder: currentFolderSignal(), chapterId: chapter.id, text: String(chapter.text ?? "") });
    if (checkResult.proposal !== null && checkResult.proposal !== undefined) {
      boardProposalSignal.set(checkResult.proposal);
      await loadProposals();
      return { ok: true, notice: "" };
    }
    boardProposalSignal.set(null);
    return { ok: true, notice: String(checkResult.message ?? "没有发现需要修改的地方。") };
  } catch (failure) {
    throw storeFailure(failure, "RUN_MOSAIC_CHECK_FAILED");
  } finally {
    boardBusySignal.set(false);
  }
}

export async function runMosaicRelate(): Promise<{ ok: boolean; notice: string }> {
  const current = bookSignal();
  if (current === null) return { ok: false, notice: "" };
  const mosaic = current.mosaic ?? { entities: [], edges: [] };
  resetBoardDecisions();
  boardBusySignal.set(true);
  try {
    const relateResult = await boardData.mosaicRelate({ cards: mosaic.entities ?? [], edges: mosaic.edges ?? [], bookFolder: currentFolderSignal() });
    if (relateResult.proposal !== null && relateResult.proposal !== undefined) {
      boardProposalSignal.set(relateResult.proposal);
      const count = Array.isArray(relateResult.proposal.changes) ? relateResult.proposal.changes.length : 0;
      await loadProposals();
      if (count > 0) return { ok: true, notice: `梳理出 ${count} 条关系，采纳后写入。` };
    }
    boardProposalSignal.set(null);
    return { ok: true, notice: typeof relateResult.message === "string" && relateResult.message !== "" ? relateResult.message : "卡片简介里没有读出新的关系。" };
  } catch (failure) {
    throw storeFailure(failure, "RUN_MOSAIC_RELATE_FAILED");
  } finally {
    boardBusySignal.set(false);
  }
}

export async function applyBoardProposalDecision(changes: any[], proposal: any): Promise<{ ok: boolean; error?: string }> {
  if (!Array.isArray(changes) || changes.length === 0) {
    notify("没有已采纳的变更。", "info");
    return { ok: false, error: "没有已采纳的变更。" };
  }
  let provenance: { chapterId: string; hash: string } | undefined;
  const sourceId = typeof proposal?.sourceChapterId === "string" ? proposal.sourceChapterId : "";
  if (sourceId !== "") {
    const source = (bookSignal()?.chapters ?? []).find((row: any) => row.id === sourceId);
    const text = typeof source?.text === "string" ? source.text : "";
    if (text !== "") provenance = { chapterId: sourceId, hash: hashText(text) };
  }
  const result = await applyBoardChanges(changes, proposal?.id, provenance);
  if (result.ok) clearBoardProposal();
  return result;
}

export async function answerStoredProposal(row: any, status: "accepted" | "rejected"): Promise<{ ok: boolean; error?: string }> {
  const changes = Array.isArray(row?.changes) ? row.changes : [];
  if (status === "accepted" && changes.length > 0) {
    return applyBoardChanges(changes, row?.id);
  }
  return setProposalStatus(String(row?.id ?? ""), status);
}

export async function generateEntityPortrait(entity: any): Promise<{ ok: boolean; error?: string }> {
  const folder = currentFolderSignal();
  if (folder === "" || entity?.id === undefined) return { ok: false, error: "还没有打开的书。" };
  try {
    const portraitResult = await boardData.mosaicPortrait({ bookFolder: folder, entity: entity, language: "zh" });
    patchBoardEntity(String(entity.id), { portrait: String(portraitResult.path ?? "") });
    return { ok: true };
  } catch (failure) {
    throw storeFailure(failure, "GENERATE_ENTITY_PORTRAIT_FAILED");
  }
}

export async function runConsistencyCheck(): Promise<{ ok: boolean; issues?: any[]; error?: string }> {
  try {
    await saveNow();
    const consistency = await boardData.checkConsistency({ bookFolder: currentFolderSignal(), signal: undefined });
    return { ok: true, issues: Array.isArray(consistency.issues) ? consistency.issues : [] };
  } catch (failure) {
    throw storeFailure(failure, "RUN_CONSISTENCY_CHECK_FAILED");
  }
}

export async function runMosaicAsk(question: string): Promise<string> {
  try {
    const answerResult = await boardData.mosaicAsk({ bookFolder: currentFolderSignal(), question: question });
    return String(answerResult.answer ?? "");
  } catch (failure) {
    notify(errorText(failure), "error");
    throw storeFailure(failure, "RUN_MOSAIC_ASK_FAILED");
  }
}

export async function generatePortrait(entity: any): Promise<string> {
  try {
    const portraitResult = await boardData.mosaicPortrait({ bookFolder: currentFolderSignal(), entity: entity, language: undefined });
    return String(portraitResult.dataUri ?? "");
  } catch (failure) {
    notify(`生图失败：${errorText(failure)}`, "error");
    throw storeFailure(failure, "GENERATE_PORTRAIT_FAILED");
  }
}

export async function readPortrait(path: string): Promise<string> {
  try {
    const storedPortrait = await boardData.mosaicPortraitRead({ bookFolder: currentFolderSignal(), path: path });
    return typeof storedPortrait.dataUri === "string" ? storedPortrait.dataUri : "";
  } catch (failure) {
    throw storeFailure(failure, "READ_PORTRAIT_FAILED");
  }
}

