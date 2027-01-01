/** store 书稿与关系数据域：书架与书籍开关、目录树与节点、显示/编码层与精细层文本、关系数据、上下文/风格/问答记录。 */
import { createEntity, emptyBoard, patchEntity, removeEntity } from "../../domain/board";
import { statusAfterText } from "../../domain/book";
import { composeBaseCodeSourcePieces, composeContainerLayerPieces, parseMarkdownHeadingSections, reconcileCodeLayerEdit } from "../../domain/code-layer-model";
import { joinNodeTextBody, parseCodeTypography, splitNodeTextBody } from "../../domain/code-style";
import { ROOT_LAYER_DEPTH, composeDetailPieces, flattenDetailLayers, layerDepth, mergeLayerForSelection, piecesPlainText, shiftRootAnchorsAfterEdit, updateLayerEntryText } from "../../domain/detail-layers";
import { normalizeCodeFormat } from "../../domain/document-renderers";
import { newId } from "../../domain/ids";
import { planLayerPlainEdit } from "../../domain/layer-rich-blocks";
import { findNode, mapNode, removeNode as removeFromTree } from "../../domain/tree";
import { composeWorkspaceView, workspaceBlocks as buildWorkspaceBlocks, workspaceTargetNode } from "../../domain/workspace";
import * as boardData from "../data/board-ops";
import * as contextCopiesData from "../data/context-copies";
import * as libraryData from "../data/library";
import * as modelSettingsData from "../data/model-settings";
import { listEvents } from "../data/runtime";
import * as writingStylesData from "../data/writing-styles";
import { PREF_KEYS, removePref, writePref } from "../preferences-store";
import { clearScan, refreshModels } from "./ai";
import { activeDetailDepthSignal, aiBusySignal, aiErrorSignal, aiNoteSignal, answersErrorSignal, answersSignal, boardDecisionsSignal, boardProposalSignal, boardTokenSignal, bookSignal, bookTokenSignal, booksSignal, chapterIdSignal, chatSignal, clampOffset, contextErrorSignal, contextSignal, currentFolderSignal, detailPendingAnchorSignal, displayFontSizeOverrideSignal, displayLineHeightOverrideSignal, dockOpenSignal, editorAlignSignal, editorSelectionKnownSignal, editorSelectionSignal, errorText, eventsSignal, findHitIndexSignal, findOpenSignal, findQuerySignal, lastBookKeySignal, lastErrorSignal, librarySignal, loadingSignal, modelCardOpenSignal, notify, panelSignal, pickerSignal, proposalSignal, proposalStreamTextSignal, proposalsSignal, runtimeState, saveAsSignal, saveConflictSignal, savedAtSignal, savingSignal, scanSignal, screenSignal, selectedNodeIdSignal, setBookState, settingsOpenSignal, snapshotsErrorSignal, snapshotsSignal, startOpenSignal, storeFailure, unsavedChangesSignal, writingStylesSignal } from "./base";
import type { BookSummary, DetailAnchorDraft, EditorContext } from "./base";
import { commitNodes, saveNow, updateBook } from "./save";
import { resetDetailView, setDockOpen } from "./ui";

export const BOOK_ROOT_NODE_ID = "__book_root__";

export const books = (): BookSummary[] => booksSignal();

export const library = (): string => librarySignal();

export const loading = (): boolean => loadingSignal();

export const lastError = (): string => lastErrorSignal();

export const book = (): any | null => bookSignal();

export const bookToken = (): string => bookTokenSignal();

export const boardToken = (): string => boardTokenSignal();

export const currentFolder = (): string => currentFolderSignal();

export const saving = (): boolean => savingSignal();

export const savedAt = (): number => savedAtSignal();

export const selectedNodeId = (): string => selectedNodeIdSignal();

export const chapterId = (): string => chapterIdSignal();

export function editorContext(windows: { lead?: number; trail?: number } = {}): EditorContext {
  const source = workspaceText();
  const raw = editorSelectionSignal();
  const known = editorSelectionKnownSignal();
  const start = known ? clampOffset(raw.start, source.length) : source.length;
  const end = known ? Math.max(start, clampOffset(raw.end, source.length)) : start;
  const lead = windows.lead ?? 600;
  const trail = windows.trail ?? 300;
  return {
    start,
    end,
    selection: source.slice(start, end),
    before: lead <= 0 ? "" : source.slice(Math.max(0, start - lead), start),
    after: trail <= 0 ? "" : source.slice(end, end + trail),
    text: source,
  };
}

export const answers = (): any[] => answersSignal();

export const answersError = (): string => answersErrorSignal();

export const contextData = (): any | null => contextSignal();

export const contextError = (): string => contextErrorSignal();

export const writingStyles = (): { activeId: string; writingStyles: any[] } => writingStylesSignal();

export const proposals = (): any[] => proposalsSignal();

export const events = (): any[] => eventsSignal();

export function rememberedBook(): { folder: string; title: string } | null {
  if (screenSignal() !== "shelf") return null;
  const key = lastBookKeySignal();
  if (key === "") return null;
  const hit = booksSignal().find((row) => row.id === key || row.folder === key);
  return hit !== undefined ? { folder: hit.folder, title: hit.title } : null;
}

export function currentChapter(): any | undefined {
  return chapterOf();
}

let wsNodeCacheBook: any = null;
let wsNodeCacheSel = "";
let wsNodeCacheChap = "";
let wsNodeCacheValue: any = undefined;
let wsNodeCacheValid = false;
export function workspaceNode(): any | undefined {
  const current = bookSignal();
  const sel = selectedNodeIdSignal();
  const chap = chapterIdSignal();
  // 一次 book 修订内无论多少绑定读 workspaceNode 都只做一次查找，不再每个绑定各走一遍树。
  if (wsNodeCacheValid && wsNodeCacheBook === current && wsNodeCacheSel === sel && wsNodeCacheChap === chap) return wsNodeCacheValue;
  let value: any
  if (current !== null && sel === BOOK_ROOT_NODE_ID) {
    value = { id: BOOK_ROOT_NODE_ID, title: String(current.title ?? ''), level: 'book', text: '', children: Array.isArray(current.nodes) ? current.nodes : [], detailLayers: [] };
  } else {
    value = workspaceTargetNode(current?.nodes, sel, chap);
  }
  wsNodeCacheBook = current;
  wsNodeCacheSel = sel;
  wsNodeCacheChap = chap;
  wsNodeCacheValue = value;
  wsNodeCacheValid = true;
  return value;
}

let wsViewNode: any = null;
let wsViewValue: { text: string; charCount: number } = { text: "", charCount: 0 };
function workspaceView(): { text: string; charCount: number } {
  const node = workspaceNode();
  if (node === wsViewNode) return wsViewValue;
  wsViewNode = node;
  wsViewValue = composeWorkspaceView(node);
  return wsViewValue;
}

export function workspaceText(): string {
  return workspaceView().text;
}

export function workspaceCharCount(): number {
  const node = workspaceNode();
  if (node !== null && node !== undefined) {
    const children = Array.isArray(node.children) ? node.children : [];
    // 叶子工作区只有一个正文块，字数就是 node.text 长度；无需拼合整章文本即可回答状态栏。
    if (children.length === 0) return String(node.text ?? "").length;
  }
  return workspaceView().charCount;
}

export function chapterOf(): any | undefined {
  const current = bookSignal();
  if (current === null) return undefined;
  const chapters = Array.isArray(current.chapters) ? current.chapters : [];
  const id = chapterIdSignal();
  return chapters.find((c: any) => c.id === id) ?? chapters[0];
}

export async function refreshBooks(): Promise<void> {
  loadingSignal.set(true);
  try {
    const shelf = await libraryData.listShelf();
    booksSignal.set(Array.isArray(shelf.books) ? shelf.books : []);
    librarySignal.set(typeof shelf.library === "string" ? shelf.library : "");
    lastErrorSignal.set("");
  } catch (failure) {
    lastErrorSignal.set(errorText(failure));
    throw storeFailure(failure, "REFRESH_BOOKS_FAILED");
  } finally {
    loadingSignal.set(false);
  }
}

export async function setLibrary(path: string): Promise<any> {
  const changedLibrary = await modelSettingsData.changeLibrary({ path: path });
  await refreshBooks();
  if (typeof changedLibrary.library === "string") librarySignal.set(changedLibrary.library);
  return changedLibrary;
}

export async function createBook(title: string): Promise<any> {
  const createdBook = await libraryData.createBook({ title: title });
  await refreshBooks();
  return createdBook;
}

export async function deleteBook(folder: string, removeFiles: boolean): Promise<void> {
  const removingCurrent = folder === currentFolderSignal();
  if (removingCurrent) {
    resetBookState();
  }
  await libraryData.deleteBook({ bookFolder: folder, removeFiles: removeFiles });
  if (removingCurrent) {
    lastBookKeySignal.set("");
    removePref(PREF_KEYS.lastBook);
    screenSignal.set("shelf");
  }
  await refreshBooks();
}

export async function renameBook(folder: string, title: string): Promise<any> {
  const renamedBook = await libraryData.renameBook({ bookFolder: folder, title: title });
  await refreshBooks();
  if (folder === currentFolderSignal() && typeof renamedBook?.folder === "string" && renamedBook.folder !== "") {
    currentFolderSignal.set(renamedBook.folder);
    if (typeof renamedBook.token === "string") bookTokenSignal.set(renamedBook.token);
    if (typeof renamedBook.boardToken === "string") boardTokenSignal.set(renamedBook.boardToken);
    const current = bookSignal();
    if (current !== null) setBookState({ ...current, title });
  }
  const nextFolder = folder === currentFolderSignal() && typeof renamedBook?.folder === "string" ? renamedBook.folder : folder;
  if (lastBookKeySignal() === folder) {
    lastBookKeySignal.set(nextFolder);
    writePref(PREF_KEYS.lastBook, nextFolder);
  }
  return renamedBook;
}

export async function openDirectory(path: string): Promise<any> {
  const openedDirectory = await libraryData.openDirectory({ path: path });
  if (Array.isArray(openedDirectory.books)) booksSignal.set(openedDirectory.books);
  if (typeof openedDirectory.library === "string") librarySignal.set(openedDirectory.library);
  if (openedDirectory.kind === "book" && typeof openedDirectory.bookFolder === "string") {
    await openBook(openedDirectory.bookFolder);
  } else {
    await refreshBooks();
  }
  return openedDirectory;
}

export function pickDirectory(surface: "main" | "settings" = "main"): Promise<string | null> {
  return new Promise((resolve) => {
    pickerSignal.set({ mode: "directory", surface, resolve });
  });
}

export function pickFile(surface: "main" | "settings" = "main"): Promise<string | null> {
  return new Promise((resolve) => {
    pickerSignal.set({ mode: "file", surface, resolve });
  });
}

export function resolvePicker(path: string | null): void {
  const current = pickerSignal();
  pickerSignal.set(null);
  current?.resolve(path);
}

function resetBookState(): void {
  if (runtimeState.autoTimer !== undefined) {
    clearTimeout(runtimeState.autoTimer);
    runtimeState.autoTimer = undefined;
  }
  runtimeState.dirty = false;
  saveConflictSignal.set(null);
  runtimeState.chatAbortController?.abort();
  runtimeState.chatAbortController = null;
  setBookState(null);
  bookTokenSignal.set("");
  boardTokenSignal.set("");
  currentFolderSignal.set("");
  savedAtSignal.set(0);
  selectedNodeIdSignal.set("");
  chapterIdSignal.set("");
  proposalSignal.set(null);
  proposalStreamTextSignal.set("");
  boardProposalSignal.set(null);
  aiErrorSignal.set("");
  aiBusySignal.set(false);
  aiNoteSignal.set("");
  scanSignal.set(null);
  chatSignal.set({ open: false, draft: "", question: "", reply: "", busy: false, history: [], truncated: false });
  answersSignal.set([]);
  answersErrorSignal.set("");
  snapshotsSignal.set([]);
  snapshotsErrorSignal.set("");
  contextSignal.set(null);
  contextErrorSignal.set("");
  writingStylesSignal.set({ activeId: "", writingStyles: [] });
  proposalsSignal.set([]);
  panelSignal.set("none");
  findOpenSignal.set(false);
  findQuerySignal.set("");
  findHitIndexSignal.set(0);
  editorAlignSignal.set("left");
  modelCardOpenSignal.set(false);
  dockOpenSignal.set(false);
  saveAsSignal.set(null);
  unsavedChangesSignal.set(false);
  runtimeState.dirty = false;
}

export async function openBook(folder: string): Promise<void> {
  try {
    const bookRecord = await libraryData.loadBook({ bookFolder: folder });
    if (runtimeState.dirty && bookSignal() !== null && folder !== currentFolderSignal()) {
      await saveNow();
    }
    resetBookState();
    settingsOpenSignal.set(false);
    const loaded = bookRecord.book ?? null;
    setBookState(loaded);
    displayFontSizeOverrideSignal.set(null);
    displayLineHeightOverrideSignal.set(null);
    bookTokenSignal.set(typeof bookRecord.token === "string" ? bookRecord.token : "");
    boardTokenSignal.set(typeof bookRecord.boardToken === "string" ? bookRecord.boardToken : "");
    currentFolderSignal.set(folder);
    savedAtSignal.set(Number.isFinite(bookRecord.savedAt) ? Number(bookRecord.savedAt) : 0);
    const first = Array.isArray(loaded?.chapters) ? loaded.chapters[0] : undefined;
    const firstId = first === undefined ? "" : String(first.id ?? "");
    selectedNodeIdSignal.set("");
    chapterIdSignal.set(firstId);
    screenSignal.set("write");
    startOpenSignal.set(false);
    modelCardOpenSignal.set(false);
    lastBookKeySignal.set(folder);
    writePref(PREF_KEYS.lastBook, folder);
    void refreshModels().catch(() => {});
    void loadAnswers(folder).catch(() => {});
    void loadProposals().catch(() => {});
    void loadWritingStyles().catch(() => {});
  } catch (failure) {
    lastErrorSignal.set(errorText(failure));
    notify(errorText(failure), "error");
    throw storeFailure(failure, "OPEN_BOOK_FAILED");
  }
}

export function closeBook(): void {
  const current = bookSignal();
  const folder = currentFolderSignal();
  // 先等落盘完成再清空内存，避免保存中途失败后 catch 把已关闭的书重新标脏；
  // 期间若用户已经打开别的书，则不覆盖新状态。
  if (current !== null && folder !== "") {
    void saveNow().catch(() => {}).finally(() => {
      if (currentFolderSignal() !== folder || bookSignal() === null) return;
      resetBookState();
      screenSignal.set("shelf");
      void refreshBooks().catch(() => {});
    });
    return;
  }
  resetBookState();
  screenSignal.set("shelf");
  void refreshBooks().catch(() => {});
}

export function updateNodeText(nodeId: string, text: string): any | null {
  const current = bookSignal();
  if (current === null) return null;
  const nextText = String(text ?? "");
  const nodes = mapNode(current.nodes, nodeId, (node: any) => ({
    ...node,
    text: nextText,
    detailLayers: shiftRootAnchorsAfterEdit(node.detailLayers, String(node.text ?? ""), nextText),
    status: statusAfterText(nextText, node.status),
  }));
  const next = { ...current, nodes };
  updateBook(next);
  return next;
}

export function workspaceBlockList(): Array<{ kind: "title" | "body"; nodeId: string; text: string; level: number }> {
  return buildWorkspaceBlocks(workspaceNode()) as Array<{ kind: "title" | "body"; nodeId: string; text: string; level: number }>;
}

function detailSeparatorPiece(ownerNodeId: string): any {
  return { ownerNodeId, text: "\n\n", fieldEntryId: "", anchorParentId: "__detail_sep__", anchorOffset: 0, sourceDepth: 1, isSeparator: true };
}

function workspaceNodeIdsInOrder(): string[] {
  const ws = workspaceNode();
  if (ws === undefined) return [];
  const ids: string[] = [];
  const push = (id: string): void => { if (id !== "" && !ids.includes(id)) ids.push(id); };
  push(String(ws.id ?? ""));
  for (const b of workspaceBlockList()) if (b.kind === "body") push(String(b.nodeId));
  return ids;
}

export function composeWorkspaceDetailPieces(targetDepth: number = activeDetailDepthSignal()): any[] {
  const current = bookSignal();
  if (current === null) return [];
  const groups: any[][] = [];
  for (const id of workspaceNodeIdsInOrder()) {
    const n = findNode(current.nodes, id);
    if (n === undefined) continue;
    const pieces = composeDetailPieces(String(n.text ?? ""), n.detailLayers ?? [], targetDepth, id);
    if (pieces.length > 0) groups.push(pieces);
  }
  const out: any[] = [];
  groups.forEach((group, idx) => {
    if (idx > 0) out.push(detailSeparatorPiece(String(group[0]?.ownerNodeId ?? "")));
    out.push(...group);
  });
  return out;
}

export function workspaceCodeFormat(): string {
  return normalizeCodeFormat(workspaceNode()?.codeFormat);
}

export function setNodeCodeFormat(nodeId: string, format: string): void {
  const current = bookSignal();
  if (current === null) return;
  const nextFormat = normalizeCodeFormat(format);
  const nodes = mapNode(current.nodes, nodeId, (node: any) => ({ ...node, codeFormat: nextFormat }));
  commitNodes(nodes, true);
}

function treeHeadingDepthMap(): Map<string, number> {
  const nodes = bookSignal()?.nodes ?? [];
  if (nodes === runtimeState.cachedTreeNodesRef) return runtimeState.cachedTreeDepthMap;
  const m = new Map<string, number>();
  const walk = (list: any[], d: number) => { for (const n of list ?? []) { m.set(String(n.id), d); walk(n.children ?? [], d + 1); } };
  walk(nodes, 1);
  runtimeState.cachedTreeNodesRef = nodes;
  runtimeState.cachedTreeDepthMap = m;
  return m;
}

export function nodeTreeHeadingDepth(nodeId: string): number {
  return treeHeadingDepthMap().get(String(nodeId)) ?? 1;
}

export function workspaceLevelRenderSource(): string {
  const ws = workspaceNode();
  const current = bookSignal();
  if (ws === undefined || current === null) return "";
  return piecesPlainText(composeContainerLayerPieces(ws, (id: string) => findNode(current.nodes, id), activeDetailDepthSignal(), true, nodeTreeHeadingDepth));
}

export function codeLayerSourcePieces(): any[] {
  const ws = workspaceNode();
  const current = bookSignal();
  if (ws === undefined || current === null) return [];
  // 编码层源码是文档存储的真实源（title 与 text），只用固定全书标题深度，不读查看层级、maxDepth 或字段切片。
  const children = Array.isArray(ws.children) ? ws.children : [];
  if (children.length === 0) return composeBaseCodeSourcePieces(String(ws.title ?? ''), String(ws.text ?? ''), nodeTreeHeadingDepth(String(ws.id)), String(ws.id));
  return composeContainerLayerPieces(ws, (id: string) => findNode(current.nodes, id), ROOT_LAYER_DEPTH, true, nodeTreeHeadingDepth);
}

export function workspaceLayerPieces(): any[] {
  const ws = workspaceNode();
  const current = bookSignal();
  if (ws === undefined || current === null) return [];
  // 固定取正文源深度（第 1 层）：composeDetailPieces 在此深度只产出 node.text 切片，不用旧 detailLayers 覆盖正文
  return composeContainerLayerPieces(ws, (id: string) => findNode(current.nodes, id), ROOT_LAYER_DEPTH, true, nodeTreeHeadingDepth);
}

export function applyLayerRichPlainEdit(locatedSegs: any[], prevPlain: string, nowPlain: string): { applied: boolean; opsCount: number } {
  const current = bookSignal();
  if (current === null) return { applied: false, opsCount: 0 };
  const readBacking = (seg: any): string => {
    if (seg.headingNodeId) {
      const n = findNode(current.nodes, String(seg.headingNodeId));
      return n ? String(n.title ?? "") : "";
    }
    const n = findNode(current.nodes, String(seg.ownerNodeId));
    if (!n) return "";
    const entryId = seg.fieldEntryId !== "" ? seg.fieldEntryId : seg.anchorParentId;
    if (entryId !== "") {
      const hit = flattenDetailLayers(n.detailLayers).find((e: any) => e.id === entryId) as any;
      if (hit) return String(hit.text !== "" ? hit.text : (hit.anchorText ?? ""));
    }
    return String(n.text ?? "");
  };
  const plan = planLayerPlainEdit(locatedSegs, prevPlain, nowPlain, readBacking);
  if (!plan.changed || plan.ops.length === 0) return { applied: false, opsCount: 0 };
  const byNode = new Map<string, any[]>();
  for (const op of plan.ops) {
    const list = byNode.get(op.nodeId) ?? [];
    list.push(op);
    byNode.set(op.nodeId, list);
  }
  let nodes = current.nodes;
  for (const [nodeId, ops] of byNode.entries()) {
    nodes = mapNode(nodes, nodeId, (n: any) => {
    let nextText = String(n.text ?? "");
    let nextTitle = String(n.title ?? "");
    let layers = n.detailLayers ?? [];
    for (const op of ops) {
      if (op.kind === "title" && op.text.trim() !== "") nextTitle = op.text;
      else if (op.kind === "root") nextText = op.text;
      else if (op.kind === "field") layers = updateLayerEntryText(layers, op.entryId, op.text);
    }
    const rootChanged = nextText !== String(n.text ?? "");
    return {
      ...n,
      title: nextTitle,
      text: nextText,
      detailLayers: rootChanged ? shiftRootAnchorsAfterEdit(layers, String(n.text ?? ""), nextText) : layers,
      status: rootChanged ? statusAfterText(nextText, n.status) : n.status,
    };
    });
  }
  commitNodes(nodes, false);
  return { applied: true, opsCount: plan.ops.length };
}

export function displayBodyPlainText(): string {
  const ws = workspaceNode();
  if (ws === undefined) return "";
  return splitNodeTextBody(String(ws.text ?? "")).body;
}

export function applyDisplayPlainBodyEdit(nowBody: string): void {
  const ws = workspaceNode();
  if (ws === undefined) return;
  const raw = String(ws.text ?? "");
  const fm = splitNodeTextBody(raw).frontmatter;
  const nextText = joinNodeTextBody(fm, String(nowBody ?? ""));
  if (nextText !== raw) updateNodeText(String(ws.id), nextText);
}

export function codeLayerSourceText(): string {
  return piecesPlainText(codeLayerSourcePieces());
}

export function applyCodeLayerEdit(nowPlain: string): boolean {
  const pieces = codeLayerSourcePieces();
  const res = reconcileCodeLayerEdit(pieces, nowPlain, (id: string) => {
    const current = bookSignal();
    const n = current === null ? undefined : findNode(current.nodes, id);
    return String(n?.text ?? "");
  }, String(workspaceNode()?.id ?? ""));
  const ws = workspaceNode();
  if (res.accepted) {
    if (res.fieldUpdates.length > 0) syncDetailLayerTexts(res.fieldUpdates);
    for (const u of res.titleUpdates || []) { if (String(u.title).trim() !== '') renameNode(u.nodeId, u.title); }
    for (const u of res.nodeTextUpdates) updateNodeText(u.nodeId, u.text);
    return true;
  }

  // 叶子节点整体重写（如全选替换源码）回退：剥离首行可选标题行后写回正文，不跨章串写、不静默丢字
  if (ws !== undefined && (!Array.isArray(ws.children) || ws.children.length === 0)) {
    let bodyText = nowPlain;
    if (/^#{1,6} /.test(nowPlain)) {
      const nl = nowPlain.indexOf('\n');
      const headTitle = (nl < 0 ? nowPlain : nowPlain.slice(0, nl)).replace(/^#{1,6} /, '').trim();
      bodyText = nl < 0 ? '' : nowPlain.slice(nl + 1).replace(/^\n/, '');
      if (headTitle !== '' && headTitle !== String(ws.title ?? '')) renameNode(String(ws.id), headTitle);
    }
    updateNodeText(String(ws.id), bodyText);
    return true;
  }
  return false;
}

export function applyUpperRichMarkdownEdit(markdownFromRich: string): void {
  const ws = workspaceNode();
  if (ws === undefined) return;
  const md = String(markdownFromRich ?? '').trimEnd();
  const { sections } = parseMarkdownHeadingSections(md);
  const curRaw = String(ws.text ?? '');
  const withFm = (body: string, rawBase: string) => {
    const f = parseCodeTypography(rawBase).frontmatter || parseCodeTypography(curRaw).frontmatter;
    return f !== '' ? f + '\n\n' + body : body;
  };
  const children = Array.isArray(ws.children) ? ws.children : [];
  if (children.length === 0) {
    let body = md;
    if (sections.length > 0) {
      const first = sections[0];
      if (first.title !== '' && first.title !== String(ws.title ?? '')) renameNode(String(ws.id), first.title);
      body = first.body;
    }
    updateNodeText(String(ws.id), withFm(body, curRaw));
    return;
  }
  const targets: any[] = [];
  let startIdx = 0;
  if (sections.length > 0 && sections[0].title === String(ws.title ?? '')) { targets.push(ws); startIdx = 0; }
  else { startIdx = 0; }
  const collect = (n: any) => { for (const c of (Array.isArray(n.children) ? n.children : [])) { targets.push(c); collect(c); } };
  collect(ws);
  const rootIncluded = sections.length > 0 && sections[0].title === String(ws.title ?? '');
  const secOffset = rootIncluded ? 0 : 1;
  for (let ti = 0; ti < targets.length; ti += 1) {
    const si = rootIncluded ? ti : ti + 1;
    const sec = sections[si];
    if (!sec) break;
    const target = targets[ti];
    const nextBody = withFm(sec.body, String(target.text ?? ''));
    if (nextBody !== String(target.text ?? '')) updateNodeText(String(target.id), nextBody);
  }
}

function entryTextInNode(node: any, entryId: string): string {
  const hit = flattenDetailLayers(node?.detailLayers).find((e) => e.id === entryId);
  return hit ? String(hit.text ?? "") : "";
}

export function sourceTextForAnchor(node: any, parentId: string): string {
  return parentId === "" ? String(node?.text ?? "") : entryTextInNode(node, parentId);
}

export function updateDetailLayerText(nodeId: string, layerId: string, text: string): void {
  const current = bookSignal();
  if (current === null) return;
  const nodes = mapNode(current.nodes, nodeId, (node: any) => ({
    ...node,
    detailLayers: updateLayerEntryText(node.detailLayers, layerId, text),
  }));
  commitNodes(nodes, false);
}

export function syncDetailLayerTexts(updates: Array<{ nodeId: string; layerId: string; text: string }>): void {
  const current = bookSignal();
  if (current === null || updates.length === 0) return;
  const byNode = new Map<string, Array<{ layerId: string; text: string }>>();
  for (const u of updates) {
    const list = byNode.get(u.nodeId) ?? [];
    list.push({ layerId: u.layerId, text: u.text });
    byNode.set(u.nodeId, list);
  }
  let changed = false;
  let nodes = current.nodes;
  for (const [nodeId, items] of byNode.entries()) {
    nodes = mapNode(nodes, nodeId, (node: any) => {
      let nextLayers = node.detailLayers ?? [];
      for (const item of items) {
        const existing = flattenDetailLayers(nextLayers).find((e) => e.id === item.layerId);
        const normalizedText = item.text === "" ? String(existing?.anchorText ?? "") : item.text;
        if (existing && existing.text !== normalizedText) {
          nextLayers = updateLayerEntryText(nextLayers, item.layerId, normalizedText);
          changed = true;
        }
      }
      return nextLayers === (node.detailLayers ?? []) ? node : { ...node, detailLayers: nextLayers };
    });
  }
  if (changed) commitNodes(nodes, false);
}

export function createDetailLayerFromPending(): { nodeId: string; entry: any; depth: number; reused: boolean; mergedCount: number } | null {
  return createDetailLayerFromAnchor(detailPendingAnchorSignal());
}

export function createDetailLayerFromAnchor(anchorInput: DetailAnchorDraft | null): { nodeId: string; entry: any; depth: number; reused: boolean; mergedCount: number } | null {
  const a = anchorInput;
  const current = bookSignal();
  if (a === null || a.text.trim() === "" || current === null) return null;
  const n = findNode(current.nodes, a.nodeId);
  if (n === undefined) return null;
  const srcText = sourceTextForAnchor(n, a.parentId);
  const s0 = Math.max(0, Math.min(srcText.length, a.anchorStart));
  const s1 = Math.max(s0, Math.min(srcText.length, a.anchorEnd));
  const merged = mergeLayerForSelection(n.detailLayers, srcText, { parentId: a.parentId, anchorStart: s0, anchorEnd: s1 });
  if (merged.mergedCount < 0) return null;
  detailPendingAnchorSignal.set(null);

  if (merged.mergedCount === 0) {
    const nextNodes = mapNode(current.nodes, a.nodeId, (node: any) => ({ ...node, detailLayers: merged.layers }));
    commitNodes(nextNodes, false);
    const depth = layerDepth(merged.layers, merged.entry.id);
    notify("已记住这段原文并新建第 " + String(depth) + " 层，用顶部「层级」胶囊切换查看");
    return { nodeId: a.nodeId, entry: merged.entry, depth, reused: false, mergedCount: 0 };
  }

  const depth = layerDepth(merged.layers, merged.entry.id);
  const prevEntry = (n.detailLayers ?? []).find((e: any) => e.id === merged.entry.id);
  const pureRepeat = merged.mergedCount === 1 && prevEntry !== undefined
    && merged.entry.anchorStart === prevEntry.anchorStart && merged.entry.anchorEnd === prevEntry.anchorEnd && merged.entry.text === prevEntry.text;
  if (!pureRepeat) {
    // 相邻或重叠选区合并：并集区间与合并后的下层文字写回模型（不覆盖已有下层文字，只追加/前置新增部分的底稿）。
    const nextNodes = mapNode(current.nodes, a.nodeId, (node: any) => ({ ...node, detailLayers: merged.layers }));
    commitNodes(nextNodes, false);
    notify("已与相邻的原文选段合并为同一个第 " + String(depth) + " 层字段");
  } else {
    notify("这段原文已有第 " + String(depth) + " 层描写，直接沿用下层已有内容");
  }
  return { nodeId: a.nodeId, entry: merged.entry, depth, reused: pureRepeat, mergedCount: merged.mergedCount };
}

function countLevel(nodes: any[], level: string): number {
  let total = 0;
  for (const node of nodes) {
    if (node?.level === level) total += 1;
    const children = Array.isArray(node?.children) ? node.children : [];
    if (children.length > 0) total += countLevel(children, level);
  }
  return total;
}

export function addNode(_legacyLevel?: "volume" | "chapter" | "section"): void {
  const current = bookSignal();
  if (current === null) return;
  const nodes: any[] = Array.isArray(current.nodes) ? current.nodes : [];
  const id = newId("n");
  const node = { id, title: "未命名", status: "writing", text: "", children: [] };
  commitNodes([...nodes, node], true);
  chapterIdSignal.set(id);
  selectedNodeIdSignal.set(id);
  resetDetailView();
}

export function addChildNode(parentId: string): void {
  const current = bookSignal();
  if (current === null) return;
  const nodes: any[] = Array.isArray(current.nodes) ? current.nodes : [];
  const parent = findNode(nodes, parentId);
  if (parent === undefined) return;
  const id = newId("n");
  const node = { id, title: "未命名", status: "writing", text: "", children: [] };
  commitNodes(mapNode(nodes, parent.id, (n: any) => ({
    ...n,
    children: [...(Array.isArray(n.children) ? n.children : []), node],
  })), true);
  chapterIdSignal.set(id);
  selectedNodeIdSignal.set(id);
  resetDetailView();
}

export function addUnderSelection(): void {
  addNode();
}

export function renameNode(nodeId: string, title: string): void {
  const current = bookSignal();
  if (current === null) return;
  const nodes = Array.isArray(current.nodes) ? current.nodes : [];
  commitNodes(mapNode(nodes, nodeId, (n: any) => ({ ...n, title })), true);
}

export function removeNode(nodeId: string): void {
  const current = bookSignal();
  if (current === null) return;
  const nodes = Array.isArray(current.nodes) ? current.nodes : [];
  const target = findNode(nodes, nodeId);
  if (target === undefined) return;
  const children = Array.isArray(target.children) ? target.children : [];
  const holdsChapter = chapterIdSignal() === nodeId || findNode(children, chapterIdSignal()) !== undefined;
  const holdsSelection = selectedNodeIdSignal() === nodeId || findNode(children, selectedNodeIdSignal()) !== undefined;
  commitNodes(removeFromTree(nodes, nodeId), true);
  if (holdsChapter) chapterIdSignal.set("");
  if (holdsSelection) selectedNodeIdSignal.set("");
  resetDetailView();
}

export function updateNotes(notes: any[]): void {
  const current = bookSignal();
  if (current === null) return;
  updateBook({ ...current, notes });
}

export function updateMosaic(mosaic: any): void {
  const current = bookSignal();
  if (current === null) return;
  // 拖动落位和让位是结构修改，与新增、删除卡片一样立即保存；普通自动保存可能相隔数分钟。
  updateBook({ ...current, mosaic }, { immediate: true });
}

export async function loadAnswers(folder: string): Promise<void> {
  try {
    const answerHistory = await libraryData.listAnswers({ bookFolder: folder, limit: undefined });
    answersSignal.set(Array.isArray(answerHistory.answers) ? answerHistory.answers : []);
    answersErrorSignal.set("");
  } catch (failure) {
    answersErrorSignal.set(errorText(failure));
    throw storeFailure(failure, "LOAD_ANSWERS_FAILED");
  }
}

export function insertFromLog(entry: any): void {
  const chapter = chapterOf();
  if (chapter === undefined) return;
  clearScan();
  aiErrorSignal.set("");
  const at = editorSelectionKnownSignal()
    ? clampOffset(editorSelectionSignal().start, String(chapter.text ?? "").length)
    : String(chapter.text ?? "").length;
  proposalSignal.set({
    id: `log-${entry.at}`,
    kind: "chat",
    chapterId: chapter.id,
    baseText: "",
    proposedText: entry.reply,
    question: entry.question,
    at,
  });
  setDockOpen(true);
}

export async function deleteAnswer(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const removal = await libraryData.removeAnswer({ bookFolder: currentFolderSignal(), id: id });
    if (removal.removed !== true) {
      notify("删除问答记录失败：文件未移除", "error");
      return { ok: false, error: "删除问答记录失败：文件未移除" };
    }
    answersSignal.update((rows) => rows.filter((row) => row.id !== id));
    return { ok: true };
  } catch (failure) {
    notify(errorText(failure), "error");
    throw storeFailure(failure, "DELETE_ANSWER_FAILED");
  }
}

export async function loadContext(): Promise<void> {
  const current = bookSignal();
  if (current === null) return;
  contextErrorSignal.set("");
  try {
    const contextSnapshot = await contextCopiesData.getContext({ bookFolder: currentFolderSignal(), bookId: current.id, chapterId: chapterIdSignal() });
    contextSignal.set(contextSnapshot);
  } catch (failure) {
    contextErrorSignal.set(errorText(failure));
    throw storeFailure(failure, "LOAD_CONTEXT_FAILED");
  }
}

async function contextAction(action: () => Promise<any>): Promise<any> {
  try {
    const result = await action();
    await loadContext();
    contextErrorSignal.set("");
    return result;
  } catch (failure) {
    contextErrorSignal.set(errorText(failure));
    return null;
  }
}

export const savePrompt = (key: string, text: string): Promise<any> => contextAction(() => contextCopiesData.savePromptCopy({ key: key, text: text }));

export const addPromptDoc = (key: string, text: string): Promise<any> => contextAction(() => contextCopiesData.addPromptDocCopy({ key: key, text: text }));

export const resetPrompt = (key: string): Promise<any> => contextAction(() => contextCopiesData.resetPromptCopy({ key: key }));

export const saveContext = (bookId: string, scene: string, part: string, text: string): Promise<any> =>
  contextAction(() => contextCopiesData.saveContextOverride({ bookId: bookId, scene: scene, part: part, text: text }));

export const addContextVersion = (bookId: string, scene: string, part: string, text: string): Promise<any> =>
  contextAction(() => contextCopiesData.addContextVersion({ bookId: bookId, scene: scene, part: part, text: text }));

export const resetContext = (bookId: string, scene: string, part: string): Promise<any> =>
  contextAction(() => contextCopiesData.resetContextOverride({ bookId: bookId, scene: scene, part: part }));

export const deleteContextVersion = (bookId: string, scene: string, part: string, id: string): Promise<any> =>
  contextAction(() => contextCopiesData.deleteContextVersion({ bookId: bookId, scene: scene, part: part, id: id }));

function applyStylesState(stylesSnapshot: { activeId?: unknown; writingStyles?: unknown }): void {
  const activeId = typeof stylesSnapshot.activeId === "string" ? stylesSnapshot.activeId : "";
  const rows = Array.isArray(stylesSnapshot.writingStyles) ? stylesSnapshot.writingStyles : [];
  writingStylesSignal.set({ activeId, writingStyles: rows });
  const current = bookSignal();
  if (current !== null) {
    setBookState({
      ...current,
      activeWritingStyleId: activeId,
      activeWritingStyle: rows.find((row) => row.id === activeId) ?? null,
    });
  }
}

export async function loadWritingStyles(): Promise<void> {
  try {
    const stylesSnapshot = await writingStylesData.listWritingStyles({ bookFolder: currentFolderSignal() });
    applyStylesState(stylesSnapshot);
  } catch (failure) {
    notify(errorText(failure), "error");
    throw storeFailure(failure, "LOAD_WRITING_STYLES_FAILED");
  }
}

export async function saveWritingStyle(fields: any): Promise<{ ok: boolean; id?: string; error?: string }> {
  try {
    const savedStyles = await writingStylesData.saveWritingStyle({ bookFolder: currentFolderSignal(), ...(fields) });
    applyStylesState(savedStyles);
    return { ok: true };
  } catch (failure) {
    const message = errorText(failure);
    notify(message, "error");
    throw storeFailure(failure, "SAVE_WRITING_STYLE_FAILED");
  }
}

export async function setActiveWritingStyle(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const activeStyles = await writingStylesData.setActiveWritingStyle({ bookFolder: currentFolderSignal(), id: id });
    applyStylesState(activeStyles);
    return { ok: true };
  } catch (failure) {
    const message = errorText(failure);
    notify(message, "error");
    throw storeFailure(failure, "SET_ACTIVE_WRITING_STYLE_FAILED");
  }
}

export async function deleteWritingStyle(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const remainingStyles = await writingStylesData.deleteWritingStyle({ bookFolder: currentFolderSignal(), id: id });
    applyStylesState(remainingStyles);
    return { ok: true };
  } catch (failure) {
    const message = errorText(failure);
    notify(message, "error");
    throw storeFailure(failure, "DELETE_WRITING_STYLE_FAILED");
  }
}

export async function generateWritingStyle(source: string): Promise<{ ok: boolean; prompt?: string; error?: string }> {
  try {
    const generatedStyle = await writingStylesData.generateWritingStyle({ source: source });
    return { ok: true, prompt: String(generatedStyle.prompt ?? "") };
  } catch (failure) {
    const message = errorText(failure);
    notify(message, "error");
    throw storeFailure(failure, "GENERATE_WRITING_STYLE_FAILED");
  }
}

export async function loadProposals(): Promise<void> {
  const folder = currentFolderSignal();
  if (folder === "") {
    proposalsSignal.set([]);
    return;
  }
  try {
    const proposalList = await boardData.listProposals({ bookFolder: folder });
    proposalsSignal.set(Array.isArray(proposalList.proposals) ? proposalList.proposals : []);
  } catch (failure) {
    proposalsSignal.set([]);
    throw storeFailure(failure, "LOAD_PROPOSALS_FAILED");
  }
}

export async function setProposalStatus(id: string, status: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await boardData.setProposalStatus({ bookFolder: currentFolderSignal(), id: id, status: status });
    await loadProposals();
    return { ok: true };
  } catch (failure) {
    const message = errorText(failure);
    notify(message, "error");
    throw storeFailure(failure, "SET_PROPOSAL_STATUS_FAILED");
  }
}

export async function deleteProposal(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await boardData.deleteProposal({ bookFolder: currentFolderSignal(), id: id });
    await loadProposals();
    return { ok: true };
  } catch (failure) {
    const message = errorText(failure);
    notify(message, "error");
    throw storeFailure(failure, "DELETE_PROPOSAL_FAILED");
  }
}

export async function applyBoardChanges(
  changes: any[],
  proposalId?: string,
  provenance?: { chapterId: string; hash: string },
): Promise<{ ok: boolean; error?: string }> {
  if (bookSignal() === null) {
    notify("还没有打开的书。", "error");
    return { ok: false, error: "还没有打开的书。" };
  }
  try {
    // 当前书稿先落盘，否则磁盘旧稿会在 writeBook 里把还没落盘的正文与板面比对成两份。
    const saved = await saveNow();
    if (saved === null && (lastError() !== "" || bookSignal() === null)) {
      const message = lastError() === "" ? "书稿保存失败，未写入画板。" : `书稿保存失败：${lastError()}`;
      notify(message, "error");
      return { ok: false, error: message };
    }
    const application = await boardData.mosaicApply({ bookFolder: currentFolderSignal(), changes: changes, proposalId: proposalId, provenance: provenance });
    if (application.book !== undefined) {
      // 保留内存里还没落盘的节点改动（上面 saveNow 已尝试落盘），只把新画板与文风接回当前书。
      const current = bookSignal();
      if (current !== null) {
        setBookState({ ...current, mosaic: application.book.mosaic ?? current.mosaic });
      }
    }
    if (typeof application.token === "string") bookTokenSignal.set(application.token);
    if (typeof application.boardToken === "string") boardTokenSignal.set(application.boardToken);
    if (Number.isFinite(application.savedAt)) savedAtSignal.set(Number(application.savedAt));
    notify(`已写入 ${(application.applied ?? []).length} 条，跳过 ${application.skipped ?? 0} 条。`, "info");
    await loadProposals();
    return { ok: true };
  } catch (failure) {
    const message = errorText(failure);
    notify(message, "error");
    throw storeFailure(failure, "APPLY_BOARD_CHANGES_FAILED");
  }
}

export function setBoardDecision(index: number, verdict: string): void {
  boardDecisionsSignal.update((prev) => ({ ...prev, [index]: verdict }));
}

export function resetBoardDecisions(): void {
  boardDecisionsSignal.set({});
}

export function createBoardEntity(kind: string, fields: any): any | null {
  const current = bookSignal();
  if (current === null) return null;
  try {
    const base = current.mosaic ?? emptyBoard();
    const { name = "", ...rest } = fields ?? {};
    const entity = createEntity(kind, String(name), rest);
    updateBook({ ...current, mosaic: { ...base, entities: [...(base.entities ?? []), entity] } }, { immediate: true });
    return entity;
  } catch (failure) {
    notify(errorText(failure), "error");
    return null;
  }
}

export function patchBoardEntity(entityId: string, fields: any): void {
  const current = bookSignal();
  if (current === null || current.mosaic === undefined || current.mosaic === null) return;
  updateBook({ ...current, mosaic: patchEntity(current.mosaic, entityId, fields) });
}

export function removeBoardEntity(entityId: string): void {
  const current = bookSignal();
  if (current === null || current.mosaic === undefined || current.mosaic === null) return;
  updateBook({ ...current, mosaic: removeEntity(current.mosaic, entityId) }, { immediate: true });
}

export function updateNodeSummary(nodeId: string, summary: string): void {
  const current = bookSignal();
  if (current === null) return;
  const nodes = mapNode(current.nodes, nodeId, (node: any) => ({ ...node, summary }));
  updateBook({ ...current, nodes });
}

export async function readTextFileContent(path: string): Promise<{ ok: boolean; text?: string; error?: string }> {
  try {
    const fileContent = await libraryData.readFileText({ path: path, maxBytes: undefined });
    return { ok: true, text: String(fileContent.text ?? "") };
  } catch (failure) {
    throw storeFailure(failure, "READ_TEXT_FILE_FAILED");
  }
}

export async function refreshOverview(refresh: boolean): Promise<void> {
  try {
    await saveNow();
    const overviewResult = await boardData.overview({ bookFolder: currentFolderSignal(), refresh: refresh });
    const current = bookSignal();
    const nextOverview = overviewResult.book?.overview ?? overviewResult.overview;
    if (current !== null && nextOverview !== undefined) setBookState({ ...current, overview: nextOverview });
    if (typeof overviewResult.token === "string") bookTokenSignal.set(overviewResult.token);
    if (typeof overviewResult.boardToken === "string") boardTokenSignal.set(overviewResult.boardToken);
    if (Number.isFinite(overviewResult.savedAt)) savedAtSignal.set(Number(overviewResult.savedAt));
  } catch (failure) {
    throw failure;
  }
}

export async function loadEvents(): Promise<void> {
  try {
    const eventList = await listEvents();
    eventsSignal.set(Array.isArray(eventList.events) ? eventList.events : []);
  } catch (failure) {
    notify(errorText(failure), "error");
    throw storeFailure(failure, "LOAD_EVENTS_FAILED");
  }
}

