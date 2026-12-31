/**
 * planar aviation的应用状态。
 *
 * 状态全部收在这里，signal 不导出，只导出读取与修改函数：页面读信号、调动作，不直接碰
 * 数据层，也不写别的页面的状态。数据层在进程内，动作就是一次领域函数调用加一次信号更新。
 */
import { setColorScheme, signal } from "nsh";
import { Window } from "nsh/desktop";
import { animateThemeChange } from "./theme-motion";
import * as libraryData from "./data/library.js";
import * as pdfExportData from "./data/pdf-export.js";
import * as writingData from "./data/writing.js";
import * as modelSettingsData from "./data/model-settings.js";
import * as contextCopiesData from "./data/context-copies.js";
import * as writingStylesData from "./data/writing-styles.js";
import * as boardData from "./data/board-ops.js";
import { listEvents } from "./data/runtime.js";
import { checkAppUpdate, downloadAppUpdate, cancelAppUpdateDownload, applyDownloadedAppUpdate, openAppUpdatePage } from "./data/updates.js";
import { flattenLeaves, findNode, mapNode, pathToNode, removeNode as removeFromTree } from "../domain/tree.js";
import { statusAfterText } from "../domain/book.js";
import { composeWorkspaceView, workspaceBlocks as buildWorkspaceBlocks, workspaceTargetNode } from "../domain/workspace.js";
import {
  ROOT_LAYER_DEPTH,
  composeDetailPieces,
  mergeLayerForSelection,
  flattenDetailLayers,
  layerDepth,
  maxLayerDepth,
  shiftRootAnchorsAfterEdit,
  updateLayerEntryText,
  piecesPlainText,
} from "../domain/detail-layers.js";
import { normalizeCodeFormat } from "../domain/document-renderers.js";
import { composeBaseCodeSourcePieces, composeContainerLayerPieces, parseMarkdownHeadingSections, reconcileCodeLayerEdit } from "../domain/code-layer-model.js";
import { joinNodeTextBody, parseCodeTypography, splitNodeTextBody } from "../domain/code-style.js";
import { planLayerPlainEdit } from "../domain/layer-rich-blocks.js";
import { newId } from "../domain/ids.js";
import { createEntity, emptyBoard, patchEntity, removeEntity } from "../domain/board.js";
import { hashText } from "../domain/hash.js";
import { renderMarkdown, safeFileSegmentOf } from "./data/store.js";
import { PREF_KEYS, readPref, readPrefJson, removePref, writePref } from "./preferences-store";
import { normalizeBoardViewport, type BoardViewport } from "./components/board/board-layout";
import { applyUiPalette, type UiPaletteMode } from "./components/ui-tokens";

export type Screen = "shelf" | "write";
export type PanelName =
  | "none"
  | "context"
  | "notes"
  | "board"
  | "answers"
  | "about"
  | "export";
export type SettingsSection = "general" | "typography" | "shortcuts" | "models" | "providers" | "context";
export type NoticeTone = "info" | "error" | "warn";

export interface BookSummary {
  id: string;
  folder: string;
  title: string;
  absolutePath: string;
  chapters: number;
  finals: number;
  total: number;
  updatedAt: number;
}

export interface Notice {
  text: string;
  tone: NoticeTone;
  /** 通知归属窗口：只在对应窗口渲染，避免设置窗的提示弹到主窗口。 */
  surface?: "main" | "settings";
}

export interface PickerRequest {
  mode: "directory" | "file";
  /** 请求从哪个窗口发起：主窗口与独立设置窗口各自挂一个选择器。 */
  surface: "main" | "settings";
  resolve: (path: string | null) => void;
}


export interface ChatState {
  open: boolean;
  draft: string;
  question: string;
  reply: string;
  busy: boolean;
  history: { role: string; text: string }[];
  truncated: boolean;
}

const booksSignal = signal<BookSummary[]>([]);
const librarySignal = signal<string>("");
const loadingSignal = signal<boolean>(false);
const lastErrorSignal = signal<string>("");
const bookSignal = signal<any | null>(null);
const bookTokenSignal = signal<string>("");
const boardTokenSignal = signal<string>("");
const saveErrorSignal = signal<string>("");
const activeNoteDraftIdSignal = signal<string>("");
const contextCopyOpenSignal = signal<boolean>(false);
export const contextCopyOpen = (): boolean => contextCopyOpenSignal();
export function setContextCopyOpen(open: boolean): void {
  contextCopyOpenSignal.set(open);
}
const noteDraftTextSignal = signal<string>("");
const currentFolderSignal = signal<string>("");
const savingSignal = signal<boolean>(false);
const savedAtSignal = signal<number>(0);
const screenSignal = signal<Screen>("shelf");
const selectedNodeIdSignal = signal<string>("");
const chapterIdSignal = signal<string>("");
const panelSignal = signal<PanelName>("none");
/** 右侧历史侧栏宽度偏好（拖拽可调，仅在当前会话保留）。 */
export const HISTORY_SIDEBAR_MIN_W = 220;
export const HISTORY_SIDEBAR_DEFAULT_W = 267;
export const HISTORY_SIDEBAR_MAX_W = 480;
const historySidebarWidthSignal = signal<number>(HISTORY_SIDEBAR_DEFAULT_W);
/** 左侧目录侧栏宽度偏好（拖拽可调，仅在当前会话保留）。 */
export const RAIL_SIDEBAR_MIN_W = 220;
export const RAIL_SIDEBAR_DEFAULT_W = 267;
export const RAIL_SIDEBAR_MAX_W = 480;
const railSidebarWidthSignal = signal<number>(RAIL_SIDEBAR_DEFAULT_W);
const findOpenSignal = signal<boolean>(false);
const findQuerySignal = signal<string>("");
const findHitIndexSignal = signal<number>(0);
export type EditorAlign = "left" | "center" | "right" | "justify";
const editorAlignSignal = signal<EditorAlign>("left");
const settingsOpenSignal = signal<boolean>(false);
const settingsSectionSignal = signal<SettingsSection>("general");
const panelTabSignal = signal<string>("relations");
const saveAsSignal = signal<{ markdown: string; name: string } | null>(null);
const pickerSignal = signal<PickerRequest | null>(null);
const noticeSignal = signal<Notice>({ text: "", tone: "info", surface: "main" });
const roleModelsSignal = signal<any | null>(null);
const catalogSignal = signal<any[]>([]);
const chatEffortsSignal = signal<any[]>([]);
const providersSignal = signal<any[]>([]);
const imageSignal = signal<any>({ provider: "agnes", model: "", style: "realistic" });
const overridesSignal = signal<any>({});
const inheritedSignal = signal<any>(null);
const modelsFileSignal = signal<string>("");
const proposalSignal = signal<any | null>(null);
const proposalStreamTextSignal = signal<string>("");
/** 编辑器最近一次报告的选区（UTF-16 偏移）。点按钮会让编辑器失焦，所以只保留最后一次报告。 */
const editorSelectionSignal = signal<{ start: number; end: number }>({ start: 0, end: 0 });
/** 编辑器是否报告过选区。没有报告过时，续写从章尾开始，不把默认的 0 当成“光标在开头”。 */
const editorSelectionKnownSignal = signal<boolean>(false);
/** 当前查看的描写精细度层级：1 为最上层原文层，2 起为更精细的层级视图。 */
const activeDetailDepthSignal = signal<number>(ROOT_LAYER_DEPTH);
const codeLayerOpenSignal = signal<boolean>(false);
export const BOOK_ROOT_NODE_ID = "__book_root__";
const contentTitleVisibleSignal = signal<boolean>(true);
const displayFontSizeOverrideSignal = signal<number | null>(null);
const displayLineHeightOverrideSignal = signal<number | null>(null);
export function displayFontSizeOverride(): number | null { return displayFontSizeOverrideSignal(); }
export function displayLineHeightOverride(): number | null { return displayLineHeightOverrideSignal(); }
export function setDisplayFontSizeOverride(v: number | null): void { displayFontSizeOverrideSignal.set(v); }
export function setDisplayLineHeightOverride(v: number | null): void { displayLineHeightOverrideSignal.set(v); }
export function contentTitleVisible(): boolean {
  return contentTitleVisibleSignal();
}
export function setContentTitleVisible(v: boolean): void {
  if (contentTitleVisibleSignal() !== Boolean(v)) contentTitleVisibleSignal.set(Boolean(v));
}
export function selectBookRoot(): void {
  selectedNodeIdSignal.set(BOOK_ROOT_NODE_ID);
  codeLayerOpenSignal.set(false);
  activeDetailDepthSignal.set(ROOT_LAYER_DEPTH);
  contentTitleVisibleSignal.set(true);
  displayFontSizeOverrideSignal.set(null);
  displayLineHeightOverrideSignal.set(null);
  detailPendingAnchorSignal.set(null);
  clearEditorSelection();
}
/** 当前编辑器里待扩写的选段锚点：手动「新增层级」与「AI 生成」共用这一份数据。 */
const detailPendingAnchorSignal = signal<{ nodeId: string; parentId: string; anchorStart: number; anchorEnd: number; text: string } | null>(null);
let detailAiRequestSeq = 0;
const aiErrorSignal = signal<string>("");
const aiBusySignal = signal<boolean>(false);
const polishRunningSignal = signal<boolean>(false);
let polishAbortController: AbortController | null = null;
const scanSignal = signal<any | null>(null);
const chatSignal = signal<ChatState>({ open: false, draft: "", question: "", reply: "", busy: false, history: [], truncated: false });
const answersSignal = signal<any[]>([]);
const answersErrorSignal = signal<string>("");
const snapshotsSignal = signal<any[]>([]);
const snapshotsErrorSignal = signal<string>("");
const contextSignal = signal<any | null>(null);
const contextErrorSignal = signal<string>("");
const writingStylesSignal = signal<{ activeId: string; writingStyles: any[] }>({ activeId: "", writingStyles: [] });
const proposalsSignal = signal<any[]>([]);
const eventsSignal = signal<any[]>([]);
const autoSaveMsSignal = signal<number>(5 * 60 * 1000);
const cardStyleSignal = signal<string>("print");
const welcomeSeenSignal = signal<boolean>(false);
const lastBookKeySignal = signal<string>("");
const startOpenSignal = signal<boolean>(false);
const railOpenSignal = signal<boolean>(true);
const modelCardOpenSignal = signal<boolean>(false);
const dockOpenSignal = signal<boolean>(false);
const aiNoteSignal = signal<string>("");
const boardProposalSignal = signal<any | null>(null);
const boardDecisionsSignal = signal<Record<number, string>>({});
const boardBusySignal = signal<boolean>(false);
const unsavedChangesSignal = signal<boolean>(false);
const saveConflictSignal = signal<{ folder: string; message: string } | null>(null);
let saveConflictBackingUp = false;
let chatAbortController: AbortController | null = null;

let autoTimer: number | undefined;
let dirty = false;
let noticeTimer: number | undefined;
let saveInFlight: Promise<any> | null = null;

void readPref(PREF_KEYS.welcomeSeen).then((value) => {
  if (value === "1" || lastBookKeySignal() !== "") welcomeSeenSignal.set(true);
});

void readPref(PREF_KEYS.lastBook).then((value) => {
  if (value !== null && value !== "") {
    lastBookKeySignal.set(value);
    welcomeSeenSignal.set(true);
  }
});

// ---- 读 ----------------------------------------------------------------

export const books = (): BookSummary[] => booksSignal();
export const library = (): string => librarySignal();
export const loading = (): boolean => loadingSignal();
export const lastError = (): string => lastErrorSignal();
export const saveError = (): string => saveErrorSignal();
export const activeNoteDraftId = (): string => activeNoteDraftIdSignal();
export const noteDraftText = (): string => noteDraftTextSignal();
export function setNoteDraftText(text: string): void {
  // 草稿只留在输入缓冲信号，未点「保存」前不写入已保存列表。
  noteDraftTextSignal.set(text);
}
export function pickNoteDraft(id: string): void {
  activeNoteDraftIdSignal.set(id);
  const hit = (bookSignal()?.notes ?? []).find((n: any) => n.id === id);
  noteDraftTextSignal.set(String(hit?.text ?? ""));
}
export function beginNoteDraft(): void {
  // 打开随笔只重置草稿输入缓冲，不再预先往已保存列表插入空白条目。
  activeNoteDraftIdSignal.set("");
  noteDraftTextSignal.set("");
}
export const book = (): any | null => bookSignal();
export const bookToken = (): string => bookTokenSignal();
export const boardToken = (): string => boardTokenSignal();
export const currentFolder = (): string => currentFolderSignal();
export const saving = (): boolean => savingSignal();
export const savedAt = (): number => savedAtSignal();
export const selectedNodeId = (): string => selectedNodeIdSignal();
export const chapterId = (): string => chapterIdSignal();
export const screen = (): Screen => screenSignal();
export const panel = (): PanelName => panelSignal();
export const historySidebarWidth = (): number => historySidebarWidthSignal();
export const railSidebarWidth = (): number => railSidebarWidthSignal();
export const panelTab = (): string => panelTabSignal();
export const findOpen = (): boolean => findOpenSignal();
export const findQuery = (): string => findQuerySignal();
export const findHitIndex = (): number => findHitIndexSignal();
export const editorAlign = (): EditorAlign => editorAlignSignal();
export const settingsOpen = (): boolean => settingsOpenSignal();
export const settingsSection = (): SettingsSection => settingsSectionSignal();
export const saveAs = (): { markdown: string; name: string } | null => saveAsSignal();
export const picker = (): PickerRequest | null => pickerSignal();
export const notice = (): Notice => noticeSignal();
export const roleModels = (): any | null => roleModelsSignal();
export const catalog = (): any[] => catalogSignal();
export const chatEfforts = (): any[] => chatEffortsSignal();
export const providers = (): any[] => providersSignal();
export const imageSettings = (): any => imageSignal();
export const modelOverrides = (): any => overridesSignal();
export const inheritedModel = (): any => inheritedSignal();
export const modelsFile = (): string => modelsFileSignal();
export const proposal = (): any | null => proposalSignal();
export const editorSelection = (): { start: number; end: number } => editorSelectionSignal();
export function setEditorSelection(start: number, end: number): void {
  const a = Number.isFinite(start) && start >= 0 ? Math.trunc(start) : 0;
  const b = Number.isFinite(end) && end >= a ? Math.trunc(end) : a;
  editorSelectionSignal.set({ start: a, end: b });
  editorSelectionKnownSignal.set(true);
}
export function clearEditorSelection(): void {
  editorSelectionSignal.set({ start: 0, end: 0 });
  editorSelectionKnownSignal.set(false);
  lastCritiqueCaret = null;
}

interface EditorContext {
  start: number;
  end: number;
  selection: string;
  before: string;
  after: string;
  text: string;
}

/** 最近一次锐评取到的光标窗口：重试与改进方向复用它，不重新读已经变化的光标。 */
let lastCritiqueCaret: { chapterId: string; before: string; after: string } | null = null;

function clampOffset(value: number, length: number): number {
  if (!Number.isFinite(value)) return length;
  return Math.max(0, Math.min(length, Math.trunc(value)));
}

/**
 * 编辑器在 AI 动作发生时的位置，对应原版 outline.js 的 editorContext：
 * 选区和选区前后窗口一并带回，窗口默认前 600、后 300 字。
 */
function editorContext(windows: { lead?: number; trail?: number } = {}): EditorContext {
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
export const aiError = (): string => aiErrorSignal();
export const aiBusy = (): boolean => aiBusySignal();
export const scan = (): any | null => scanSignal();
export const chat = (): ChatState => chatSignal();
export const answers = (): any[] => answersSignal();
export const answersError = (): string => answersErrorSignal();
export const snapshots = (): any[] => snapshotsSignal();
export const snapshotsError = (): string => snapshotsErrorSignal();
export const contextData = (): any | null => contextSignal();
export const contextError = (): string => contextErrorSignal();
export const writingStyles = (): { activeId: string; writingStyles: any[] } => writingStylesSignal();
export const proposals = (): any[] => proposalsSignal();
export const events = (): any[] => eventsSignal();
export const autoSaveMs = (): number => autoSaveMsSignal();
export const cardStyle = (): string => cardStyleSignal();
export const welcomeSeen = (): boolean => welcomeSeenSignal();
export const startOpen = (): boolean => startOpenSignal();
export const railOpen = (): boolean => railOpenSignal();
export const modelCardOpen = (): boolean => modelCardOpenSignal();
export const dockOpen = (): boolean => dockOpenSignal();
export const aiNote = (): string => aiNoteSignal();
export const boardProposal = (): any | null => boardProposalSignal();
export const boardDecisions = (): Record<number, string> => boardDecisionsSignal();
export const boardBusy = (): boolean => boardBusySignal();
export const unsavedChanges = (): boolean => unsavedChangesSignal();

/** 书架的返回目标（原版 core.js `remembered`）：只在书架屏、且 lastBook 指向的书仍在书架里时非空。 */
export function rememberedBook(): { folder: string; title: string } | null {
  if (screenSignal() !== "shelf") return null;
  const key = lastBookKeySignal();
  if (key === "") return null;
  const hit = booksSignal().find((row) => row.id === key || row.folder === key);
  return hit !== undefined ? { folder: hit.folder, title: hit.title } : null;
}

/** 写作屏编辑器当前叶子章（与原版 chapterOf 的回退顺序一致：chapterId 命中优先，否则第一章）。 */
export function currentChapter(): any | undefined {
  return chapterOf();
}

/** 工作区当前对应的目录节点：选中项优先（可为容器或叶子），回退当前叶子章。 */
export function workspaceNode(): any | undefined {
  const current = bookSignal();
  if (current !== null && selectedNodeIdSignal() === BOOK_ROOT_NODE_ID) {
    return { id: BOOK_ROOT_NODE_ID, title: String(current.title ?? ''), level: 'book', text: '', children: Array.isArray(current.nodes) ? current.nodes : [], detailLayers: [] };
  }
  return workspaceTargetNode(current?.nodes, selectedNodeIdSignal(), chapterIdSignal());
}

/** 工作区应显示的文本：叶子为原文，容器为该条目名下全部内容并按位置含各级子标题。 */
export function workspaceText(): string {
  return composeWorkspaceView(workspaceNode()).text;
}

/** 工作区覆盖的正文总字数（不含拼接进去的子标题文字）。 */
export function workspaceCharCount(): number {
  return composeWorkspaceView(workspaceNode()).charCount;
}

/** 当前屏幕是否显示欢迎页（core.js:1001 的三屏条件）。 */
export function showWelcome(): boolean {
  const onShelf = screenSignal() === "shelf" || bookSignal() === null || currentFolderSignal() === "";
  return startOpenSignal() || (onShelf && (!welcomeSeenSignal() || booksSignal().length === 0));
}

export function errorText(failure: unknown): string {
  return failure instanceof Error ? failure.message : String(failure ?? "");
}

/** Wrap a failed store action in the code its caller can branch on; the message is the same text the UI shows. */
function storeFailure(failure: unknown, code: string): Error & { code: string } {
  const wrapped = new Error(errorText(failure)) as Error & { code: string };
  wrapped.code = code;
  return wrapped;
}

function chapterOf(): any | undefined {
  const current = bookSignal();
  if (current === null) return undefined;
  const chapters = Array.isArray(current.chapters) ? current.chapters : [];
  const id = chapterIdSignal();
  return chapters.find((c: any) => c.id === id) ?? chapters[0];
}

export function notify(text: string, tone: NoticeTone = "info", surface: "main" | "settings" = "main"): void {
  noticeSignal.set({ text: String(text ?? ""), tone, surface });
  if (noticeTimer !== undefined) clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    noticeTimer = undefined;
    noticeSignal.set({ text: "", tone: "info", surface: "main" });
  }, 4000);
}

/** 发丝线位置的非 notice 错误源在超时后清理，保持提示短暂出现。 */
export function clearTransientError(source: string): void {
  if (source === "saveError") saveErrorSignal.set("");
  else if (source === "lastError") lastErrorSignal.set("");
  else if (source === "aiError") aiErrorSignal.set("");
  else if (source === "scanError") {
    const current = scanSignal();
    if (current !== null && typeof current === "object" && String(current.error ?? "") !== "") {
      scanSignal.set({ ...current, error: "" });
    }
  }
}

// ---- 书架 --------------------------------------------------------------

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
    if (current !== null) bookSignal.set({ ...current, title });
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

// ---- 当前书 ------------------------------------------------------------

function resetBookState(): void {
  if (autoTimer !== undefined) {
    clearTimeout(autoTimer);
    autoTimer = undefined;
  }
  dirty = false;
  saveConflictSignal.set(null);
  chatAbortController?.abort();
  chatAbortController = null;
  bookSignal.set(null);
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
  dirty = false;
}

export async function openBook(folder: string): Promise<void> {
  try {
    const bookRecord = await libraryData.loadBook({ bookFolder: folder });
    if (dirty && bookSignal() !== null && folder !== currentFolderSignal()) {
      await saveNow();
    }
    resetBookState();
    settingsOpenSignal.set(false);
    const loaded = bookRecord.book ?? null;
    bookSignal.set(loaded);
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

/** 目录「书架」：与原版 setBookFolder(undefined) 一致，保留当前书对象供切回，不写盘也不丢草稿。 */
export function openShelf(): void {
  void saveNow();
  startOpenSignal.set(false);
  settingsOpenSignal.set(false);
  closePanel();
  closeModelCard();
  screenSignal.set("shelf");
  void refreshBooks().catch(() => {});
}

export function openWrite(): void {
  startOpenSignal.set(false);
  settingsOpenSignal.set(false);
  closePanel();
  closeModelCard();
  if (bookSignal() !== null && currentFolderSignal() !== "") screenSignal.set("write");
}

/** 目录「开始页面」：回到欢迎页，但保留已打开的书供欢迎页返回。 */
export function openStart(): void {
  void saveNow();
  startOpenSignal.set(true);
  settingsOpenSignal.set(false);
  closePanel();
  closeModelCard();
}

export function closeStart(): void {
  startOpenSignal.set(false);
  if (bookSignal() !== null && currentFolderSignal() !== "") screenSignal.set("write");
}

export function markWelcomeSeen(): void {
  welcomeSeenSignal.set(true);
  writePref(PREF_KEYS.welcomeSeen, "1");
}

export function openRail(): void {
  railOpenSignal.set(true);
}

export function closeRail(): void {
  railOpenSignal.set(false);
}

/** 经典 Electron 侧边栏：一个开关在展开/收起之间切换，不触及其他面板。 */
export function toggleRail(): void {
  railOpenSignal.set(!railOpenSignal());
}

export function setDockOpen(open: boolean): void {
  dockOpenSignal.set(open);
}

export function toggleModelCard(): void {
  if (modelCardOpenSignal()) {
    modelCardOpenSignal.set(false);
    return;
  }
  if (panelSignal() !== "none" || saveAsSignal() !== null) return;
  modelCardOpenSignal.set(true);
}

export function closeModelCard(): void {
  modelCardOpenSignal.set(false);
}

async function reloadBook(): Promise<void> {
  const folder = currentFolderSignal();
  if (folder === "") return;
  const reloadedRecord = await libraryData.loadBook({ bookFolder: folder });
  bookSignal.set(reloadedRecord.book ?? null);
  bookTokenSignal.set(typeof reloadedRecord.token === "string" ? reloadedRecord.token : "");
  boardTokenSignal.set(typeof reloadedRecord.boardToken === "string" ? reloadedRecord.boardToken : "");
  savedAtSignal.set(Number.isFinite(reloadedRecord.savedAt) ? Number(reloadedRecord.savedAt) : 0);
  dirty = false;
  unsavedChangesSignal.set(false);
  saveErrorSignal.set("");
  saveConflictSignal.set(null);
}

function armAutoSave(): void {
  if (autoTimer !== undefined || saveConflictSignal() !== null) return;
  autoTimer = setTimeout(() => {
    autoTimer = undefined;
    if (dirty) void saveNow();
  }, autoSaveMsSignal());
}

/** 唯一的本地写路径：先更新屏幕，再进保存队列。结构变更传 immediate。 */
export function updateBook(next: any, options?: { immediate?: boolean }): void {
  if (next === null || next === undefined) return;
  bookSignal.set(next);
  dirty = true;
  unsavedChangesSignal.set(true);
  if (options?.immediate === true) {
    void saveNow();
    return;
  }
  armAutoSave();
}

function commitNodes(nodes: any[], immediate: boolean): void {
  const current = bookSignal();
  if (current === null) return;
  updateBook({ ...current, nodes, chapters: flattenLeaves(nodes) }, { immediate });
}

export function selectNode(id: string): void {
  selectedNodeIdSignal.set(id);
  codeLayerOpenSignal.set(false);
  contentTitleVisibleSignal.set(true);
  displayFontSizeOverrideSignal.set(null);
  displayLineHeightOverrideSignal.set(null);
  detailPendingAnchorSignal.set(null);
  const current = bookSignal();
  const chapters = Array.isArray(current?.chapters) ? current.chapters : [];
  if (chapters.some((c: any) => c.id === id)) chapterIdSignal.set(id);
}

/** 改一个节点的正文。 */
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
  const next = { ...current, nodes, chapters: flattenLeaves(nodes) };
  updateBook(next);
  return next;
}

/** 工作区分块列表：选中容器时返回标题块（带层级）与各节点正文块，供分块编辑器渲染。 */
export function workspaceBlockList(): Array<{ kind: "title" | "body"; nodeId: string; text: string; level: number }> {
  return buildWorkspaceBlocks(workspaceNode()) as Array<{ kind: "title" | "body"; nodeId: string; text: string; level: number }>;
}

/** 分隔相邻正文节点的段落间隔片段：不对应任何来源锚点，选区落在其上时不建立新层级。 */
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

/** 当前工作区在目标显示层级下按顺序拼接的片段列表（每个片段带 ownerNodeId 指明归属节点）。 */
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

export function activeDetailDepth(): number {
  return activeDetailDepthSignal();
}

export function maxWorkspaceDetailDepth(): number {
  return ROOT_LAYER_DEPTH; // 层数固定两层：显示层（正文源）与编码层，不再有可新增的第 N 层
}

export function detailPendingAnchor(): { nodeId: string; parentId: string; anchorStart: number; anchorEnd: number; text: string } | null {
  return detailPendingAnchorSignal();
}

export function hasDetailPendingAnchor(): boolean {
  const a = detailPendingAnchorSignal();
  return a !== null && a.text.trim() !== "";
}

export function reportDetailRootSelection(nodeId: string, start: number, end: number, fullRootText: string): void {
  const text = String(fullRootText ?? "");
  const s = Math.max(0, Math.min(text.length, Math.trunc(start) || 0));
  const e = Math.max(s, Math.min(text.length, Math.trunc(end) || 0));
  const slice = text.slice(s, e);
  if (slice.trim() === "") {
    if (detailPendingAnchorSignal() !== null) detailPendingAnchorSignal.set(null);
    return;
  }
  detailPendingAnchorSignal.set({ nodeId, parentId: "", anchorStart: s, anchorEnd: e, text: slice });
}

export function reportDetailRichAnchor(anchor: { nodeId: string; parentId: string; anchorStart: number; anchorEnd: number; text: string } | null): void {
  if (anchor === null || anchor.text.trim() === "") {
    if (detailPendingAnchorSignal() !== null) detailPendingAnchorSignal.set(null);
    return;
  }
  detailPendingAnchorSignal.set(anchor);
}

export function draftFromRichMapped(mapped: { ownerNodeId: string; anchorParentId: string; anchorStart: number; anchorEnd: number } | null): DetailAnchorDraft | null {
  if (mapped === null || mapped.anchorParentId === "__detail_sep__") return null;
  const current = bookSignal();
  const n = current === null ? undefined : findNode(current.nodes, mapped.ownerNodeId);
  if (n === undefined) return null;
  const src = sourceTextForAnchor(n, mapped.anchorParentId);
  const slice = src.slice(mapped.anchorStart, mapped.anchorEnd);
  if (slice.trim() === "") return null;
  return { nodeId: mapped.ownerNodeId, parentId: mapped.anchorParentId, anchorStart: mapped.anchorStart, anchorEnd: mapped.anchorEnd, text: slice };
}

export function reportDetailRichMappedAnchor(mapped: { ownerNodeId: string; anchorParentId: string; anchorStart: number; anchorEnd: number } | null): void {
  reportDetailRichAnchor(draftFromRichMapped(mapped));
}

export function clearDetailPendingAnchor(): void {
  detailPendingAnchorSignal.set(null);
}

export function setActiveDetailDepth(depth: number): void {
  const max = maxWorkspaceDetailDepth();
  const next = Math.max(ROOT_LAYER_DEPTH, Math.min(max, Math.trunc(Number(depth)) || ROOT_LAYER_DEPTH));
  codeLayerOpenSignal.set(false);
  activeDetailDepthSignal.set(ROOT_LAYER_DEPTH); // 任何数字层请求都收敛到唯一的显示层
  contentTitleVisibleSignal.set(true);
  displayFontSizeOverrideSignal.set(null);
  displayLineHeightOverrideSignal.set(null);
  detailPendingAnchorSignal.set(null);
  clearEditorSelection();
}

export function isCodeLayerOpen(): boolean {
  return codeLayerOpenSignal();
}


export function openCodeLayer(): void {
  detailPendingAnchorSignal.set(null);
  clearEditorSelection();
  contentTitleVisibleSignal.set(false);
  codeLayerOpenSignal.set(true);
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

let cachedTreeNodesRef: any = null;
let cachedTreeDepthMap = new Map<string, number>();
function treeHeadingDepthMap(): Map<string, number> {
  const nodes = bookSignal()?.nodes ?? [];
  if (nodes === cachedTreeNodesRef) return cachedTreeDepthMap;
  const m = new Map<string, number>();
  const walk = (list: any[], d: number) => { for (const n of list ?? []) { m.set(String(n.id), d); walk(n.children ?? [], d + 1); } };
  walk(nodes, 1);
  cachedTreeNodesRef = nodes;
  cachedTreeDepthMap = m;
  return m;
}

/** 节点在整本书树中的固定标题深度（根级 1 -> #，第 2 级 2 -> ##，第 3 级 3 -> ###），不因当前选中哪个节点而改变。 */
export function nodeTreeHeadingDepth(nodeId: string): number {
  return treeHeadingDepthMap().get(String(nodeId)) ?? 1;
}

/** 统一 Markdown 源：数字层 TextView 与编码层共用同一组合器，标题 # 级别固定按全书树深度。 */
export function workspaceLevelRenderSource(): string {
  const ws = workspaceNode();
  const current = bookSignal();
  if (ws === undefined || current === null) return "";
  return piecesPlainText(composeContainerLayerPieces(ws, (id: string) => findNode(current.nodes, id), activeDetailDepthSignal(), true, nodeTreeHeadingDepth));
}

/** 编码层源片段：所有节点类型与数字层共用同一个组合器与同一套固定标题层级，深度默认取正上方最高数字层。 */
export function codeLayerSourcePieces(): any[] {
  const ws = workspaceNode();
  const current = bookSignal();
  if (ws === undefined || current === null) return [];
  // 编码层源码是文档存储的真实源（title 与 text），只用固定全书标题深度，不读查看层级、maxDepth 或字段切片。
  const children = Array.isArray(ws.children) ? ws.children : [];
  if (children.length === 0) return composeBaseCodeSourcePieces(String(ws.title ?? ''), String(ws.text ?? ''), nodeTreeHeadingDepth(String(ws.id)), String(ws.id));
  return composeContainerLayerPieces(ws, (id: string) => findNode(current.nodes, id), ROOT_LAYER_DEPTH, true, nodeTreeHeadingDepth);
}

/** 当前数字层对应的片段组合（第 1 层为底稿正文，第 N>=2 层为目标层字段覆盖后的片段，含字段归属标记供高亮与局部回写）。 */
export function workspaceLayerPieces(): any[] {
  const ws = workspaceNode();
  const current = bookSignal();
  if (ws === undefined || current === null) return [];
  // 固定取正文源深度（第 1 层）：composeDetailPieces 在此深度只产出 node.text 切片，不用旧 detailLayers 覆盖正文
  return composeContainerLayerPieces(ws, (id: string) => findNode(current.nodes, id), ROOT_LAYER_DEPTH, true, nodeTreeHeadingDepth);
}

/** 数字层富文本一次输入的局部回写：字段段写回字段 text，底稿段局部改 node.text 并平移其余锚点，绝不整段截断覆盖。 */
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

/** 显示层当前编辑的纯正文（不含标题行、不含 frontmatter 格式参数块）。 */
export function displayBodyPlainText(): string {
  const ws = workspaceNode();
  if (ws === undefined) return "";
  return splitNodeTextBody(String(ws.text ?? "")).body;
}

/** 显示层输入 1:1 写回正文：编辑器纯文本即正文 body（回车即 \n、空行即 \n\n），格式参数块原样保留。 */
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

/** 把编码层的一次编辑写回对应最高层字段或章节正文；跨结构标题分隔的改动返回 false 由视图回退。 */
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

/** 上层富文本内容编辑回写：正文内容写回 node.text（及子节点 text），frontmatter 格式参数块原样保留不被上层吃掉。 */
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

export function resetDetailView(): void {
  codeLayerOpenSignal.set(false);
  activeDetailDepthSignal.set(ROOT_LAYER_DEPTH);
  detailPendingAnchorSignal.set(null);
}

function entryTextInNode(node: any, entryId: string): string {
  const hit = flattenDetailLayers(node?.detailLayers).find((e) => e.id === entryId);
  return hit ? String(hit.text ?? "") : "";
}

function sourceTextForAnchor(node: any, parentId: string): string {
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

/** 富文本视图一次回写多个字段的新文本：与 store 现值全部相等时不触发更新，天然防循环。 */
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

/** 点「新增层级」：在选段下方建好下一层字段（初值为选段底稿），并停留在当前查看层级。 */
export type DetailAnchorDraft = { nodeId: string; parentId: string; anchorStart: number; anchorEnd: number; text: string };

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

async function runDetailAiWrite(nodeId: string, layerId: string, anchorText: string, parentContext: string, depth: number, expectedCurrentText: string): Promise<void> {
  if (aiBusySignal()) {
    notify("AI 正在生成中，稍后再试", "warn");
    return;
  }
  const seq = ++detailAiRequestSeq;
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
    if (seq !== detailAiRequestSeq || currentFolderSignal() !== folderAtStart) return;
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
    if (seq === detailAiRequestSeq && currentFolderSignal() === folderAtStart) aiErrorSignal.set(errorText(failure));
  } finally {
    if (seq === detailAiRequestSeq) {
      aiBusySignal.set(false);
      aiNoteSignal.set("");
    }
  }
}

/** 点「AI 生成」：若当前在已有本层字段内部则 AI 重写本字段；否则以选段为锚点新建下一层并立即用 AI 写好。 */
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

function countLevel(nodes: any[], level: string): number {
  let total = 0;
  for (const node of nodes) {
    if (node?.level === level) total += 1;
    const children = Array.isArray(node?.children) ? node.children : [];
    if (children.length > 0) total += countLevel(children, level);
  }
  return total;
}

/** 新建一个根级标题节点（不再区分卷/章/节，统一为可继续嵌套的通用标题）。 */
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

/** 在指定标题下新建下一级标题：任意节点都可无限嵌套，子节点统一默认名「未命名」。 */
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

/** 兼容入口：统一在根级新建一个通用标题。 */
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

/** 落盘串行化：同一时刻只跑一趟写盘，期间的新编辑由后续循环接着写；.finally 保证异步清理状态。 */
async function runSaveQueue(force = false): Promise<any> {
  let last: any = null;
  let failedOnce = false;
  let needsForcedPass = force;
  savingSignal.set(true);
  try {
    while ((dirty || needsForcedPass) && saveConflictSignal() === null) {
      needsForcedPass = false;
      const current = bookSignal();
      if (current === null) {
        dirty = false;
        unsavedChangesSignal.set(false);
        return last;
      }
      const folderAtStart = currentFolderSignal();
      const tokenAtStart = bookTokenSignal();
      const boardAtStart = boardTokenSignal();
      dirty = false;
      unsavedChangesSignal.set(false);
      const savedResult = await libraryData.saveBook({ book: current, token: tokenAtStart, bookFolder: folderAtStart, boardToken: boardAtStart });
      last = savedResult;
      if (currentFolderSignal() !== folderAtStart || bookSignal() === null) return savedResult;
      if (typeof savedResult.token === "string") bookTokenSignal.set(savedResult.token);
      if (typeof savedResult.boardToken === "string") boardTokenSignal.set(savedResult.boardToken);
      savedAtSignal.set(Number.isFinite(savedResult.savedAt) ? Number(savedResult.savedAt) : Date.now());
      lastErrorSignal.set("");
      saveErrorSignal.set("");
      if (savedResult.boardStale === true) {
        notify("正文已保存；关系画布在别处有更新，未覆盖画布并已同步为画布最新状态", "info");
      }
      if (!dirty && savedResult.book !== undefined && bookSignal() === current) {
        bookSignal.set(savedResult.book);
      }
    }
    return last ?? { savedAt: savedAtSignal(), unchanged: true };
  } catch (failure) {
    failedOnce = true;
    const stillOpen = bookSignal() !== null && currentFolderSignal() !== "";
    if (stillOpen) {
      dirty = true;
      unsavedChangesSignal.set(true);
    }
    saveErrorSignal.set(errorText(failure));
    if (String((failure as any)?.code ?? "") === "STALE_BOOK" && stillOpen) {
      void enterSaveConflict(errorText(failure));
    }
    return null;
  } finally {
    savingSignal.set(false);
    void failedOnce;
  }
}

export function saveNow(force = false): Promise<any> {
  if (autoTimer !== undefined) {
    clearTimeout(autoTimer);
    autoTimer = undefined;
  }
  if (saveInFlight !== null) {
    if (force) return saveInFlight.then(() => saveNow(true));
    return saveInFlight;
  }
  const task = runSaveQueue(force).then(
    (result) => {
      saveInFlight = null;
      if (bookSignal() !== null && dirty && saveConflictSignal() === null && lastErrorSignal() === "" && saveErrorSignal() === "") void saveNow();
      return result;
    },
    (error) => {
      saveInFlight = null;
      throw error;
    },
  );
  saveInFlight = task;
  return task;
}

export const saveConflict = (): { folder: string; message: string } | null => saveConflictSignal();

/** 所有手动保存入口共用：强制落一轮；成功才报「已保存」，失败明确报错，不再假报成功。 */
export async function manualSave(): Promise<any> {
  const result = await saveNow(true);
  if (result !== null && saveConflictSignal() === null && saveErrorSignal() === "") {
    notify("已保存", "info");
  } else if (result === null && saveConflictSignal() === null) {
    notify(saveErrorSignal() !== "" ? `保存失败：${saveErrorSignal()}` : "保存失败", "error");
  }
  return result;
}

async function enterSaveConflict(message: string): Promise<void> {
  const folder = currentFolderSignal();
  if (folder === "" || saveConflictSignal() !== null) return;
  saveConflictSignal.set({ folder, message });
  // 冲突一旦发生就先备份一次当前磁盘版本到快照，无论用户随后选覆盖还是载入磁盘都有底可回。
  if (!saveConflictBackingUp) {
    saveConflictBackingUp = true;
    try {
      await libraryData.createSnapshot({ bookFolder: folder, label: "冲突时磁盘版本备份" });
    } catch {
      // 备份失败不阻断用户选择，确认覆盖时还会再备一次。
    } finally {
      saveConflictBackingUp = false;
    }
  }
}

/** 冲突弹窗「保留我的修改」：以刚读到的磁盘 token 重新写入当前内存稿（覆盖前再确保备份磁盘版）。 */
export async function resolveSaveConflictKeepMine(): Promise<void> {
  const conflict = saveConflictSignal();
  const folder = currentFolderSignal();
  if (conflict === null || folder === "" || folder !== conflict.folder) return;
  try {
    await libraryData.createSnapshot({ bookFolder: folder, label: "覆盖前磁盘备份" });
    const fresh = await libraryData.loadBook({ bookFolder: folder });
    bookTokenSignal.set(typeof fresh.token === "string" ? fresh.token : bookTokenSignal());
    if (typeof fresh.boardToken === "string") boardTokenSignal.set(fresh.boardToken);
    saveConflictSignal.set(null);
    saveErrorSignal.set("");
    dirty = true;
    unsavedChangesSignal.set(true);
    await saveNow(true);
  } catch (failure) {
    notify("覆盖保存失败：" + errorText(failure), "error");
  }
}

/** 冲突弹窗「载入磁盘版本」：放弃本地未落盘改动，以磁盘当前版本重新载入。 */
export async function resolveSaveConflictLoadDisk(): Promise<void> {
  if (saveConflictSignal() === null) return;
  saveConflictSignal.set(null);
  await reloadBook();
  notify("已载入磁盘上的最新版本", "info");
}

// ---- 面板与偏好 --------------------------------------------------------

function loadForPanel(name: PanelName): void {
  if (name === "context" && bookSignal() !== null) void loadContext().catch(() => {});
  if (name === "answers" && currentFolderSignal() !== "") void loadAnswers(currentFolderSignal()).catch(() => {});
  if (name === "board" && bookSignal() !== null) {
    void loadProposals().catch(() => {});
    void loadSnapshots().catch(() => {});
    void loadWritingStyles().catch(() => {});
  }
}

export function openPanel(name: PanelName): void {
  if (name === "context") {
    openSettingsPage("context");
    return;
  }
  if (name === "none") {
    panelSignal.set("none");
    return;
  }
  if (panelSignal() === name) {
    panelSignal.set("none");
    return;
  }
  modelCardOpenSignal.set(false);
  panelSignal.set(name);
  if (name === "notes") beginNoteDraft();
  loadForPanel(name);
}

export function setHistorySidebarWidth(width: number): void {
  if (!Number.isFinite(width)) return;
  const next = Math.round(Math.max(HISTORY_SIDEBAR_MIN_W, Math.min(HISTORY_SIDEBAR_MAX_W, width)));
  historySidebarWidthSignal.set(next);
}

export function setRailSidebarWidth(width: number): void {
  if (!Number.isFinite(width)) return;
  const next = Math.round(Math.max(RAIL_SIDEBAR_MIN_W, Math.min(RAIL_SIDEBAR_MAX_W, width)));
  railSidebarWidthSignal.set(next);
}

export function setPanel(name: PanelName): void {
  if (name !== "none") {
    modelCardOpenSignal.set(false);
    loadForPanel(name);
  }
  panelSignal.set(name);
  if (name === "notes") beginNoteDraft();
}

export function closePanelIf(name: PanelName): void {
  if (panelSignal() === name) {
    panelSignal.set("none");
    modelCardOpenSignal.set(false);
  }
}

export function closePanel(): void {
  panelSignal.set("none");
  modelCardOpenSignal.set(false);
}

/** 查找条：顶栏搜索钮与编辑区查找条共用同一份开关/查询/当前命中状态。 */
export function openFind(): void {
  findQuerySignal.set("");
  findHitIndexSignal.set(0);
  findOpenSignal.set(true);
}

export function closeFind(): void {
  findQuerySignal.set("");
  findHitIndexSignal.set(0);
  findOpenSignal.set(false);
}

export function setFindQuery(value: string): void {
  findQuerySignal.set(value);
  findHitIndexSignal.set(0);
}

export function setFindHitIndex(index: number): void {
  findHitIndexSignal.set(index);
}

export function setEditorAlign(value: EditorAlign): void {
  editorAlignSignal.set(value);
}

/** 进入设置页（模型配置 / 通用设置），并收起写作页上已打开的浮层。 */
export function openSettingsPage(section?: SettingsSection): void {
  if (section !== undefined) settingsSectionSignal.set(section);
  if (settingsOpenSignal()) {
    try {
      Window.get("settings")?.focus();
    } catch {
      // 非桌面平台没有独立窗口，设置页已经以内嵌页显示。
    }
    return;
  }
  void saveNow();
  closePanel();
  closeModelCard();
  settingsOpenSignal.set(true);
}

export function closeSettingsPage(): void {
  settingsOpenSignal.set(false);
}

export function setSettingsSection(section: SettingsSection): void {
  const valid = section === "typography" || section === "shortcuts" || section === "models" || section === "providers" || section === "context";
  settingsSectionSignal.set(valid ? section : "general");
}

export function setPanelTab(tab: string): void {
  panelTabSignal.set(tab);
}

export function setAutoSaveMs(ms: number): void {
  const next = Number.isFinite(ms) && ms >= 0 ? Math.round(ms) : 5 * 60 * 1000;
  autoSaveMsSignal.set(next);
  writePref(PREF_KEYS.autoSaveMs, String(next));
  if (autoTimer !== undefined) {
    clearTimeout(autoTimer);
    autoTimer = undefined;
  }
  if (dirty) armAutoSave();
}

export function setCardStyle(style: string): void {
  cardStyleSignal.set(style === "game" ? "game" : "print");
  writePref(PREF_KEYS.cardStyle, cardStyleSignal());
}

void readPref(PREF_KEYS.autoSaveMs).then((raw) => {
  if (raw === null || raw.trim() === "") return;
  const value = Number(raw);
  if (Number.isFinite(value) && value >= 0) autoSaveMsSignal.set(Math.round(value));
});
void readPref(PREF_KEYS.cardStyle).then((raw) => {
  if (raw === "game" || raw === "print") cardStyleSignal.set(raw);
});

// ---- 模型 --------------------------------------------------------------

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

// ---- AI ----------------------------------------------------------------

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
  if (options?.reuseContext === true && lastCritiqueCaret !== null && lastCritiqueCaret.chapterId === chapter.id) {
    context = lastCritiqueCaret;
  } else {
    const live = editorContext({ lead: 1200, trail: 400 });
    context = { before: live.before, after: live.after };
    lastCritiqueCaret = { chapterId: chapter.id, ...context };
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
  polishAbortController?.abort();
  const ctrl = new AbortController();
  polishAbortController = ctrl;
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
    if (polishAbortController === ctrl) {
      polishAbortController = null;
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

/** 生成过程中累积的预览文本：只用于实时预览展示，正式提案仍在生成成功后一次性落定。 */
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
  polishAbortController?.abort();
}

/** 供所有 Escape 处理器开头调用：润色进行中则中断并吞掉本次按键，保证不受同键绑定注册先后影响。 */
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
  polishAbortController?.abort();
  const ctrl = new AbortController();
  polishAbortController = ctrl;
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
    if (polishAbortController === ctrl) {
      polishAbortController = null;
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
  chatAbortController?.abort();
  const chatCtrl = new AbortController();
  chatAbortController = chatCtrl;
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
      if (chatAbortController === chatCtrl) {
        chatAbortController = null;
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
    if (chatAbortController === chatCtrl) {
      chatAbortController = null;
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
      bookSignal.set({ ...current, mosaic: applied.book.mosaic ?? current.mosaic });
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

/** 发送底部问答框草稿：成功收到新回答（history 增长且无错误）才清空草稿，失败保留原稿供修改重发。 */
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

/** 底部提案盒重试（core.js:932-954）：续写重跑续写、chat 重问原问题、改写带改进方向重改原段。 */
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

// ---- 上下文 ------------------------------------------------------------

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

// ---- 流派 --------------------------------------------------------------

// 文风存在书库级文件里，读模型时会重新读盘；这里同步内存书稿的启用文风，供界面与快照显示一致。
function applyStylesState(stylesSnapshot: { activeId?: unknown; writingStyles?: unknown }): void {
  const activeId = typeof stylesSnapshot.activeId === "string" ? stylesSnapshot.activeId : "";
  const rows = Array.isArray(stylesSnapshot.writingStyles) ? stylesSnapshot.writingStyles : [];
  writingStylesSignal.set({ activeId, writingStyles: rows });
  const current = bookSignal();
  if (current !== null) {
    bookSignal.set({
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

// ---- 调查板 ------------------------------------------------------------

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
        bookSignal.set({ ...current, mosaic: application.book.mosaic ?? current.mosaic });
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

export function clearBoardProposal(): void {
  boardProposalSignal.set(null);
  resetBoardDecisions();
}

/** 关系网「检查本章」：提案先放内存等逐条采纳/驳回，不写盘；结果里给调用方判断是否显示提示文案。 */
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

/** 关系网「梳理」：从卡片简介提取关系进内存提案，采纳后才写盘。 */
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

/** 关系网「写入」：只落盘本地已接受的变更，并把源章节 hash 作为事实来源标记传入。 */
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

/** 提案书签页单击「接受」：changes 非空走落盘并回写 accepted 状态，空 changes 只写状态（proposals.js:44-50）。 */
export async function answerStoredProposal(row: any, status: "accepted" | "rejected"): Promise<{ ok: boolean; error?: string }> {
  const changes = Array.isArray(row?.changes) ? row.changes : [];
  if (status === "accepted" && changes.length > 0) {
    return applyBoardChanges(changes, row?.id);
  }
  return setProposalStatus(String(row?.id ?? ""), status);
}

/** 新建一张设定卡（走与原版 createCard 相同的领域构造与 updateBook 保存队列），返回新实体。 */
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

/** 修改一张设定卡字段：走领域 patchEntity 白名单与规范化。 */
export function patchBoardEntity(entityId: string, fields: any): void {
  const current = bookSignal();
  if (current === null || current.mosaic === undefined || current.mosaic === null) return;
  updateBook({ ...current, mosaic: patchEntity(current.mosaic, entityId, fields) });
}

/** 删除一张设定卡并清掉连向它的边和引用字段。 */
export function removeBoardEntity(entityId: string): void {
  const current = bookSignal();
  if (current === null || current.mosaic === undefined || current.mosaic === null) return;
  updateBook({ ...current, mosaic: removeEntity(current.mosaic, entityId) }, { immediate: true });
}

/** 给实体生成头像并把相对路径写回该卡（board-state.js:226-248）。 */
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

/** 概览页改某章梗概（tree-state.js onSummary）：写回 node.summary，进保存队列。 */
export function updateNodeSummary(nodeId: string, summary: string): void {
  const current = bookSignal();
  if (current === null) return;
  const nodes = mapNode(current.nodes, nodeId, (node: any) => ({ ...node, summary }));
  updateBook({ ...current, nodes, chapters: flattenLeaves(nodes) });
}

export async function fetchManuscript(): Promise<{ ok: boolean; markdown?: string; error?: string }> {
  try {
    const manuscript = await libraryData.getManuscript({ bookFolder: currentFolderSignal() });
    return { ok: true, markdown: String(manuscript.markdown ?? "") };
  } catch (failure) {
    throw storeFailure(failure, "FETCH_MANUSCRIPT_FAILED");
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

export async function readTextFileContent(path: string): Promise<{ ok: boolean; text?: string; error?: string }> {
  try {
    const fileContent = await libraryData.readFileText({ path: path, maxBytes: undefined });
    return { ok: true, text: String(fileContent.text ?? "") };
  } catch (failure) {
    throw storeFailure(failure, "READ_TEXT_FILE_FAILED");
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

export async function refreshOverview(refresh: boolean): Promise<void> {
  try {
    await saveNow();
    const overviewResult = await boardData.overview({ bookFolder: currentFolderSignal(), refresh: refresh });
    const current = bookSignal();
    const nextOverview = overviewResult.book?.overview ?? overviewResult.overview;
    if (current !== null && nextOverview !== undefined) bookSignal.set({ ...current, overview: nextOverview });
    if (typeof overviewResult.token === "string") bookTokenSignal.set(overviewResult.token);
    if (typeof overviewResult.boardToken === "string") boardTokenSignal.set(overviewResult.boardToken);
    if (Number.isFinite(overviewResult.savedAt)) savedAtSignal.set(Number(overviewResult.savedAt));
  } catch (failure) {
    throw failure;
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

// ---- 快照、导出、事件、更新 -------------------------------------------

export async function loadSnapshots(): Promise<void> {
  const folder = currentFolderSignal();
  if (folder === "") {
    snapshotsSignal.set([]);
    snapshotsErrorSignal.set("");
    return;
  }
  try {
    const snapshotList = await libraryData.listSnapshots({ bookFolder: folder });
    snapshotsSignal.set(Array.isArray(snapshotList.snapshots) ? snapshotList.snapshots : []);
    snapshotsErrorSignal.set("");
  } catch (failure) {
    snapshotsErrorSignal.set(errorText(failure));
    throw storeFailure(failure, "LOAD_SNAPSHOTS_FAILED");
  }
}

export async function saveSnapshot(label: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const saved = await saveNow();
    if (saved === null) throw new Error(saveErrorSignal() || lastErrorSignal() || "保存失败");
    await libraryData.createSnapshot({ bookFolder: currentFolderSignal(), label: label });
    await reloadBook();
    await loadSnapshots();
    notify("已存快照", "info");
    return { ok: true };
  } catch (failure) {
    notify(errorText(failure), "error");
    throw storeFailure(failure, "SAVE_SNAPSHOT_FAILED");
  }
}

export async function restoreSnapshot(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await saveNow();
    await libraryData.restoreSnapshot({ bookFolder: currentFolderSignal(), id: id });
    await reloadBook();
    await loadSnapshots();
    notify("已回滚", "info");
    return { ok: true };
  } catch (failure) {
    notify(errorText(failure), "error");
    throw storeFailure(failure, "RESTORE_SNAPSHOT_FAILED");
  }
}

export async function prepareExport(): Promise<{ ok: boolean; message?: string }> {
  try {
    // 正文唯一真源是内存 nodes：导出直接用当前屏幕上的正文现算 Markdown（含尚未到自动保存时间的新内容），
    // 不再重读磁盘旧稿或依赖 manuscript.md 镜像。
    const currentBook = bookSignal();
    const leaves = flattenLeaves(currentBook?.nodes ?? []);
    if (currentBook === null || !leaves.some((node: any) => String(node.text ?? "").trim() !== "")) {
      notify("这部作品还没有任何正文，没有可导出的内容。", "info");
      return { ok: false, message: "这部作品还没有任何正文，没有可导出的内容。" };
    }
    const markdown = renderMarkdown(currentBook);
    if (markdown.trim() === "") {
      notify("这部作品还没有任何正文，没有可导出的内容。", "info");
      return { ok: false, message: "这部作品还没有任何正文，没有可导出的内容。" };
    }
    const cleaned = safeFileSegmentOf(String(bookSignal()?.title ?? "").trim())
      .replace(/\s+/g, " ")
      .replace(/^\.+/, "")
      .slice(0, 60)
      .trim();
    saveAsSignal.set({ markdown, name: `${cleaned === "" ? "manuscript" : cleaned}.md` });
    return { ok: true };
  } catch (failure) {
    notify(errorText(failure), "error");
    throw storeFailure(failure, "PREPARE_EXPORT_FAILED");
  }
}

export function setSaveAsName(name: string): void {
  const current = saveAsSignal();
  if (current !== null) saveAsSignal.set({ ...current, name });
}

export function closeSaveAs(): void {
  saveAsSignal.set(null);
  if (panelSignal() === "export") panelSignal.set("none");
}

/** 目录「导出」：与原版 rail-tools.js exportNow + core.js onSaveAs 一致，先取合并稿再弹保存对话框。 */
export async function exportFromRail(): Promise<{ ok: boolean }> {
  closeModelCard();
  const result = await prepareExport();
  if (result.ok) {
    panelSignal.set("export");
  }
  return result;
}

export async function exportBook(dir: string, name: string): Promise<{ ok: boolean; error?: string }> {
  const pendingExport = saveAsSignal();
  if (pendingExport === null) return { ok: false, error: "还没有可导出的内容。" };
  try {
    await libraryData.exportMarkdown({ dir: dir, name: name, text: pendingExport.markdown });
    saveAsSignal.set(null);
    notify(`已导出 ${name}`, "info");
    return { ok: true };
  } catch (failure) {
    notify(errorText(failure), "error");
    throw storeFailure(failure, "EXPORT_BOOK_FAILED");
  }
}

export async function exportBookPdf(dir: string, name: string): Promise<{ ok: boolean; error?: string; fileName?: string }> {
  const pendingExport = saveAsSignal();
  if (pendingExport === null) return { ok: false, error: "还没有可导出的内容。" };
  try {
    const written = await pdfExportData.exportPdf({ dir: dir, name: name, text: pendingExport.markdown });
    saveAsSignal.set(null);
    const fileName = String(written?.fileName ?? name);
    notify(`已导出 ${fileName}`, "info");
    return { ok: true, fileName };
  } catch (failure) {
    notify(errorText(failure), "error");
    throw storeFailure(failure, "EXPORT_BOOK_PDF_FAILED");
  }
}

let saveFolderCopyBusy = false;

/** 侧边栏「另存为」：先落盘当前编辑，再弹目录选择器选目标位置，把整本书文件夹复制过去（不切换当前打开的书）。 */
export async function saveBookAsCopy(): Promise<{ ok: boolean; path?: string }> {
  const folder = currentFolderSignal();
  if (bookSignal() === null || folder === "") {
    notify("还没有打开的书，没有可另存的文件夹。", "warn");
    return { ok: false };
  }
  if (saveFolderCopyBusy) return { ok: false };
  const dest = await pickDirectory("main");
  if (dest === null || dest.trim() === "") return { ok: false };
  saveFolderCopyBusy = true;
  try {
    await saveNow();
    if (saveErrorSignal() !== "") {
      notify("当前修改还没保存成功，没有执行另存。", "error");
      return { ok: false };
    }
    const result = await libraryData.saveBookFolderAs({ bookFolder: folder, destDir: dest.trim() });
    notify(`已另存整本书文件夹到 ${result.path}`, "info");
    return { ok: true, path: result.path };
  } catch (failure) {
    notify(`另存失败：${errorText(failure)}`, "error");
    return { ok: false };
  } finally {
    saveFolderCopyBusy = false;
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

// ---- 侧栏行内更新（无独立更新弹窗页）：同一行子按钮 + 下载百分比 + 重启确认弹窗 ----
type InlineUpdateStatus = "idle" | "checking" | "available" | "downloading" | "ready" | "installing";
const inlineUpdateStatusSignal = signal<InlineUpdateStatus>("idle");
const inlineUpdateInfoSignal = signal<any | null>(null);
const inlineUpdatePercentSignal = signal<number | null>(null);
const updateRestartPromptSignal = signal<boolean>(false);
const updateRestartBusySignal = signal<boolean>(false);
const updateRestartErrorSignal = signal<string>("");

export function inlineUpdateStatus(): InlineUpdateStatus { return inlineUpdateStatusSignal(); }
export function inlineUpdateInfo(): any | null { return inlineUpdateInfoSignal(); }
export function inlineUpdatePercent(): number | null { return inlineUpdatePercentSignal(); }
export function isUpdateRestartPromptOpen(): boolean { return updateRestartPromptSignal(); }
export function updateRestartBusy(): boolean { return updateRestartBusySignal(); }
export function updateRestartError(): string { return updateRestartErrorSignal(); }


export async function runInlineUpdateCheck(): Promise<void> {
  const st = inlineUpdateStatusSignal();
  if (st === "checking" || st === "downloading" || st === "installing") return;
  inlineUpdateStatusSignal.set("checking");
  inlineUpdatePercentSignal.set(null);
  try {
    const r = await checkUpdate();
    if (r.ok === true && r.newer === true) {
      inlineUpdateInfoSignal.set(r);
      inlineUpdateStatusSignal.set("available");
    } else {
      inlineUpdateInfoSignal.set(null);
      inlineUpdateStatusSignal.set("idle");
      if (r.ok === true) notify("已是最新版本（当前 v" + String(r.current ?? "") + "）");
      else notify("检查更新失败：" + String(r.error ?? "请检查网络或更新源"), "error");
    }
  } catch (failure) {
    inlineUpdateInfoSignal.set(null);
    inlineUpdateStatusSignal.set("idle");
    notify("检查更新失败：" + (failure instanceof Error ? failure.message : String(failure)), "error");
  }
}

/** 点行内更新子按钮：开始下载并在子按钮上显示百分比；下载完弹出「是否重启完成安装」确认框。 */
export async function pressInlineUpdateAction(): Promise<void> {
  const st = inlineUpdateStatusSignal();
  if (st === "downloading" || st === "installing" || st === "checking") return;
  if (st === "ready") {
    updateRestartErrorSignal.set("");
    updateRestartPromptSignal.set(true);
    return;
  }
  if (st !== "available") return;
  const info = inlineUpdateInfoSignal();
  if (!info) return;
  if (info.canInstall !== true) {
    const m = await openUpdateDownloadPage(String(info.url ?? ""));
    notify(m.ok ? "已在浏览器打开新版本 v" + String(info.latest ?? "") + " 下载页" : "打开下载页失败：" + String(m.error ?? ""), m.ok ? "info" : "error");
    return;
  }
  inlineUpdateStatusSignal.set("downloading");
  inlineUpdatePercentSignal.set(null);
  const d = await startUpdateDownload({
    onProgress: (p: any) => {
      if (typeof p?.percent === "number") inlineUpdatePercentSignal.set(p.percent);
    },
  });
  if (d.cancelled === true) {
    inlineUpdatePercentSignal.set(null);
    inlineUpdateStatusSignal.set("available");
    return;
  }
  if (d.ok !== true) {
    inlineUpdatePercentSignal.set(null);
    inlineUpdateStatusSignal.set("available");
    notify("下载更新失败：" + String(d.error ?? "请稍后重试"), "error");
    return;
  }
  inlineUpdatePercentSignal.set(100);
  inlineUpdateStatusSignal.set("ready");
  updateRestartErrorSignal.set("");
  updateRestartPromptSignal.set(true);
}

/** 确认框点「重启完成安装」：不再下载，直接执行已下载包的安装并重启。 */
export async function confirmInlineUpdateRestart(): Promise<void> {
  if (updateRestartBusySignal()) return;
  const info = inlineUpdateInfoSignal();
  updateRestartBusySignal.set(true);
  updateRestartErrorSignal.set("");
  inlineUpdateStatusSignal.set("installing");
  try {
    const r = await applyUpdateInstall();
    if (r.ok === true) {
      updateRestartPromptSignal.set(false);
      inlineUpdateStatusSignal.set("ready");
      if (r.installerOpened) notify("安装程序已启动，请按提示完成安装");
    } else {
      inlineUpdateStatusSignal.set("ready");
      updateRestartErrorSignal.set(String(r.error ?? "安装失败，请重试"));
    }
  } finally {
    updateRestartBusySignal.set(false);
  }
}

/** 确认框点「稍后重启」：不打断当前写作，子按钮保留「重启」提醒供之后点击。 */
export function dismissInlineUpdateRestart(): void {
  if (updateRestartBusySignal()) return;
  updateRestartPromptSignal.set(false);
}

/** 点侧栏「检查更新」：后台查询更新源，有新版仅点亮行内子按钮，无新版用轻提示告知。 */
export async function checkUpdate(options?: { url?: string; channel?: string }): Promise<any> {
  try {
    return { ok: true, ...(await checkAppUpdate(options)) };
  } catch (failure) {
    return { ok: false, error: failure instanceof Error ? failure.message : String(failure ?? "CHECK_UPDATE_FAILED") };
  }
}

export async function startUpdateDownload(options?: { kind?: string; onProgress?: (p: any) => void; signal?: AbortSignal }): Promise<{ ok: boolean; cancelled?: boolean; error?: string }> {
  return downloadAppUpdate({
    ...(options?.onProgress ? { onProgress: options.onProgress } : {}),
    ...(options?.signal ? { signal: options.signal } : {}),
  });
}

export function cancelUpdateDownload(): { cancelled: boolean } {
  return cancelAppUpdateDownload();
}

export async function applyUpdateInstall(_options?: { mode?: string; kind?: string }): Promise<{ ok: boolean; readyOnQuit?: boolean; installerOpened?: boolean; cancelled?: boolean; error?: string }> {
  return applyDownloadedAppUpdate({});
}

export async function openUpdateDownloadPage(url: string): Promise<{ ok: boolean; error?: string }> {
  return openAppUpdatePage(url);
}

// ---- 目录浏览 ----------------------------------------------------------

export async function browseDirectory(path: string): Promise<any> {
  return libraryData.browseDirectory({ path: path });
}

export async function loadPlaces(): Promise<any[]> {
  try {
    const placeList = await libraryData.listPlaces();
    return Array.isArray(placeList.places) ? placeList.places : [];
  } catch (failure) {
    throw storeFailure(failure, "LOAD_PLACES_FAILED");
  }
}

export async function createFolder(path: string, name: string): Promise<any> {
  return libraryData.createFolder({ path: path, name: name });
}


// ---- 版式与可改键快捷键（原版 STORAGE_KEYS.typography / STORAGE_KEYS.chords，per-machine 存 Storage） ----
export interface TypographySetting {
  fontSize: number;
  lineHeight: number;
  width: number;
}

export interface ChordShape {
  key: string;
  alt: boolean;
  mod: boolean;
  shift: boolean;
}

export const TYPE_PRESETS = {
  fontSize: [
    { value: 14, label: "小" },
    { value: 16, label: "标准" },
    { value: 18, label: "大" },
    { value: 20, label: "特大" },
  ],
  lineHeight: [
    { value: 1.7, label: "紧" },
    { value: 1.9, label: "标准" },
    { value: 2.1, label: "松" },
  ],
  width: [
    { value: 640, label: "窄" },
    { value: 760, label: "标准" },
    { value: 900, label: "宽" },
  ],
} as const;

export const TYPOGRAPHY_DEFAULT: TypographySetting = { fontSize: 16, lineHeight: 1.9, width: 760 };


function normalizeTypographyStored(raw: unknown): TypographySetting {
  const stored = (raw !== null && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const readNum = (v: unknown, fallback: number, min: number, max: number): number => {
    const n = typeof v === "number" ? v : NaN;
    if (!Number.isFinite(n)) return fallback;
    return Math.round(Math.min(max, Math.max(min, n)) * 100) / 100;
  };
  return {
    fontSize: readNum(stored.fontSize, TYPOGRAPHY_DEFAULT.fontSize, 12, 22),
    lineHeight: readNum(stored.lineHeight, TYPOGRAPHY_DEFAULT.lineHeight, 1.5, 2.2),
    width: readNum(stored.width, TYPOGRAPHY_DEFAULT.width, 600, 1100),
  };
}

function nearestPreset(axis: keyof TypographySetting, target: number): number {
  const opts = TYPE_PRESETS[axis] as readonly { value: number; label: string }[];
  let best = opts[0].value;
  for (const o of opts) {
    if (Math.abs(o.value - target) < Math.abs(best - target)) best = o.value;
  }
  return best;
}

const typographySignal = signal<TypographySetting>({ ...TYPOGRAPHY_DEFAULT });

export function typography(): TypographySetting {
  return typographySignal();
}

export function typographyStep(axis: keyof TypographySetting): number {
  const t = typographySignal();
  const raw = Number(t[axis]);
  return nearestPreset(axis, Number.isFinite(raw) ? raw : TYPOGRAPHY_DEFAULT[axis]);
}

/** 拖拽正文版心时实时更新宽度信号，不逐帧写 Storage；松手后再由 setTypography 落盘。 */
export function previewTypographyWidth(width: number): void {
  const clean = normalizeTypographyStored({ ...typographySignal(), width });
  if (clean.width === typographySignal().width) return;
  typographySignal.set(clean);
}

export function setTypography(next: TypographySetting): void {
  const clean = normalizeTypographyStored(next);
  typographySignal.set(clean);
  writePref(PREF_KEYS.typography, JSON.stringify(clean));
}

export function resetTypography(): void {
  setTypography({ ...TYPOGRAPHY_DEFAULT });
}

export type GestureName = "ask" | "critique" | "review" | "chat";

// NSH macOS 原生多行输入框聚焦时会消费纯修饰键（flagsChanged），keymap 也不接受无字母键的组合；
// 因此 review/chat 默认值带字母键（⌥⌘R、⌘J），保证光标在正文里时快捷键与键帽提示都真实可用。
const DEFAULT_CHORDS_MAC: Record<GestureName, ChordShape> = {
  ask: { key: "Tab", alt: false, mod: false, shift: false },
  critique: { key: "Tab", alt: true, mod: false, shift: false },
  review: { key: "R", alt: true, mod: true, shift: false },
  chat: { key: "J", alt: false, mod: true, shift: false },
};

const chordOverridesSignal = signal<Partial<Record<GestureName, ChordShape>>>({});

export function chordOverrides(): Partial<Record<GestureName, ChordShape>> {
  return chordOverridesSignal();
}

function normalizeChordStored(raw: unknown): ChordShape {
  const stored = (raw !== null && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const key = typeof stored.key === "string" ? stored.key : "Tab";
  return {
    key: key.length === 1 ? key.toUpperCase() : key,
    alt: stored.alt === true,
    mod: stored.mod === true,
    shift: stored.shift === true,
  };
}

export function chordsResolved(): Record<GestureName, ChordShape> {
  const over = chordOverridesSignal();
  return {
    ask: over.ask ?? { ...DEFAULT_CHORDS_MAC.ask },
    critique: over.critique ?? { ...DEFAULT_CHORDS_MAC.critique },
    review: over.review ?? { ...DEFAULT_CHORDS_MAC.review },
    chat: over.chat ?? { ...DEFAULT_CHORDS_MAC.chat },
  };
}

/** 原版 chordLabel(chord, mac=true)：修饰键顺序 ⌥⌘⇧ 紧贴无加号，字母后直连。 */
export function chordLabelMac(chord: ChordShape): string {
  let out = "";
  if (chord.alt) out += "⌥";
  if (chord.mod) out += "⌘";
  if (chord.shift) out += "⇧";
  if (chord.key !== "") out += chord.key;
  return out;
}

export function chordToKeystroke(chord: ChordShape): string | null {
  if (chord.key === "") return null;
  const k = chord.key.toLowerCase();
  let prefix = "";
  if (chord.alt) prefix += "alt+";
  if (chord.mod) prefix += "mod+";
  if (chord.shift) prefix += "shift+";
  if (prefix === "") return k;
  return `${prefix}${k}`;
}

export function setChord(gesture: GestureName, chord: ChordShape | null): void {
  const next = { ...chordOverridesSignal() };
  if (chord === null || chord === undefined) delete next[gesture];
  else next[gesture] = normalizeChordStored(chord);
  chordOverridesSignal.set(next);
  writePref(PREF_KEYS.chords, JSON.stringify(next));
}

export function resetAllChords(): void {
  chordOverridesSignal.set({});
  removePref(PREF_KEYS.chords);
}

readPrefJson(PREF_KEYS.typography, (parsed) => {
  typographySignal.set(normalizeTypographyStored(parsed));
});

readPrefJson(PREF_KEYS.chords, (parsed) => {
  const next: Partial<Record<GestureName, ChordShape>> = {};
  for (const g of ["ask", "critique", "review", "chat"] as GestureName[]) {
    if (parsed && typeof parsed[g] === "object" && parsed[g] !== null) next[g] = normalizeChordStored(parsed[g]);
  }
  chordOverridesSignal.set(next);
});

// ---- 关系网视角与视图状态持久化：键名沿用原版 STORAGE_KEYS.mosaicViewport，缩放/平移跨书签、跨面板与重启恢复 ----
export const STORAGE_MOSAIC_VIEWPORT = PREF_KEYS.mosaicViewport;

const boardViewportSignal = signal<BoardViewport>({ x: 0, y: 0, zoom: 1 });
const boardFocusIdSignal = signal("");
const boardViewKindSignal = signal<"all" | "character" | "card">("character");
let boardViewTouched = false;
let boardViewSaveTimer: ReturnType<typeof setTimeout> | null = null;

export function boardViewport(): BoardViewport {
  return boardViewportSignal();
}

export function boardFocusId(): string {
  return boardFocusIdSignal();
}

export function boardViewKind(): string {
  return boardViewKindSignal();
}

function persistBoardViewNow(): void {
  const vp = boardViewportSignal();
  const payload = { zoom: vp.zoom, x: vp.x, y: vp.y, focusId: boardFocusIdSignal(), viewKind: boardViewKindSignal() };
  writePref(STORAGE_MOSAIC_VIEWPORT, JSON.stringify(payload));
}

function scheduleBoardViewSave(): void {
  if (boardViewSaveTimer !== null) clearTimeout(boardViewSaveTimer);
  boardViewSaveTimer = setTimeout(() => {
    boardViewSaveTimer = null;
    persistBoardViewNow();
  }, 120);
}

/** 切走关系网书签或收起调查板前立即把待写视角落盘，避免防抖窗口内丢最后一次位置。 */
export function flushBoardViewSave(): void {
  if (boardViewSaveTimer === null) return;
  clearTimeout(boardViewSaveTimer);
  boardViewSaveTimer = null;
  persistBoardViewNow();
}

export function setBoardViewport(next: BoardViewport): void {
  boardViewTouched = true;
  boardViewportSignal.set(normalizeBoardViewport(next));
  scheduleBoardViewSave();
}

export function setBoardFocusId(next: string): void {
  boardFocusIdSignal.set(next);
  scheduleBoardViewSave();
}

export function setBoardViewKind(next: string): void {
  boardViewKindSignal.set(next === "all" || next === "card" ? next : "character");
  scheduleBoardViewSave();
}

readPrefJson(STORAGE_MOSAIC_VIEWPORT, (parsed) => {
  if (boardViewTouched) return;
  boardViewportSignal.set(normalizeBoardViewport(parsed));
  if (typeof parsed?.focusId === "string") boardFocusIdSignal.set(parsed.focusId);
  if (parsed?.viewKind === "all" || parsed?.viewKind === "character" || parsed?.viewKind === "card") boardViewKindSignal.set(parsed.viewKind);
});

// ---- 日间/深色外观模式：只改颜色样式与组件主题色，布局几何不变；偏好持久化到 Storage ----
const appearanceModeSignal = signal<UiPaletteMode>("dark");
const paletteEpochSignal = signal(0);

export function appearanceMode(): UiPaletteMode {
  return appearanceModeSignal();
}

/** 调色板代次：切换深/浅后递增，用于在原生 <Window> 内部重挂内容以重算静态颜色令牌（不关闭原生窗口）。 */
export function paletteEpoch(): number {
  return paletteEpochSignal();
}

let appliedAppearanceMode: UiPaletteMode = "dark";

function applyAppearancePalette(next: UiPaletteMode): void {
  if (appliedAppearanceMode === next) return;
  appliedAppearanceMode = next;
  applyUiPalette(next);
  setColorScheme(next);
  paletteEpochSignal.set(paletteEpochSignal() + 1);
}

export function setAppearanceMode(mode: string, opts?: { immediate?: boolean }): void {
  const next: UiPaletteMode = mode === "light" ? "light" : "dark";
  if (appearanceModeSignal() !== next) appearanceModeSignal.set(next);
  writePref(PREF_KEYS.appearance, next);
  animateThemeChange(() => applyAppearancePalette(next), { immediate: opts?.immediate === true });
}

void readPref(PREF_KEYS.appearance).then((raw) => {
  if (raw === "light" || raw === "dark") {
    setAppearanceMode(raw, { immediate: true });
  }
});
  contentTitleVisibleSignal.set(true);