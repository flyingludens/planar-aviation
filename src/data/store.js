import { isAbsolute, join, resolve } from 'path'
import { randomUUID } from 'crypto'
import {
  createDirExclusive, ensureDir, listDir, modifiedTime, pathExists, readTextFile,
  removePath, renamePath, serializeByKey, writeTextFile, writeFileAtomic,
} from './io.js'
import { createEmptyBook, normalizeBook, summarizeBookForShelf } from './model.js'
import { hashText } from './hash.js'

const str = (v) => (typeof v === 'string' ? v : '')
const arr = (v) => (Array.isArray(v) ? v : [])

/**
 * Where books live.
 *
 * One directory, named in the plugin's own settings. It used to be `<workspace>/story`, derived
 * from the host's workspace list — which meant the panel had to guess which row was a real project
 * and which was a book folder, and that guess changed between renders. The library is one setting
 * now: the shelf is a directory listing of `library`, and a book is one folder inside it.
 *
 *   <library>/writing-styles.json          (shared by every book)
 *   <library>/<book-folder>/book.json
 *   <library>/<book-folder>/mosaic.json
 *   <library>/<book-folder>/notes.json
 *   <library>/<book-folder>/snapshots/*.json
 *   <library>/<book-folder>/proposals/*.json
 *
 * Markdown is derived output computed by renderMarkdown on demand, never mirrored onto disk per
 * save. Legacy chapters/*.md and manuscript.md files on disk are left untouched. manuscript.md is
 * written once only when removing a book from the shelf while keeping its files (removeFiles:false).
 *
 * The folder name is derived from the title so the writer can find a book in Finder without
 * opening the app; the id inside book.json is what the plugin addresses, so renaming the
 * folder by hand cannot corrupt the library (it simply becomes an unreadable entry).
 */
export function assertLibrary(library) {
  if (typeof library !== 'string' || library === '' || !isAbsolute(library)) {
    throw new Error('the book library must be an absolute path')
  }
}

/** The library directory itself. Aliased so the many call sites read as what they mean. */
export function libraryDir(library) {
  assertLibrary(library)
  return library
}

/** Characters no filesystem accepts, folded into one dash per run. Built from char codes so
 *  release builds never write a raw NUL into the bundle. */
export function safeFileSegmentOf(text) {
  let out = ''
  let inRun = false
  for (const ch of text) {
    const bad = ch.charCodeAt(0) <= 0x1f || '\\/:*?"<>|'.includes(ch)
    if (bad) {
      if (!inRun) out += '-'
      inRun = true
    } else {
      out += ch
      inRun = false
    }
  }
  return out
}

/** Folder names are filesystem-safe: CJK is kept, separators and reserved characters are not. */
export function bookFolderOf(title) {
  const base = safeFileSegmentOf(String(title ?? '').trim())
    .replace(/\s+/g, ' ')
    .replace(/^\.+/, '')
    .slice(0, 60)
    .trim()
  return base === '' ? `book-${Date.now().toString(36)}` : base
}

export function bookDir(library, folder) {
  const root = libraryDir(library)
  if (typeof folder !== 'string' || folder === '' || folder.includes('/') || folder.includes('\\') || folder === '.' || folder === '..') {
    throw new Error('invalid book folder')
  }
  const dir = join(root, folder)
  assertInside(root, dir)
  return dir
}

/**
 * The file names a book directory holds.
 *
 * Named once because a second place that reads a book — the prompt provider walks up from a
 * session directory and reads the files directly — has to agree with this one about what is in
 * the folder.
 */
const BOOK_FILES = { book: 'book.json', mosaic: 'mosaic.json', notes: 'notes.json', context: 'context.json' }

const bookPath = (ws, folder) => join(bookDir(ws, folder), BOOK_FILES.book)

// nsh's `path` module exports no `sep` (it reads as undefined), and its paths are native
// POSIX-style, so the boundary check uses a literal separator.
const PATH_SEP = '/'

/** Any derived path must stay inside the story directory. */
function assertInside(dir, target) {
  if (!resolve(target).startsWith(resolve(dir) + PATH_SEP)) throw new Error('path escapes the story directory')
}

/**
 * The on-disk shape of a book.
 *
 * `chapters` is DERIVED from `nodes` (see flattenLeaves) and is deliberately not written: a
 * derived field stored beside its source is two copies that must be kept in step by hand, and
 * when they drift the editor renders one while the file holds the other — which is exactly how
 * keystrokes were being lost. Readers that need the flat list compute it.
 */
function bookPayloadOf(normalized) {
  // `chapters` is derived; `mosaic`, `notes` and snapshots each have their own files or directories.
  // They are excluded here so book.json is only ever the manuscript manifest — one fact, one place.
  const { chapters, mosaic, notes, snapshots, ...rest } = normalized
  void chapters
  void mosaic
  void notes
  void snapshots
  return rest
}

export function serializeBook(book) {
  // Accept either an already-normalized book or a raw one; normalizing twice is wasted work and
  // would quietly re-run id de-duplication.
  const normalized = Array.isArray(book.chapters) && Array.isArray(book.nodes) ? book : normalizeBook(book)
  return JSON.stringify(bookPayloadOf(normalized), null, 2)
}

// Token for a manuscript that does not exist yet. A save carrying it is only accepted
// while the file is still absent, so a first save cannot clobber a book written elsewhere.
export const NO_BOOK_TOKEN = 'none'

/**
 * The refusal every guarded write answers when the file moved under it.
 *
 * The code travels with the message: the panel has to act on this ("the file moved, reload it"),
 * and acting on prose is a decision that breaks when the prose is reworded.
 */
function staleBook(what) {
  const stale = new Error(`stale book: the ${what} changed since it was read`)
  stale.code = 'STALE_BOOK'
  return stale
}

/** Token of the bytes currently on disk, or NO_BOOK_TOKEN when there is no book yet. */
export async function currentToken(library, folder) {
  const dir = bookDir(library, folder)
  const file = bookPath(library, folder)
  assertInside(dir, file)
  const text = await readTextFile(file)
  return text === undefined ? NO_BOOK_TOKEN : hashText(text)
}

/**
 * Token of the BOARD file's bytes, or NO_BOOK_TOKEN when there is none.
 *
 * The board needs a token of its own because it is a file of its own. One token covering both
 * files could not tell "the prose moved" from "a card was dragged", so a save carrying the
 * manuscript token happily wrote back a board it had read before the board was written — the
 * cards a route had just accepted disappeared on the next autosave, with no error anywhere.
 */
async function currentBoardToken(library, folder) {
  const dir = bookDir(library, folder)
  const file = mosaicPath(library, folder)
  assertInside(dir, file)
  const text = await readTextFile(file)
  return text === undefined ? NO_BOOK_TOKEN : hashText(text)
}

/**
 * The board file, beside the manuscript.
 *
 * The board used to live inside book.json, which meant dragging one card rewrote the manuscript
 * file and every derived markdown file with it. They change for different reasons and at very
 * different rates — prose on keystrokes, the board when a card moves — so they are two files.
 * Readers still see ONE book object: assembling it is this module's job, not every caller's.
 */
const mosaicPath = (ws, folder) => join(bookDir(ws, folder), BOOK_FILES.mosaic)

/**
 * Whole-book jottings, in their own file beside the manuscript.
 *
 * They used to live in book.json, which made every jotting part of the manuscript bytes: a save
 * token covered them, a snapshot carried them, and a prose rewrite touched them. They change on
 * their own clock, so they are their own file now. `book.json` stays the story; this is the margin.
 */
const notesPath = (ws, folder) => join(bookDir(ws, folder), BOOK_FILES.notes)

/**
 * The writer's scene-by-scene context copies, beside the manuscript.
 *
 * Keyed twice — scene, then the part of that scene's composition — because the same section can
 * be replaced in one scene and left official in another. Only sections whose official text does
 * not depend on the current chapter or the request are acceptable here (the route decides), so a
 * copy can never pin chapter 1's cast onto chapter 5.
 */
const contextPath = (ws, folder) => join(bookDir(ws, folder), BOOK_FILES.context)

function parseContextFile(text) {
  if (text === undefined) return { overrides: {}, versions: {} }
  try {
    const raw = JSON.parse(text)
    return { overrides: normalizeContextOverrides(raw?.overrides), versions: normalizeContextVersions(raw?.versions) }
  } catch { return { overrides: {}, versions: {} } }
}

function normalizeContextOverrides(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out = {}
  for (const [scene, parts] of Object.entries(raw)) {
    if (parts === null || typeof parts !== 'object' || Array.isArray(parts)) continue
    const kept = {}
    for (const [part, value] of Object.entries(parts)) {
      if (typeof value === 'string' && value.trim() !== '') kept[part] = value
    }
    if (Object.keys(kept).length > 0) out[scene] = kept
  }
  return out
}

/**
 * The saved-version history, keyed like the overrides — scene, then part, oldest first. Each
 * entry is { id, text, at }: `id` is the stable handle the delete route takes, `at` the save
 * time. A v1 file has no versions field; an empty history is the normal state of a part that
 * has only ever been saved once through an older build.
 */
function normalizeContextVersions(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out = {}
  for (const [scene, parts] of Object.entries(raw)) {
    if (parts === null || typeof parts !== 'object' || Array.isArray(parts)) continue
    const kept = {}
    for (const [part, list] of Object.entries(parts)) {
      if (!Array.isArray(list)) continue
      const rows = list
        .filter((row) => row !== null && typeof row === 'object'
          && typeof row.id === 'string' && row.id !== ''
          && typeof row.text === 'string' && Number.isFinite(row.at))
        .map((row) => ({ id: row.id, text: row.text, at: row.at }))
      if (rows.length > 0) kept[part] = rows
    }
    if (Object.keys(kept).length > 0) out[scene] = kept
  }
  return out
}

/**
 * The notebook, or `undefined` when there is nothing readable to read.
 *
 * `undefined` for a MISSING file and for an UNPARSABLE one, deliberately: a half-written or
 * hand-edited notes.json used to read as "this book has no jottings", and the next save then wrote
 * that empty list over the writer's whole notebook. `readBook` backs the broken file up and treats
 * it as absent; `writeBook` falls back to what book.json holds instead of overwriting.
 */
function parseNotes(text) {
  if (text === undefined) return undefined
  try {
    const raw = JSON.parse(text)
    const rows = Array.isArray(raw) ? raw : raw?.notes
    return normalizeBook({ notes: Array.isArray(rows) ? rows : [] }).notes
  } catch { return undefined }
}

/**
 * The saved 流派 (style writing styles), shared by every book in the library.
 *
 * A writing style is a named prompt the writer can apply to generated prose. It is reference
 * material, not story data, so it sits at the library root instead of inside one book: a style
 * learned from one manuscript is useful in the next. Books written before this move still have
 * their own `writing-styles.json`; it is read as a fallback and moved on the next style save.
 */
const writingStylesPath = (ws) => join(ws, 'writing-styles.json')
const legacyWritingStylesPath = (ws, folder) => join(bookDir(ws, folder), 'writing-styles.json')

function parseWritingStyles(text) {
  const empty = { schemaVersion: 1, activeId: '', writingStyles: [] }
  if (text === undefined) return empty
  try {
    const raw = JSON.parse(text)
    if (raw === null || typeof raw !== 'object') return empty
    const writingStyles = (Array.isArray(raw.writingStyles) ? raw.writingStyles : [])
      .filter((row) => row && typeof row === 'object' && str(row.id) !== '' && str(row.name).trim() !== '')
      .map((row) => ({
        id: str(row.id), name: str(row.name).trim(), prompt: str(row.prompt),
        source: str(row.source), at: Number.isFinite(row.at) ? row.at : 0,
      }))
    const activeId = writingStyles.some((row) => row.id === raw.activeId) ? str(raw.activeId) : ''
    return { schemaVersion: 1, activeId, writingStyles }
  } catch { return empty }
}

export async function readWritingStyles(library, folder) {
  const shared = await readTextFile(writingStylesPath(library))
  if (shared !== undefined) return parseWritingStyles(shared)
  // A book written before styles were shared still has its own copy. Read it, then move it to the
  // shared file so the next book sees the same library.
  const legacy = await readTextFile(legacyWritingStylesPath(library, folder))
  if (legacy === undefined) return parseWritingStyles(undefined)
  const parsed = parseWritingStyles(legacy)
  try { await writeFileAtomic(writingStylesPath(library), JSON.stringify(parsed, null, 2)) } catch { /* read-only library: keep using the legacy file */ }
  return parsed
}

export async function writeWritingStyles(library, folder, value) {
  await ensureDir(library)
  const normalized = parseWritingStyles(JSON.stringify(value))
  await writeFileAtomic(writingStylesPath(library), JSON.stringify(normalized, null, 2))
  return normalized
}

/** Move a pre-shared per-book writing-styles file to the library root once, on open. */
async function migrateSharedWritingStylesOnOpen(library, sharedStylesText, legacyStylesText) {
  if (sharedStylesText !== undefined || legacyStylesText === undefined) return
  // The old per-book file is left in place; it is no longer read once the shared file exists.
  // A read-only library keeps using the legacy file rather than failing to open.
  try {
    await writeFileAtomic(writingStylesPath(library), JSON.stringify(parseWritingStyles(legacyStylesText), null, 2))
  } catch { /* read-only library */ }
}

/**
 * Open-time, one-off legacy migration writes for a book that already parsed cleanly. Pure reads
 * (listBooks, shelf listing) and readBook (pure read) do not call this: only readBookOnOpen triggers it.
 *
 * Migrates inline notes to notes.json, an inline mosaic board to mosaic.json, and stamps a missing
 * book id into book.json — always flushing mosaic.json before rewriting book.json, because
 * serializeBook drops mosaic and would otherwise delete a pre-split board.
 */
async function migrateLegacyBookOnOpen({ library, folder, file, text, parsed, book, notesPresent, boardText, boardToken, savedAt }) {
  const migrateNotes = async () => {
    // An unreadable file counts as present: the notes in book.json must not be written over it.
    if (notesPresent || book.notes.length === 0) return false
    try {
      await writeFileAtomic(notesPath(library, folder), JSON.stringify({ schemaVersion: 1, notes: book.notes }, null, 2))
      return true
    } catch { return false }
  }
  // Answers the board token this leaves on disk, or null when the move failed (caller then skips
  // rewriting book.json rather than losing the inline board).
  const flushInlineBoard = async () => {
    if (boardText !== undefined) return hashText(boardText)
    if (parsed?.mosaic === undefined) return NO_BOOK_TOKEN
    try { return (await writeMosaic(library, { mosaic: book.mosaic, folder })).token } catch { return null }
  }
  if (typeof parsed.id === 'string' && parsed.id !== '') {
    let token = hashText(text)
    let writtenAt = savedAt ?? await modifiedTime(file)
    if (await migrateNotes()) {
      // The board goes out first: if that write fails, book.json keeps its inline board.
      const flushed = await flushInlineBoard()
      if (flushed !== null) {
        if (flushed !== NO_BOOK_TOKEN) boardToken = flushed
        const rewritten = serializeBook(book)
        await writeFileAtomic(file, rewritten)
        token = hashText(rewritten)
        writtenAt = Date.now()
      }
    }
    return { token, boardToken, savedAt: writtenAt }
  }
  // A book written before ids existed gets one persisted on first open so later loads agree on it.
  await migrateNotes()
  const flushed = await flushInlineBoard()
  if (flushed === null) {
    return { token: hashText(text), boardToken, savedAt: savedAt ?? await modifiedTime(file) }
  }
  if (flushed !== NO_BOOK_TOKEN) boardToken = flushed
  const stamped = serializeBook(book)
  try {
    await writeFileAtomic(file, stamped)
    return { token: hashText(stamped), boardToken, savedAt: await modifiedTime(file) }
  } catch {
    return { token: hashText(text), boardToken, savedAt: savedAt ?? await modifiedTime(file) }
  }
}

/**
 * 纯读取一本书：只从磁盘拼出内存视图，不做任何写盘、迁移写回或损坏修复覆盖。
 * AI 组上下文、导出、冲突比对等后台读取都走这里，不会顺带改写用户文件。
 */
export function readBook(library, folder) {
  return readBookCore(library, folder, false)
}

/** 打开书时的读取：在 readBook 纯读基础上执行一次性旧格式迁移写盘与损坏文件 .bak 备份修复。 */
export function readBookOnOpen(library, folder) {
  return readBookCore(library, folder, true)
}

async function readBookCore(library, folder, allowWrites) {
  const dir = bookDir(library, folder)
  const file = bookPath(library, folder)
  const mosaicFile = mosaicPath(library, folder)
  const notesFile = notesPath(library, folder)
  const contextFile = contextPath(library, folder)
  const legacyWritingStylesFile = legacyWritingStylesPath(library, folder)
  assertInside(dir, file)
  assertInside(dir, mosaicFile)
  assertInside(dir, notesFile)
  assertInside(dir, legacyWritingStylesFile)
  const text = await readTextFile(file)
  const boardText = await readTextFile(mosaicFile)
  const notesText = await readTextFile(notesFile)
  const contextText = await readTextFile(contextFile)
  const sharedStylesText = await readTextFile(writingStylesPath(library))
  const legacyStylesText = sharedStylesText === undefined
    ? await readTextFile(legacyWritingStylesFile) : undefined
  if (allowWrites) await migrateSharedWritingStylesOnOpen(library, sharedStylesText, legacyStylesText)
  const notes = parseNotes(notesText)
  // A notes file that exists but does not parse occupies the slot: it is backed up once here, and
  // nothing may replace it from the manifest in the same read.
  const notesPresent = notesText !== undefined
  if (allowWrites && notesPresent && notes === undefined) {
    try { await writeTextFile(join(dir, 'notes.json.bak'), notesText) } catch { /* read-only: still do not overwrite it */ }
  }
  const withExtras = (book) => {
    const context = parseContextFile(contextText)
    book.contextOverrides = context.overrides
    book.contextVersions = context.versions
    if (notes !== undefined) book.notes = notes
    const saved = parseWritingStyles(sharedStylesText ?? legacyStylesText)
    book.writingStyles = saved.writingStyles
    book.activeWritingStyleId = saved.activeId
    book.activeWritingStyle = saved.writingStyles.find((row) => row.id === saved.activeId) ?? null
    return book
  }
  // When the file was last written: the client's status bar adopts it on load, so a freshly
  // remounted panel shows 已保存 for a saved book instead of guessing.
  const savedAt = await modifiedTime(file)
  if (text === undefined) {
    // No manuscript yet. The BOARD may still exist (a book created from cards before any prose),
    // so it is read too rather than answered as empty.
    const book = createEmptyBook()
    if (boardText !== undefined) {
      // Normalized, like the merge branch below: one mosaic.json must not read back with a
      // different shape depending on whether the prose exists yet.
      try { book.mosaic = normalizeBook({ mosaic: JSON.parse(boardText).mosaic }).mosaic } catch { /* a broken board is empty, not fatal */ }
    }
    return {
      book: withExtras(book), existed: false, recovered: false,
      token: NO_BOOK_TOKEN, boardToken: boardText === undefined ? NO_BOOK_TOKEN : hashText(boardText),
    }
  }
  // The token commits to the manuscript bytes only: the board has its own, and folding both into
  // one token would make a card drag look like a stale save to the prose path.
  const merge = (raw) => {
    const book = normalizeBook({ ...raw, mosaic: undefined })
    if (boardText !== undefined) {
      try { book.mosaic = normalizeBook({ mosaic: JSON.parse(boardText).mosaic }).mosaic } catch { /* keep empty */ }
    } else if (raw.mosaic !== undefined) {
      // A book written before the split still carries its board inline. Read it from there so an
      // existing file keeps working until its next save writes mosaic.json.
      book.mosaic = normalizeBook({ mosaic: raw.mosaic }).mosaic
    }
    return book
  }
  let parsed
  try { parsed = JSON.parse(text) }
  catch {
    if (!allowWrites) {
      return {
        book: withExtras(createEmptyBook()), existed: true, recovered: true,
        token: hashText(text), boardToken: boardText === undefined ? NO_BOOK_TOKEN : hashText(boardText), savedAt,
      }
    }
    await ensureDir(dir)
    await writeTextFile(join(dir, 'book.json.bak'), text)
    const empty = createEmptyBook()
    const repaired = JSON.stringify(empty, null, 2)
    await writeFileAtomic(file, repaired)
    return {
      book: withExtras(empty), existed: true, recovered: true,
      token: hashText(repaired), boardToken: boardText === undefined ? NO_BOOK_TOKEN : hashText(boardText),
      savedAt: await modifiedTime(file),
    }
  }
  const boardToken = boardText === undefined ? NO_BOOK_TOKEN : hashText(boardText)
  const book = merge(parsed)
  const migrated = allowWrites
    ? await migrateLegacyBookOnOpen({ library, folder, file, text, parsed, book, notesPresent, boardText, boardToken, savedAt })
    : { token: hashText(text), boardToken, savedAt }
  return { book: withExtras(book), existed: true, recovered: false, ...migrated }
}

/**
 * The merged manuscript: book title as `#`, then one heading per node, sized by depth so volume
 * -> chapter -> section reads as a real outline. Every leaf's text appears; the mirror is
 * derived output, never parsed back.
 */
export function renderMarkdown(book) {
  const lines = []
  if (book.title) lines.push(`# ${book.title}`, '')
  const walk = (nodes, depth) => {
    for (const node of nodes ?? []) {
      // Depth 0 is the volume; cap the heading level so a deep tree never outruns `######`.
      const hashes = '#'.repeat(Math.min(2 + depth, 6))
      const title = node.title || (node.children.length > 0 ? '未命名' : '未命名章节')
      lines.push(`${hashes} ${title}`, '')
      if (node.text) lines.push(node.text, '')
      if (node.children.length > 0) walk(node.children, depth + 1)
    }
  }
  // Accept a raw book too: callers sometimes pass one straight from createEmptyBook before it
  // has been normalized, and normalizing here costs nothing while avoiding a silent empty export.
  walk(normalizeBook(book).nodes, 0)
  return lines.join('\n')
}

/**
 * Write the board on its own.
 *
 * A card drag, a new card, an accepted relation — none of these change a word of prose. This writes
 * only mosaic.json, without touching book.json.
 *
 * `expectedBoardToken` guards it exactly as the manuscript's token guards `writeBook`: the board is
 * its own file, and a route that read it before a drag must not write its older copy back over the
 * drag. Omitted by callers that just re-read the board.
 */
export async function writeMosaic(library, options = {}) {
  const { mosaic, folder, expectedBoardToken } = options
  const dir = bookDir(library, folder)
  await ensureDir(dir)
  const target = mosaicPath(library, folder)
  assertInside(dir, target)
  return serializeByKey(target, async () => {
    if (expectedBoardToken !== undefined && expectedBoardToken !== null
      && expectedBoardToken !== await currentBoardToken(library, folder)) {
      throw staleBook('board')
    }
    const text = JSON.stringify({ schemaVersion: 4, mosaic: normalizeBook({ mosaic }).mosaic }, null, 2)
    await writeFileAtomic(target, text)
    return { token: hashText(text), path: target }
  })
}

/** Write the context copies and their saved-version history. One small file, changed only when a
 * copy is saved, reverted or a history entry is dropped. Both halves are always written together:
 * they are one file, and a versions write that lost the overrides would silently empty the copy
 * the model actually sends. */
export async function writeContextOverrides(library, options = {}) {
  const { overrides, folder, versions = {} } = options
  const dir = bookDir(library, folder)
  await ensureDir(dir)
  const target = contextPath(library, folder)
  assertInside(dir, target)
  const clean = parseContextFile(JSON.stringify({ overrides, versions }))
  await writeFileAtomic(target, JSON.stringify({ schemaVersion: 2, overrides: clean.overrides, versions: clean.versions }, null, 2))
  return clean
}

/** Whether two boards say the same thing, so a save can skip writing one that did not change. */
/**
 * Save a whole book. expectedToken is the token readBook returned with the state the caller
 * edited; when given, a changed file refuses the write instead of overwriting another
 * workspace's or another panel's work. Omitted by internal callers that just re-read the file.
 *
 * `expectedBoardToken` does the same job for `mosaic.json`, and it is a SEPARATE token on purpose:
 * one token covering both files could not tell "the prose moved" from "a card was dragged", so a
 * save carrying the manuscript's token happily wrote back a board it had read before that board was
 * written. A stale board does not refuse the whole save — the prose the writer typed is still
 * theirs to keep — it skips the board half and says so with `boardStale`, so the panel can adopt
 * the board that is actually on disk.
 *
 * The prose and the board are written SEPARATELY, and each only when it actually changed. That is
 * the whole point of splitting them: dragging a card on a nine-chapter book used to rewrite eleven
 * files, and every one of those writes is a chance for a half-finished state on disk.
 *
 * The whole read-compare-write runs under one queue keyed by the manuscript path. The token check
 * used to be a read followed by a write with nothing between them, so two panels that both held the
 * same token both passed the check and the later write silently replaced the earlier one — the
 * guarantee the token exists to make was not actually made.
 */
export function writeBook(library, book, options = {}) {
  const { expectedToken, folder, expectedBoardToken } = options
  const file = bookPath(library, folder)
  return serializeByKey(file, () => writeBookLocked(library, book, expectedToken, folder, { expectedBoardToken }))
}

/**
 * Saved manifests' compact canonical form, keyed by manifest path + content token (the SHA-256
 * of the exact bytes on disk). A changed file has a different token, so an entry cannot go stale;
 * steady-state saves can compare against it without parsing and re-minifying the old manuscript.
 */
const canonicalManifestCache = new Map()
const CANONICAL_MANIFEST_CACHE_LIMIT = 64
function rememberManifestEntry(file, token, entry) {
  const key = `${file}\u0000${token}`
  canonicalManifestCache.delete(key)
  canonicalManifestCache.set(key, entry)
  while (canonicalManifestCache.size > CANONICAL_MANIFEST_CACHE_LIMIT) {
    const oldest = canonicalManifestCache.keys().next().value
    if (oldest === undefined) break
    canonicalManifestCache.delete(oldest)
  }
}
const canonicalBoardCache = new Map()
function boardEntryOf(raw, token) {
  const cached = canonicalBoardCache.get(token)
  if (cached !== undefined) return cached
  let board
  try { board = normalizeBook({ mosaic: JSON.parse(raw).mosaic }).mosaic } catch { return null }
  const entry = { canonical: JSON.stringify(board), board }
  canonicalBoardCache.set(token, entry)
  while (canonicalBoardCache.size > CANONICAL_MANIFEST_CACHE_LIMIT) {
    const oldest = canonicalBoardCache.keys().next().value
    if (oldest === undefined) break
    canonicalBoardCache.delete(oldest)
  }
  return entry
}
function manifestEntryOf(file, token, raw) {
  const key = `${file}\u0000${token}`
  const cached = canonicalManifestCache.get(key)
  if (cached !== undefined) return cached
  let parsed
  try { parsed = JSON.parse(raw) } catch { return null }
  if (parsed === null || typeof parsed !== 'object') return null
  const rawNotes = Array.isArray(parsed.notes) ? parsed.notes : []
  const entry = {
    canonical: JSON.stringify({ ...parsed, mosaic: undefined }),
    pretty: null,
    notes: rawNotes.length === 0 ? [] : normalizeBook({ notes: rawNotes }).notes,
  }
  rememberManifestEntry(file, token, entry)
  return entry
}

async function writeBookLocked(library, book, expectedToken, folder, options) {
  const { expectedBoardToken } = options
  const dir = bookDir(library, folder)
  const normalized = normalizeBook(book)
  const file = bookPath(library, folder)
  assertInside(dir, file)
  const boardFile = mosaicPath(library, folder)
  const notesFile = notesPath(library, folder)
  assertInside(dir, notesFile)
  // Read the three files the save compares against concurrently under the same per-book queue;
  // the manifest bytes feed the token check, the change comparison and (when unchanged) the token.
  const [existingRaw, existingBoardRaw, existingNotesText] = await Promise.all([
    readTextFile(file), readTextFile(boardFile), readTextFile(notesFile),
  ])
  const existingToken = existingRaw === undefined ? NO_BOOK_TOKEN : hashText(existingRaw)
  if (expectedToken !== undefined && expectedToken !== null && expectedToken !== existingToken) {
    throw staleBook('manuscript')
  }
  // What is on disk now, to decide whether the prose half needs writing at all. A missing file
  // answers `null` (nothing to compare), and a missing manifest always gets written.
  const existingEntry = existingRaw === undefined ? null : manifestEntryOf(file, existingToken, existingRaw)
  const payload = bookPayloadOf(normalized)
  // Serialize once. For a manifest this app wrote, the cache keeps the exact pretty text that
  // was written; byte comparison against it is the change check (token equality already proves
  // the bytes on disk are those cached text). Only a legacy/hand-formatted file without cached
  // pretty text falls back to the compact canonical comparison.
  const text = JSON.stringify(payload, null, 2)
  const proseChanged = existingEntry === null
    ? true
    : existingEntry.pretty !== null
      ? text !== existingEntry.pretty
      : JSON.stringify(payload) !== existingEntry.canonical
  // The board is compared against mosaic.json — the file it lives in — not against a `mosaic` field
  // in book.json. That field only exists on books written before the split, so the old test made
  // `boardChanged` true on every save and rewrote the board on every keystroke of prose.
  const diskBoardToken = existingBoardRaw === undefined ? NO_BOOK_TOKEN : hashText(existingBoardRaw)
  const existingBoardEntry = existingBoardRaw === undefined ? null : boardEntryOf(existingBoardRaw, diskBoardToken)
  const boardChanged = existingBoardEntry === null
    || existingBoardEntry.canonical !== JSON.stringify(normalized.mosaic)
  // A board the caller read before someone else wrote it is not the caller's to overwrite. Prose
  // still goes out: it is a different file and the writer typed it.
  const boardStale = boardChanged && existingBoardEntry !== null
    && expectedBoardToken !== undefined && expectedBoardToken !== null
    && expectedBoardToken !== diskBoardToken

  const existingNotes = parseNotes(existingNotesText)
    ?? (existingEntry === null ? [] : existingEntry.notes)
  if (!Array.isArray(book.notes)) normalized.notes = existingNotes
  const notesChanged = JSON.stringify(normalized.notes) !== JSON.stringify(existingNotes)
  // A legacy book carried its notes inside book.json. The first save after this split writes them
  // to notes.json even when the text itself did not change.
  const writeNotesFile = notesChanged
    || (existingNotesText === undefined && (normalized.notes.length > 0 || existingNotes.length > 0))
  let nextToken = existingToken
  if (proseChanged) {
    // Only book.json is written. Markdown mirrors are derived output rendered on demand; legacy
    // chapters/*.md and manuscript.md files already on disk are left untouched.
    await writeFileAtomic(file, text)
    nextToken = hashText(text)
    rememberManifestEntry(file, nextToken, { pretty: text, notes: [] })
  }
  // A book written before the split carries the board inline and has no mosaic.json yet, which the
  // comparison above already answers as "changed" — the first save moves it out.
  let boardToken = diskBoardToken
  if (boardChanged && !boardStale) {
    const writtenBoard = await writeMosaic(library, { mosaic: normalized.mosaic, folder })
    boardToken = writtenBoard.token
    canonicalBoardCache.set(boardToken, { canonical: JSON.stringify(normalized.mosaic), board: normalized.mosaic })
  }
  if (writeNotesFile) {
    await writeFileAtomic(notesFile, JSON.stringify({ schemaVersion: 1, notes: normalized.notes }, null, 2))
  }
  // Return the token of what was just written so the caller can keep saving without
  // re-reading; without this every save after the first looks stale to the next one.
  return {
    savedAt: Date.now(),
    // The token commits to the manuscript bytes, which is what a later prose save must match.
    token: nextToken,
    // And the board's own, for the same reason. When the board half was skipped, this is the token
    // of the board that is on disk, and `boardStale` says the caller's copy is not it.
    boardToken,
    ...(boardStale ? { boardStale: true } : {}),
    // The normalized book that was written. Callers hand it back with the token so the panel
    // can adopt what is actually on disk: fields the normalizer repaired, dropped, or filled
    // in are otherwise invisible until the next read.
    book: boardStale ? { ...normalized, mosaic: existingBoardEntry.board } : normalized,
  }
}

/** How many snapshots one book keeps; older ones are pruned after a new snapshot is written. */
const SNAPSHOT_KEEP = 20

export function writeSnapshot(library, book, options = {}) {
  const { label, folder } = options
  const dir = bookDir(library, folder)
  const snapDir = join(dir, 'snapshots')
  // Serialize per snapshot dir so two concurrent snapshots cannot collide on a filename or both
  // prune against a stale directory listing.
  return serializeByKey(snapDir, async () => {
    await ensureDir(snapDir)
    let at = Date.now()
    let id = new Date(at).toISOString().replace(/[:.]/g, '-')
    // Two writes in the same millisecond would otherwise overwrite the same <iso>.json file.
    while (await pathExists(join(snapDir, `${id}.json`))) {
      at += 1
      id = new Date(at).toISOString().replace(/[:.]/g, '-')
    }
    const target = join(snapDir, `${id}.json`)
    assertInside(dir, target)
    const normalized = normalizeBook(book)
    // Snapshot the whole tree, not just the leaves: a rollback must restore volume structure too.
    await writeFileAtomic(target, JSON.stringify({ id, at, label: label || '快照', nodes: normalized.nodes }, null, 2))
    const files = (await listDir(snapDir) ?? [])
      .filter((entry) => (typeof entry.isFile === 'function' ? entry.isFile() : !entry.isDirectory()) && entry.name.endsWith('.json'))
    if (files.length > SNAPSHOT_KEEP) {
      const rows = await Promise.all(files.map(async (entry) => {
        let atMs = 0
        try { atMs = Number(JSON.parse(await readTextFile(join(snapDir, entry.name)))?.at) || 0 } catch { /* unreadable: prune first */ }
        return { name: entry.name, at: atMs }
      }))
      rows.sort((a, b) => a.at - b.at || a.name.localeCompare(b.name))
      // Never prune the snapshot just written, even if a hand-edited file carries a future `at`.
      const victims = rows.filter((row) => row.name !== `${id}.json`).slice(0, files.length - SNAPSHOT_KEEP)
      for (const victim of victims) await removePath(join(snapDir, victim.name))
    }
    return { id, path: target }
  })
}

export async function readSnapshot(library, id, folder) {
  const dir = bookDir(library, folder)
  if (typeof id !== 'string' || !/^[0-9A-Za-z-]+$/.test(id)) throw new Error('invalid snapshot id')
  const target = join(dir, 'snapshots', `${id}.json`)
  assertInside(dir, target)
  try { return JSON.parse(await readTextFile(target)) }
  catch (error) { if (error?.code === 'ENOENT') return null; throw error }
}

/**
 * Every book folder in the library, newest first. A folder counts as a book only when it holds a
 * readable book.json; anything else (a stray directory, a half-written save) is skipped rather
 * than failing the whole listing.
 *
 * The shelf reads book.json and NOTHING else. It used to call `readBook` per book, which reads
 * five files and performs migrations — so one shelf refresh was N books × 5 reads plus a possible
 * rewrite of every book.json. The migrations belong to opening a book, which is when the writer
 * waits for them anyway.
 */
export async function listBooks(library) {
  const root = libraryDir(library)
  // No library directory yet: an empty shelf, not an error.
  const entries = await listDir(root) ?? []

  // Read and summarize every candidate book concurrently. The summary walk counts leaves and
  // non-empty prose without cloning the whole tree; each manifest is still parsed (broken JSON
  // is skipped, as before) and its mtime is read in parallel with the file bytes.
  const rows = await Promise.all(entries.filter((entry) => entry.isDirectory()).map(async (entry) => {
    const manifest = join(root, entry.name, 'book.json')
    // A directory without book.json is not a book, it is someone else's folder.
    const [text, mtime] = await Promise.all([readTextFile(manifest), modifiedTime(manifest)])
    if (text === undefined) return null
    let raw
    try { raw = JSON.parse(text) } catch {
      // A hand-broken book is not listed; opening it is what repairs it (readBook backs it up).
      return null
    }
    const summary = summarizeBookForShelf(raw)
    // Listing is a pure read: a legacy book missing its id is summarized in memory only; readBook
    // persists the minted id once when the book is actually opened.
    // "Written" now means the leaf has text: there are no per-paragraph statuses to count.
    return {
      // The book's own id, so a caller can remember it across a rename. `folder` stays because
      // every route addresses a book by the folder it sits in; the two answer different
      // questions and neither replaces the other. `chapters` and `total` carry the same number
      // because the shelf reads both names.
      id: summary.id,
      folder: entry.name,
      title: summary.title || entry.name,
      absolutePath: join(root, entry.name),
      chapters: summary.total,
      finals: summary.finals,
      total: summary.total,
      updatedAt: mtime ?? 0,
    }
  }))
  const books = rows.filter((row) => row !== null)
  books.sort((a, b) => b.updatedAt - a.updatedAt)
  return books
}

/**
 * Every book in the library, newest first.
 *
 * This used to merge several workspaces' shelves, because a book's location was derived from the
 * host's workspace list and a writer's books could live under any of them. The library is one
 * directory named in the settings now, so there is one shelf — the plural name is kept because
 * every caller and test already says `listAllBooks`, and renaming it buys nothing.
 */
export async function listAllBooks(library) {
  const found = await listBooks(library)
  return [...found].sort((a, b) => b.updatedAt - a.updatedAt || a.absolutePath.localeCompare(b.absolutePath))
}

export async function createBook(library, title) {
  const root = libraryDir(library)
  const clean = String(title ?? '').trim()
  if (clean === '') throw new Error('a book needs a title')
  if (clean.length > 120) throw new Error('a book title may be at most 120 characters')
  await ensureDir(root)

  const base = bookFolderOf(clean)
  // Claiming the folder IS the check: `exists → write` is two steps, and two panels creating the
  // same title between them ended up in one folder writing over each other. `mkdir` either creates
  // the directory or says it is taken, and nothing can slip in between.
  let folder = ''
  for (let n = 1; n <= 1000; n += 1) {
    const wanted = n === 1 ? base : `${base} (${n})`
    if (await createDirExclusive(join(root, wanted))) { folder = wanted; break }
  }
  // Running out of names must FAIL, not fall back to the last one: that folder belongs to another
  // book, and the write below would have overwritten it.
  if (folder === '') throw new Error(`同名书目过多，无法为《${clean}》创建新的文件夹。`)

  const book = createEmptyBook(clean)
  try {
    await writeBook(library, book, { folder })
  } catch (error) {
    // The claim is only useful if a failed create gives the name back.
    await removePath(join(root, folder), { recursive: true }).catch(() => {})
    throw error
  }
  // The absolute folder is what the caller turns into a dsh workspace, so sessions for this
  // book attach to the directory their tools will read.
  return { folder, title: clean, absolutePath: join(root, folder) }
}

/**
 * Delete one book.
 *
 * `removeFiles: false` deletes only the manuscript manifest, leaving the directory and everything
 * else in it (notes, exports, a stray draft) on disk — which is what "remove it from the shelf"
 * should mean when the writer did not ask to lose files.
 */
export async function deleteBook(library, folder, options = {}) {
  const removeFiles = options.removeFiles !== false
  const dir = bookDir(library, folder)
  if (removeFiles) { await removePath(dir, { recursive: true }); return }
  // "Remove the entry, keep my words": saves no longer mirror manuscript.md, so render it once
  // here from the current book.json before deleting the manifest. Legacy chapters/*.md and an
  // older manuscript.md are never bulk-deleted; a broken manifest leaves them as they are.
  const manifestText = await readTextFile(bookPath(library, folder))
  if (manifestText !== undefined) {
    try {
      await writeFileAtomic(join(dir, 'manuscript.md'), renderMarkdown(JSON.parse(manifestText)))
    } catch { /* keep removing the shelf entry even if manuscript.md cannot be refreshed */ }
  }
  await removePath(join(dir, 'book.json'))
  await removePath(join(dir, 'mosaic.json'))
  await removeProposalDir(library, folder)
  // The answer history goes with them: a reply about a book that is no longer in the library is
  // the same kind of orphan as a proposal nobody can act on.
  await removeAnswerDir(library, folder)
}

/**
 * Rename one book: the title inside book.json, and the folder to match.
 *
 * The folder is renamed too because the folder IS the book's address on disk and its Workspace
 * path; leaving it named after the old title makes the shelf and the sidebar disagree. A rename
 * that would collide with an existing folder keeps the new title and the old folder instead of
 * failing — a writer renaming a book should not have to resolve a filesystem conflict.
 */
export async function renameBook(library, folder, title) {
  const clean = String(title ?? '').trim()
  if (clean === '') throw new Error('a book needs a title')
  if (clean.length > 120) throw new Error('a book title may be at most 120 characters')
  const root = libraryDir(library)
  const dir = bookDir(library, folder)
  const { book, token } = await readBook(library, folder)
  const next = { ...book, title: clean }
  const wanted = bookFolderOf(clean)
  let target = wanted
  if (target !== folder) {
    // The target name is only used when it is free; taken, the book keeps its old folder.
    if (await pathExists(join(root, target))) target = folder
  }
  if (target !== folder) {
    const destination = join(root, target)
    assertInside(root, destination)
    try { await renamePath(dir, destination) } catch { target = folder }
  }
  const written = await writeBook(library, next, { expectedToken: token, folder: target })
  return {
    folder: target,
    title: clean,
    absolutePath: join(root, target),
    renamedFolder: target !== folder,
    token: written.token,
    boardToken: written.boardToken,
    savedAt: written.savedAt,
  }
}

/**
 * Proposals: the changes a model suggests, kept until the writer answers them.
 *
 * They used to exist only in the panel's memory, which meant closing the sheet, switching books or
 * restarting DSH threw away work the model had already done and the writer had possibly started
 * reading. Each proposal is one file under the book, so it survives all three, and a proposals page
 * can list what is waiting instead of showing only whatever arrived last.
 *
 * Status is a fact about the writer's answer, not about the proposal: `pending` is what the page
 * offers, and accepted/rejected are kept so the list can say what happened rather than silently
 * losing the row.
 */
const PROPOSAL_DIR = 'proposals'

/** Filesystem-safe id: the route generates uuids, but a hand-edited file must not escape the dir. */
function proposalPath(library, folder, id) {
  const dir = join(bookDir(library, folder), PROPOSAL_DIR)
  if (typeof id !== 'string' || !/^[0-9A-Za-z._-]+$/.test(id) || id === '.' || id === '..') {
    throw new Error('invalid proposal id')
  }
  const target = join(dir, `${id}.json`)
  assertInside(dir, target)
  return { dir, target }
}

export async function writeProposal(library, folder, proposal) {
  if (proposal === null || typeof proposal !== 'object' || typeof proposal.id !== 'string') {
    throw new Error('a proposal needs an id')
  }
  const { dir, target } = proposalPath(library, folder, proposal.id)
  await ensureDir(dir)
  const record = {
    id: proposal.id,
    // When it was proposed, so the list can order by arrival rather than by filename.
    at: Number.isFinite(proposal.at) ? proposal.at : Date.now(),
    // Which page asked for it: 'check' read a chapter, 'relate' read the cards, 'chat' came out of
    // a conversation. The page shows this because the three deserve different scrutiny.
    source: str(proposal.source) || 'check',
    sourceChapterId: proposal.sourceChapterId ?? null,
    status: ['pending', 'accepted', 'rejected'].includes(proposal.status) ? proposal.status : 'pending',
    evidence: arr(proposal.evidence).map(str).filter((s) => s !== ''),
    changes: arr(proposal.changes),
  }
  await writeFileAtomic(target, JSON.stringify(record, null, 2))
  return record
}

export async function readProposal(library, folder, id) {
  let file
  try { ({ target: file } = proposalPath(library, folder, id)) } catch { return null }
  try { return JSON.parse(await readTextFile(file)) }
  catch (error) { if (error?.code === 'ENOENT') return null; return null }
}

/** Every stored proposal, newest first. A malformed file is skipped, not fatal. */
export async function listProposals(library, folder) {
  const dir = join(bookDir(library, folder), PROPOSAL_DIR)
  const entries = await listDir(dir) ?? []
  // The files are independent: one round of reads instead of one per file (a book can hold 200).
  const rows = (await Promise.all((entries)
    .filter((entry) => (typeof entry.isFile === 'function' ? entry.isFile() : !entry.isDirectory()) && entry.name.endsWith('.json'))
    .map(async (entry) => {
      try {
        const record = JSON.parse(await readTextFile(join(dir, entry.name)))
        return record !== null && typeof record === 'object' && typeof record.id === 'string' ? record : undefined
      } catch { return undefined /* a half-written or hand-broken file is not a proposal */ }
    }))).filter((record) => record !== undefined)
  rows.sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0))
  return rows
}

/** Mark one proposal answered. Returns the stored record, or null when it is not there. */
export async function setProposalStatus(library, folder, options = {}) {
  const { id, status } = options
  const record = await readProposal(library, folder, id)
  if (record === null) return null
  return writeProposal(library, folder, { ...record, status })
}

export async function deleteProposal(library, folder, id) {
  let file
  try { ({ target: file } = proposalPath(library, folder, id)) } catch { return false }
  try { await removePath(file); return true } catch { return false }
}

/** Remove a proposal's whole folder, so deleting a book takes its proposals with it. */
export async function removeProposalDir(library, folder) {
  const dir = join(bookDir(library, folder), PROPOSAL_DIR)
  try { await removePath(dir, { recursive: true }) } catch { /* already gone */ }
}

/**
 * Answers the model gave, kept beside the book rather than in it.
 *
 * The panel used to hold these in memory only, so a reload dropped every one of them. They are
 * not manuscript — a reply is a remark about the text, and a writer keeps maybe one in ten — so
 * they do not belong in book.json, which is rewritten in full on every save. One file per answer
 * keeps a save cheap and a delete exact.
 *
 *   <library>/<book-folder>/answers/<id>.json
 *
 * The same one-file-per-record shape as proposals, deliberately: both are things the writer
 * accumulates and dismisses, and neither is part of the manuscript.
 */
const ANSWER_DIR = 'answers'

/** How many answers one book keeps. The oldest fall off, as the in-memory list did. */
export const ANSWER_LIMIT = 200

/** Filesystem-safe id: the route generates one, but a hand-edited file must not escape the dir. */
function answerPath(library, folder, id) {
  const dir = join(bookDir(library, folder), ANSWER_DIR)
  // The id becomes a filename, so the pattern is an allow-list and the two directory names are
  // refused by name. A leading dot is refused too: `.tmp-<uuid>` is what writeFileAtomic writes
  // beside its target, and an id that looked like one could be read as a leftover half-write.
  if (typeof id !== 'string' || !/^[0-9A-Za-z][0-9A-Za-z._-]*$/.test(id) || id === '.' || id === '..') {
    throw new Error('invalid answer id')
  }
  const target = join(dir, `${id}.json`)
  assertInside(dir, target)
  return { dir, target }
}

/** One answer, normalised to the shape the log renders. */
function answerRecord(entry) {
  // An id names the file, so it is generated here when the caller has none. Every writer of an
  // answer gets a stable, collision-free name without having to know how one is built; a caller
  // that supplies its own (a re-save of the same record) keeps it.
  const id = str(entry?.id) || randomUUID()
  return {
    id,
    at: Number.isFinite(entry?.at) ? entry.at : Date.now(),
    // What the writer asked. Kept verbatim: it is the only thing that says what the reply is
    // about once the chapter has moved on.
    question: str(entry?.question),
    reply: str(entry?.reply),
    // Which chapter it was asked in, so an answer about a scene can be found from that scene.
    // null rather than '' — "no chapter" and "an empty chapter id" are different facts.
    chapterId: typeof entry?.chapterId === 'string' && entry.chapterId !== '' ? entry.chapterId : null,
  }
}

/**
 * Store one answer. Returns the record as written.
 *
 * Nothing is pruned here: the caller decides when to trim, because a route that saves one answer
 * should not also have to know the limit.
 */
export async function writeAnswer(library, folder, entry) {
  const record = answerRecord(entry)
  const { dir, target } = answerPath(library, folder, record.id)
  await ensureDir(dir)
  await writeFileAtomic(target, JSON.stringify(record, null, 2))
  return record
}

/**
 * Every answer the book has, newest first.
 *
 * `limit` is applied after sorting, so the caller gets the newest N rather than the first N files
 * the directory happened to yield.
 */
export async function listAnswers(library, folder, limit) {
  const dir = join(bookDir(library, folder), ANSWER_DIR)
  const entries = await listDir(dir) ?? []
  // One round of reads, like `listProposals`: the files do not depend on each other, and the log
  // can hold hundreds of them.
  const rows = (await Promise.all(entries
    .filter((entry) => (typeof entry.isFile === 'function' ? entry.isFile() : !entry.isDirectory()) && entry.name.endsWith('.json'))
    .map(async (entry) => {
      try {
        const record = JSON.parse(await readTextFile(join(dir, entry.name)))
        // A half-written or hand-broken file is not an answer; it is skipped rather than thrown,
        // so one bad file cannot make the whole history unreadable.
        return record !== null && typeof record === 'object'
          && typeof record.id === 'string' && typeof record.reply === 'string' ? record : undefined
      } catch { return undefined /* unreadable entry */ }
    }))).filter((record) => record !== undefined)
  rows.sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0))
  return Number.isInteger(limit) && limit > 0 ? rows.slice(0, limit) : rows
}

/** Drop one answer. Returns whether a file was removed. */
export async function deleteAnswer(library, folder, id) {
  let file
  try { ({ target: file } = answerPath(library, folder, id)) } catch { return false }
  try { await removePath(file); return true } catch { return false }
}

/**
 * Keep only the newest `limit` answers.
 *
 * A writer who never opens the log would otherwise accumulate one file per question forever.
 * Returns how many were removed.
 */
export async function trimAnswers(library, folder, limit = ANSWER_LIMIT) {
  const rows = await listAnswers(library, folder)
  const doomed = rows.slice(Math.max(0, limit))
  let removed = 0
  for (const row of doomed) {
    if (await deleteAnswer(library, folder, row.id)) removed += 1
  }
  return removed
}

/** Remove a book's whole answer folder, so deleting a book takes its history with it. */
export async function removeAnswerDir(library, folder) {
  const dir = join(bookDir(library, folder), ANSWER_DIR)
  try { await removePath(dir, { recursive: true }) } catch { /* already gone */ }
}
