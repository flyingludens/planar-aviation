/** store 界面与偏好域：面板/侧栏/查找/选区/设置窗口/版式快捷键/外观偏好及本机偏好加载。 */
import { ROOT_LAYER_DEPTH } from "../../domain/detail-layers";
import { findNode } from "../../domain/tree";
import { normalizeBoardViewport } from "../components/board/board-layout";
import type { BoardViewport } from "../components/board/board-layout";
import { applyUiPalette } from "../components/ui-tokens";
import type { UiPaletteMode } from "../components/ui-tokens";
import * as libraryData from "../data/library";
import { PREF_KEYS, readPref, readPrefJson, removePref, writePref } from "../preferences-store";
import { animateThemeChange } from "../theme-motion";
import { setColorScheme } from "nsh";
import { Window } from "nsh/desktop";
import { HISTORY_SIDEBAR_MAX_W, HISTORY_SIDEBAR_MIN_W, RAIL_SIDEBAR_MAX_W, RAIL_SIDEBAR_MIN_W, TYPE_PRESETS, TYPOGRAPHY_DEFAULT, activeDetailDepthSignal, activeNoteDraftIdSignal, aiNoteSignal, appearanceModeSignal, autoSaveMsSignal, boardFocusIdSignal, boardViewKindSignal, boardViewportSignal, bookSignal, booksSignal, cardStyleSignal, chapterIdSignal, chordOverridesSignal, codeLayerOpenSignal, contentTitleVisibleSignal, contextCopyOpenSignal, currentFolderSignal, detailPendingAnchorSignal, displayFontSizeOverrideSignal, displayLineHeightOverrideSignal, dockOpenSignal, editorAlignSignal, editorSelectionKnownSignal, editorSelectionSignal, findHitIndexSignal, findOpenSignal, findQuerySignal, historySidebarWidthSignal, lastBookKeySignal, modelCardOpenSignal, noteDraftTextSignal, noticeSignal, paletteEpochSignal, panelSignal, panelTabSignal, pickerSignal, railOpenSignal, railSidebarWidthSignal, runtimeState, saveAsSignal, screenSignal, selectedNodeIdSignal, settingsOpenSignal, settingsSectionSignal, startOpenSignal, storeFailure, typographySignal, welcomeSeenSignal } from "./base";
import type { ChordShape, DetailAnchorDraft, EditorAlign, GestureName, Notice, PanelName, PickerRequest, Screen, SettingsSection, TypographySetting } from "./base";
import { BOOK_ROOT_NODE_ID, loadAnswers, loadContext, loadProposals, loadWritingStyles, refreshBooks, sourceTextForAnchor } from "./book";
import { armAutoSave, loadSnapshots, saveNow } from "./save";

export const contextCopyOpen = (): boolean => contextCopyOpenSignal();

export function setContextCopyOpen(open: boolean): void {
  contextCopyOpenSignal.set(open);
}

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

void readPref(PREF_KEYS.welcomeSeen).then((value) => {
  if (value === "1" || lastBookKeySignal() !== "") welcomeSeenSignal.set(true);
});

void readPref(PREF_KEYS.lastBook).then((value) => {
  if (value !== null && value !== "") {
    lastBookKeySignal.set(value);
    welcomeSeenSignal.set(true);
  }
});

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

export const picker = (): PickerRequest | null => pickerSignal();

export const notice = (): Notice => noticeSignal();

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
  runtimeState.lastCritiqueCaret = null;
}

export const autoSaveMs = (): number => autoSaveMsSignal();

export const cardStyle = (): string => cardStyleSignal();

export const welcomeSeen = (): boolean => welcomeSeenSignal();

export const startOpen = (): boolean => startOpenSignal();

export const railOpen = (): boolean => railOpenSignal();

export const modelCardOpen = (): boolean => modelCardOpenSignal();

export const dockOpen = (): boolean => dockOpenSignal();

export const aiNote = (): string => aiNoteSignal();

export function showWelcome(): boolean {
  const onShelf = screenSignal() === "shelf" || bookSignal() === null || currentFolderSignal() === "";
  return startOpenSignal() || (onShelf && (!welcomeSeenSignal() || booksSignal().length === 0));
}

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

export function resetDetailView(): void {
  codeLayerOpenSignal.set(false);
  activeDetailDepthSignal.set(ROOT_LAYER_DEPTH);
  detailPendingAnchorSignal.set(null);
}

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
  if (runtimeState.autoTimer !== undefined) {
    clearTimeout(runtimeState.autoTimer);
    runtimeState.autoTimer = undefined;
  }
  if (runtimeState.dirty) armAutoSave();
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

export function typography(): TypographySetting {
  return typographySignal();
}

export function typographyStep(axis: keyof TypographySetting): number {
  const t = typographySignal();
  const raw = Number(t[axis]);
  return nearestPreset(axis, Number.isFinite(raw) ? raw : TYPOGRAPHY_DEFAULT[axis]);
}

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

const DEFAULT_CHORDS_MAC: Record<GestureName, ChordShape> = {
  ask: { key: "Tab", alt: false, mod: false, shift: false },
  critique: { key: "Tab", alt: true, mod: false, shift: false },
  review: { key: "R", alt: true, mod: true, shift: false },
  chat: { key: "J", alt: false, mod: true, shift: false },
};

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

export const STORAGE_MOSAIC_VIEWPORT = PREF_KEYS.mosaicViewport;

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
  if (runtimeState.boardViewSaveTimer !== null) clearTimeout(runtimeState.boardViewSaveTimer);
  runtimeState.boardViewSaveTimer = setTimeout(() => {
    runtimeState.boardViewSaveTimer = null;
    persistBoardViewNow();
  }, 120);
}

export function flushBoardViewSave(): void {
  if (runtimeState.boardViewSaveTimer === null) return;
  clearTimeout(runtimeState.boardViewSaveTimer);
  runtimeState.boardViewSaveTimer = null;
  persistBoardViewNow();
}

export function setBoardViewport(next: BoardViewport): void {
  runtimeState.boardViewTouched = true;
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
  if (runtimeState.boardViewTouched) return;
  boardViewportSignal.set(normalizeBoardViewport(parsed));
  if (typeof parsed?.focusId === "string") boardFocusIdSignal.set(parsed.focusId);
  if (parsed?.viewKind === "all" || parsed?.viewKind === "character" || parsed?.viewKind === "card") boardViewKindSignal.set(parsed.viewKind);
});

export function appearanceMode(): UiPaletteMode {
  return appearanceModeSignal();
}

export function paletteEpoch(): number {
  return paletteEpochSignal();
}

function applyAppearancePalette(next: UiPaletteMode): void {
  if (runtimeState.appliedAppearanceMode === next) return;
  runtimeState.appliedAppearanceMode = next;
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

