/** store 基础层：全部共享类型、信号原子与跨模块运行时状态；只依赖外部模块，不反向依赖领域模块。 */
import { ROOT_LAYER_DEPTH } from "../../domain/detail-layers";
import { flattenLeaves } from "../../domain/tree";
import type { BoardViewport } from "../components/board/board-layout";
import type { UiPaletteMode } from "../components/ui-tokens";
import { signal } from "nsh";

export const runtimeState = {
  detailAiRequestSeq: 0,
  polishAbortController: (null) as AbortController | null,
  saveConflictBackingUp: false,
  chatAbortController: (null) as AbortController | null,
  autoTimer: (undefined) as number | undefined,
  dirty: false,
  noticeTimer: (undefined) as number | undefined,
  saveInFlight: (null) as Promise<any> | null,
  lastCritiqueCaret: (null) as { chapterId: string; before: string; after: string } | null,
  cachedTreeNodesRef: (null) as any,
  cachedTreeDepthMap: new Map<string, number>(),
  externalSyncInFlight: false,
  saveFolderCopyBusy: false,
  boardViewTouched: false,
  boardViewSaveTimer: (null) as ReturnType<typeof setTimeout> | null,
  appliedAppearanceMode: ("dark") as UiPaletteMode,
};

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

export const booksSignal = signal<BookSummary[]>([]);

export const librarySignal = signal<string>("");

export const loadingSignal = signal<boolean>(false);

export const lastErrorSignal = signal<string>("");

export const bookSignal = signal<any | null>(null);

export const bookTokenSignal = signal<string>("");

export const boardTokenSignal = signal<string>("");

export const saveErrorSignal = signal<string>("");

export const activeNoteDraftIdSignal = signal<string>("");

export const contextCopyOpenSignal = signal<boolean>(false);

export const noteDraftTextSignal = signal<string>("");

export const currentFolderSignal = signal<string>("");

export const savingSignal = signal<boolean>(false);

export const savedAtSignal = signal<number>(0);

export const screenSignal = signal<Screen>("shelf");

export const selectedNodeIdSignal = signal<string>("");

export const chapterIdSignal = signal<string>("");

export const panelSignal = signal<PanelName>("none");

export const HISTORY_SIDEBAR_MIN_W = 220;

export const HISTORY_SIDEBAR_DEFAULT_W = 267;

export const HISTORY_SIDEBAR_MAX_W = 480;

export const historySidebarWidthSignal = signal<number>(HISTORY_SIDEBAR_DEFAULT_W);

export const RAIL_SIDEBAR_MIN_W = 220;

export const RAIL_SIDEBAR_DEFAULT_W = 267;

export const RAIL_SIDEBAR_MAX_W = 480;

export const railSidebarWidthSignal = signal<number>(RAIL_SIDEBAR_DEFAULT_W);

export const findOpenSignal = signal<boolean>(false);

export const findQuerySignal = signal<string>("");

export const findHitIndexSignal = signal<number>(0);

export type EditorAlign = "left" | "center" | "right" | "justify";

export const editorAlignSignal = signal<EditorAlign>("left");

export const settingsOpenSignal = signal<boolean>(false);

export const settingsSectionSignal = signal<SettingsSection>("general");

export const panelTabSignal = signal<string>("relations");

export const saveAsSignal = signal<{ markdown: string; name: string } | null>(null);

export const pickerSignal = signal<PickerRequest | null>(null);

export const noticeSignal = signal<Notice>({ text: "", tone: "info", surface: "main" });

export const roleModelsSignal = signal<any | null>(null);

export const catalogSignal = signal<any[]>([]);

export const chatEffortsSignal = signal<any[]>([]);

export const providersSignal = signal<any[]>([]);

export const imageSignal = signal<any>({ provider: "agnes", model: "", style: "realistic" });

export const overridesSignal = signal<any>({});

export const inheritedSignal = signal<any>(null);

export const modelsFileSignal = signal<string>("");

export const proposalSignal = signal<any | null>(null);

export const proposalStreamTextSignal = signal<string>("");

export const editorSelectionSignal = signal<{ start: number; end: number }>({ start: 0, end: 0 });

export const editorSelectionKnownSignal = signal<boolean>(false);

export const activeDetailDepthSignal = signal<number>(ROOT_LAYER_DEPTH);

export const codeLayerOpenSignal = signal<boolean>(false);

export const contentTitleVisibleSignal = signal<boolean>(true);

export const displayFontSizeOverrideSignal = signal<number | null>(null);

export const displayLineHeightOverrideSignal = signal<number | null>(null);

export const detailPendingAnchorSignal = signal<{ nodeId: string; parentId: string; anchorStart: number; anchorEnd: number; text: string } | null>(null);

export const aiErrorSignal = signal<string>("");

export const aiBusySignal = signal<boolean>(false);

export const polishRunningSignal = signal<boolean>(false);

export const scanSignal = signal<any | null>(null);

export const chatSignal = signal<ChatState>({ open: false, draft: "", question: "", reply: "", busy: false, history: [], truncated: false });

export const answersSignal = signal<any[]>([]);

export const answersErrorSignal = signal<string>("");

export const snapshotsSignal = signal<any[]>([]);

export const snapshotsErrorSignal = signal<string>("");

export const contextSignal = signal<any | null>(null);

export const contextErrorSignal = signal<string>("");

export const writingStylesSignal = signal<{ activeId: string; writingStyles: any[] }>({ activeId: "", writingStyles: [] });

export const proposalsSignal = signal<any[]>([]);

export const eventsSignal = signal<any[]>([]);

export const autoSaveMsSignal = signal<number>(5 * 60 * 1000);

export const cardStyleSignal = signal<string>("print");

export const welcomeSeenSignal = signal<boolean>(false);

export const lastBookKeySignal = signal<string>("");

export const startOpenSignal = signal<boolean>(false);

export const railOpenSignal = signal<boolean>(true);

export const modelCardOpenSignal = signal<boolean>(false);

export const dockOpenSignal = signal<boolean>(false);

export const aiNoteSignal = signal<string>("");

export const boardProposalSignal = signal<any | null>(null);

export const boardDecisionsSignal = signal<Record<number, string>>({});

export const boardBusySignal = signal<boolean>(false);

export const unsavedChangesSignal = signal<boolean>(false);

export const saveConflictSignal = signal<{ folder: string; message: string } | null>(null);

export interface EditorContext {
  start: number;
  end: number;
  selection: string;
  before: string;
  after: string;
  text: string;
}

export function clampOffset(value: number, length: number): number {
  if (!Number.isFinite(value)) return length;
  return Math.max(0, Math.min(length, Math.trunc(value)));
}

export function errorText(failure: unknown): string {
  return failure instanceof Error ? failure.message : String(failure ?? "");
}

export function storeFailure(failure: unknown, code: string): Error & { code: string } {
  const wrapped = new Error(errorText(failure)) as Error & { code: string };
  wrapped.code = code;
  return wrapped;
}

export function notify(text: string, tone: NoticeTone = "info", surface: "main" | "settings" = "main"): void {
  noticeSignal.set({ text: String(text ?? ""), tone, surface });
  if (runtimeState.noticeTimer !== undefined) clearTimeout(runtimeState.noticeTimer);
  runtimeState.noticeTimer = setTimeout(() => {
    runtimeState.noticeTimer = undefined;
    noticeSignal.set({ text: "", tone: "info", surface: "main" });
  }, 4000);
}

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

export function setBookState(next: any | null): void {
  if (next !== null && next !== undefined && Array.isArray(next.nodes)) {
    bookSignal.set({ ...next, chapters: flattenLeaves(next.nodes) });
  } else {
    bookSignal.set(next);
  }
}

export type DetailAnchorDraft = { nodeId: string; parentId: string; anchorStart: number; anchorEnd: number; text: string };

export type InlineUpdateStatus = "idle" | "checking" | "available" | "downloading" | "ready" | "installing";

export const inlineUpdateStatusSignal = signal<InlineUpdateStatus>("idle");

export const inlineUpdateInfoSignal = signal<any | null>(null);

export const inlineUpdatePercentSignal = signal<number | null>(null);

export const updateRestartPromptSignal = signal<boolean>(false);

export const updateRestartBusySignal = signal<boolean>(false);

export const updateRestartErrorSignal = signal<string>("");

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

export const typographySignal = signal<TypographySetting>({ ...TYPOGRAPHY_DEFAULT });

export type GestureName = "ask" | "critique" | "review" | "chat";

export const chordOverridesSignal = signal<Partial<Record<GestureName, ChordShape>>>({});

export const boardViewportSignal = signal<BoardViewport>({ x: 0, y: 0, zoom: 1 });

export const boardFocusIdSignal = signal("");

export const boardViewKindSignal = signal<"all" | "character" | "card">("character");

export const appearanceModeSignal = signal<UiPaletteMode>("dark");

export const paletteEpochSignal = signal(0);

