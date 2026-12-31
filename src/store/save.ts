/** store 保存与文件产出域：落盘队列、自动与手动保存、冲突备份与恢复、外部改动同步、快照与导出/另存。 */
import { flattenLeaves } from "../../domain/tree";
import * as libraryData from "../data/library";
import * as pdfExportData from "../data/pdf-export";
import { renderMarkdown, safeFileSegmentOf } from "../data/store";
import { autoSaveMsSignal, boardTokenSignal, bookSignal, bookTokenSignal, currentFolderSignal, errorText, lastErrorSignal, notify, panelSignal, runtimeState, saveAsSignal, saveConflictSignal, saveErrorSignal, savedAtSignal, savingSignal, setBookState, snapshotsErrorSignal, snapshotsSignal, storeFailure, unsavedChangesSignal } from "./base";
import { pickDirectory } from "./book";
import { closeModelCard } from "./ui";

export const saveError = (): string => saveErrorSignal();

export const saveAs = (): { markdown: string; name: string } | null => saveAsSignal();

export const snapshots = (): any[] => snapshotsSignal();

export const snapshotsError = (): string => snapshotsErrorSignal();

export const unsavedChanges = (): boolean => unsavedChangesSignal();

async function reloadBook(): Promise<void> {
  const folder = currentFolderSignal();
  if (folder === "") return;
  const reloadedRecord = await libraryData.loadBook({ bookFolder: folder });
  setBookState(reloadedRecord.book ?? null);
  bookTokenSignal.set(typeof reloadedRecord.token === "string" ? reloadedRecord.token : "");
  boardTokenSignal.set(typeof reloadedRecord.boardToken === "string" ? reloadedRecord.boardToken : "");
  savedAtSignal.set(Number.isFinite(reloadedRecord.savedAt) ? Number(reloadedRecord.savedAt) : 0);
  runtimeState.dirty = false;
  unsavedChangesSignal.set(false);
  saveErrorSignal.set("");
  saveConflictSignal.set(null);
}

export function armAutoSave(): void {
  if (runtimeState.autoTimer !== undefined || saveConflictSignal() !== null) return;
  runtimeState.autoTimer = setTimeout(() => {
    runtimeState.autoTimer = undefined;
    if (runtimeState.dirty) void saveNow();
  }, autoSaveMsSignal());
}

export function updateBook(next: any, options?: { immediate?: boolean }): void {
  if (next === null || next === undefined) return;
  setBookState(next);
  runtimeState.dirty = true;
  unsavedChangesSignal.set(true);
  if (options?.immediate === true) {
    void saveNow();
    return;
  }
  armAutoSave();
}

export function commitNodes(nodes: any[], immediate: boolean): void {
  const current = bookSignal();
  if (current === null) return;
  updateBook({ ...current, nodes }, { immediate });
}

async function runSaveQueue(force = false): Promise<any> {
  let last: any = null;
  let failedOnce = false;
  let needsForcedPass = force;
  savingSignal.set(true);
  try {
    while ((runtimeState.dirty || needsForcedPass) && saveConflictSignal() === null) {
      needsForcedPass = false;
      const current = bookSignal();
      if (current === null) {
        runtimeState.dirty = false;
        unsavedChangesSignal.set(false);
        return last;
      }
      const folderAtStart = currentFolderSignal();
      const tokenAtStart = bookTokenSignal();
      const boardAtStart = boardTokenSignal();
      runtimeState.dirty = false;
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
      if (!runtimeState.dirty && savedResult.book !== undefined && bookSignal() === current) {
        setBookState(savedResult.book);
      }
    }
    return last ?? { savedAt: savedAtSignal(), unchanged: true };
  } catch (failure) {
    failedOnce = true;
    const stillOpen = bookSignal() !== null && currentFolderSignal() !== "";
    if (stillOpen) {
      runtimeState.dirty = true;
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
  if (runtimeState.autoTimer !== undefined) {
    clearTimeout(runtimeState.autoTimer);
    runtimeState.autoTimer = undefined;
  }
  if (runtimeState.saveInFlight !== null) {
    if (force) return runtimeState.saveInFlight.then(() => saveNow(true));
    return runtimeState.saveInFlight;
  }
  const task = runSaveQueue(force).then(
    (result) => {
      runtimeState.saveInFlight = null;
      if (bookSignal() !== null && runtimeState.dirty && saveConflictSignal() === null && lastErrorSignal() === "" && saveErrorSignal() === "") void saveNow();
      return result;
    },
    (error) => {
      runtimeState.saveInFlight = null;
      throw error;
    },
  );
  runtimeState.saveInFlight = task;
  return task;
}

export const saveConflict = (): { folder: string; message: string } | null => saveConflictSignal();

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
  if (!runtimeState.saveConflictBackingUp) {
    runtimeState.saveConflictBackingUp = true;
    try {
      await libraryData.createSnapshot({ bookFolder: folder, label: "冲突时磁盘版本备份" });
    } catch {
      // 备份失败不阻断用户选择，确认覆盖时还会再备一次。
    } finally {
      runtimeState.saveConflictBackingUp = false;
    }
  }
}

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
    runtimeState.dirty = true;
    unsavedChangesSignal.set(true);
    await saveNow(true);
  } catch (failure) {
    notify("覆盖保存失败：" + errorText(failure), "error");
  }
}

export async function resolveSaveConflictLoadDisk(): Promise<void> {
  if (saveConflictSignal() === null) return;
  saveConflictSignal.set(null);
  await reloadBook();
  notify("已载入磁盘上的最新版本", "info");
}

export async function syncExternalBookChanges(): Promise<void> {
  if (runtimeState.externalSyncInFlight || saveConflictSignal() !== null) return;
  const folder = currentFolderSignal();
  if (bookSignal() === null || folder === "" || runtimeState.saveInFlight !== null || savingSignal()) return;
  runtimeState.externalSyncInFlight = true;
  try {
    const peek = await libraryData.peekBookToken({ bookFolder: folder });
    if (!peek?.exists || runtimeState.saveInFlight !== null || currentFolderSignal() !== folder || saveConflictSignal() !== null) return;
    const diskToken = String(peek?.token ?? "");
    if (diskToken === "" || diskToken === bookTokenSignal()) return;
    if (runtimeState.dirty || unsavedChangesSignal()) {
      await enterSaveConflict("切回窗口时检测到磁盘上的书已被别处修改");
      return;
    }
    await reloadBook();
    notify("已同步磁盘上的最新修改", "info");
  } catch {
    // 外部程序正在写文件导致暂时读不到时跳过本次，下次聚焦再试，不清内存稿。
  } finally {
    runtimeState.externalSyncInFlight = false;
  }
}

export async function fetchManuscript(): Promise<{ ok: boolean; markdown?: string; error?: string }> {
  try {
    const manuscript = await libraryData.getManuscript({ bookFolder: currentFolderSignal() });
    return { ok: true, markdown: String(manuscript.markdown ?? "") };
  } catch (failure) {
    throw storeFailure(failure, "FETCH_MANUSCRIPT_FAILED");
  }
}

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

export async function saveBookAsCopy(): Promise<{ ok: boolean; path?: string }> {
  const folder = currentFolderSignal();
  if (bookSignal() === null || folder === "") {
    notify("还没有打开的书，没有可另存的文件夹。", "warn");
    return { ok: false };
  }
  if (runtimeState.saveFolderCopyBusy) return { ok: false };
  const dest = await pickDirectory("main");
  if (dest === null || dest.trim() === "") return { ok: false };
  runtimeState.saveFolderCopyBusy = true;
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
    runtimeState.saveFolderCopyBusy = false;
  }
}

