/**
 * Bookshelf, directories, book read/write, snapshots, and answers — domain functions over `store.js`.
 */
import { basename, dirname, isAbsolute, join, relative, resolve } from 'path'
import { homedir } from 'os'
import {
  ANSWER_LIMIT,
  bookDir,
  createBook as createBookOnDisk,
  currentToken,
  readBookOnOpen,
  deleteAnswer as deleteAnswerOnDisk,
  deleteBook as deleteBookOnDisk,
  listAllBooks,
  listAnswers as listAnswersOnDisk,
  readBook,
  readSnapshot,
  renameBook as renameBookOnDisk,
  renderMarkdown,
  trimAnswers,
  writeAnswer,
  writeBook,
  writeSnapshot,
} from './store.js'
import {
  copyDirContents, createDirExclusive, isDirectory, listDir, modifiedTime, pathExists, readTextFile, removePath, sizeOf, writeFileAtomic,
} from './io.js'
import { patchSettings } from './settings.js'
import { createEmptyBook, normalizeBook } from './model.js'
import { currentLibrary, failError, record, settingsFile } from './runtime.js'

export async function listShelf() {
  const library = await currentLibrary()
  return { books: await listAllBooks(library), library }
}

export async function getManuscript({ bookFolder }) {
  const library = await currentLibrary()
  const startedAt = Date.now()
  const { book } = await readBook(library, bookFolder)
  const markdown = renderMarkdown(book)
  await record({ type: 'manuscript', folder: bookFolder, ok: true, ms: Date.now() - startedAt })
  return { markdown }
}

export async function exportMarkdown({ dir, name, text }) {
  const raw = String(dir ?? '').trim()
  const target = raw === '' ? homedir() : raw
  const file = String(name ?? '').trim()
  if (!isAbsolute(target)) throw failError('导出位置要写绝对路径。')
  if (file === '' || file === '.' || file === '..' || basename(file) !== file) throw failError('文件名不能带路径。')
  if (typeof text !== 'string') throw failError('没有要写的内容。')
  if (!await pathExists(target)) throw failError('导出位置不存在。')
  const full = join(target, file)
  try {
    await writeFileAtomic(full, text)
  } catch (failure) {
    throw failError(`写不了这个文件：${String(failure?.message ?? failure)}`)
  }
  return { path: full }
}

export async function browseDirectory({ path }) {
  const target = String(path ?? '').trim()
  const at = target === '' ? homedir() : target
  if (!isAbsolute(at)) throw failError('目录要写绝对路径。')
  if (!await pathExists(at)) throw failError('目录不存在。')
  const entries = await listDir(at)
  if (entries === undefined) throw failError('读不了这个目录。')
  const visible = entries.filter((entry) => !entry.name.startsWith('.'))
  const nodes = await Promise.all(visible.map(async (entry) => {
    const id = join(at, entry.name)
    const kind = entry.isDirectory() ? 'directory' : 'file'
    return {
      id,
      name: entry.name,
      kind,
      parentId: at,
      size: kind === 'file' ? await sizeOf(id) : undefined,
      modified: await modifiedTime(id),
    }
  }))
  nodes.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'directory' ? -1 : 1))
  return { path: at, parent: dirname(at), nodes }
}

async function placesFrom(home, probe) {
  const candidates = [
    { key: 'home', path: home },
    { key: 'desktop', path: join(home, 'Desktop') },
    { key: 'documents', path: join(home, 'Documents') },
    { key: 'downloads', path: join(home, 'Downloads') },
    { key: 'pictures', path: join(home, 'Pictures') },
    { key: 'movies', path: join(home, 'Movies') },
    { key: 'music', path: join(home, 'Music') },
    { key: 'applications', path: '/Applications' },
    { key: 'root', path: '/' },
  ]
  const places = []
  for (const candidate of candidates) {
    let present
    try {
      present = await probe(candidate.path)
    } catch {
      continue
    }
    if (!present) continue
    places.push({
      key: candidate.key,
      name: candidate.path,
      path: candidate.path,
      group: candidate.key === 'applications' || candidate.key === 'root' ? 'machine' : 'places',
    })
  }
  return places
}

export async function listPlaces() {
  const home = homedir()
  return { home, places: await placesFrom(home, pathExists) }
}

export async function createFolder({ path, name }) {
  const parent = String(path ?? '').trim()
  const folder = String(name ?? '').trim()
  if (parent === '' || !isAbsolute(parent)) throw failError('目录要写绝对路径。')
  if (folder === '') throw failError('文件夹名不能为空。')
  if (folder.includes('/') || folder.includes('\\') || folder === '.' || folder === '..') {
    throw failError('文件夹名不能带路径分隔符。')
  }
  if (!await pathExists(parent)) throw failError('目录不存在。')
  const created = await createDirExclusive(join(parent, folder))
  if (created === false) throw failError('这个文件夹已经存在。')
  return { path: join(parent, folder) }
}

export async function readFileText({ path, maxBytes }) {
  const target = String(path ?? '').trim()
  if (target === '' || !isAbsolute(target)) throw failError('文件要写绝对路径。')
  const ceiling = 4 * 1024 * 1024
  const limit = Number.isFinite(maxBytes) && maxBytes > 0 ? Math.min(maxBytes, ceiling) : ceiling
  const size = await sizeOf(target)
  if (size === undefined) throw failError('读不了这个文件。')
  if (size > limit) throw failError('文件太大，读不了。')
  const text = await readTextFile(target)
  if (text === undefined) throw failError('读不了这个文件。')
  return { text, name: basename(target) }
}

export async function openDirectory({ path }) {
  const target = String(path ?? '').trim()
  if (target === '' || !isAbsolute(target)) throw failError('目录要写绝对路径。')
  if (!await pathExists(target)) throw failError('目录不存在。')
  const file = settingsFile()
  const commit = async (library) => {
    await patchSettings(file, () => ({ library }))
    return listAllBooks(library)
  }
  if (await pathExists(join(target, 'book.json'))) {
    const library = dirname(target)
    const folder = basename(target)
    const opened = await readBook(library, folder)
    return {
      kind: 'book', library, bookFolder: folder,
      book: opened.book, token: opened.token, savedAt: opened.savedAt,
      books: await commit(library),
    }
  }
  const existing = await listAllBooks(target)
  if (existing.length > 0) {
    return { kind: 'library', library: target, books: await commit(target) }
  }
  const entries = await listDir(target) ?? []
  if (entries.length > 0) throw failError('这个目录不是书库，也不是空目录。')
  const title = basename(target)
  if (title === '' || title === '.' || title === '..') throw failError('不能把根目录当作一本书。')
  const book = createEmptyBook(title)
  const written = await writeBook(dirname(target), book, { folder: title })
  await record({ type: 'book.create', folder: title, title })
  const library = dirname(target)
  return {
    kind: 'book', library, bookFolder: title,
    book: written.book, token: written.token, books: await commit(library),
  }
}

export async function createBook({ title }) {
  const library = await currentLibrary()
  const created = await createBookOnDisk(library, title)
  await record({ type: 'book.create', folder: created.folder, title: created.title })
  return { ...created, books: await listAllBooks(library), library }
}

export async function deleteBook({ bookFolder, removeFiles }) {
  const library = await currentLibrary()
  if (removeFiles !== undefined && typeof removeFiles !== 'boolean') {
    throw failError('removeFiles 必须是布尔值 true 或 false。')
  }
  await deleteBookOnDisk(library, bookFolder, { removeFiles: removeFiles === true })
  await record({ type: 'book.delete', folder: bookFolder })
  return { books: await listAllBooks(library), library }
}

export async function renameBook({ bookFolder, title }) {
  const library = await currentLibrary()
  const renamed = await renameBookOnDisk(library, bookFolder, title)
  await record({ type: 'book.rename', folder: renamed.folder, title })
  return { ...renamed, books: await listAllBooks(library), library }
}

/**
 * 把一本书的整个磁盘文件夹复制到 destDir 下（另存为副本）。
 * 目标同名时通过 createDirExclusive 原子占位自动取 <原名>-副本、-副本2，绝不覆盖已有目录；
 * 复制中途失败只清理本次刚创建的目标目录，不留半成品。
 */
export async function saveBookFolderAs({ bookFolder, destDir }) {
  const library = await currentLibrary()
  const rawBook = String(bookFolder ?? '').trim()
  const rawDest = String(destDir ?? '').trim()
  if (rawBook === '' || basename(rawBook) !== rawBook) throw failError('找不到当前书的文件夹。')
  if (rawDest === '' || !isAbsolute(rawDest)) throw failError('另存位置要写绝对路径。')
  const sourceAbs = resolve(library, rawBook)
  if (!await isDirectory(sourceAbs)) throw failError('当前书的文件夹在磁盘上不存在，请先保存后再试。')
  const destAbs = resolve(rawDest)
  if (!await isDirectory(destAbs)) throw failError('所选位置不存在。')
  const relInside = relative(sourceAbs, destAbs)
  if (relInside === '' || (!relInside.startsWith('..') && !isAbsolute(relInside))) {
    throw failError('不能把整本书保存到它自己的文件夹里面，请另选一个位置。')
  }
  const baseName = basename(sourceAbs)
  let targetAbs = ''
  let claimed = false
  for (let n = 0; n < 1000 && !claimed; n += 1) {
    const candidateName = n === 0 ? baseName : `${baseName}-副本${n > 1 ? n : ''}`
    targetAbs = join(destAbs, candidateName)
    claimed = await createDirExclusive(targetAbs)
  }
  if (!claimed) throw failError('目标位置同名文件夹太多，请换一个位置。')
  try {
    await copyDirContents(sourceAbs, targetAbs)
  } catch (failure) {
    try { await removePath(targetAbs, { recursive: true, force: true }) } catch { /* 保留原始报错 */ }
    throw failError(`写不了另存的文件夹：${String(failure?.message ?? failure)}`)
  }
  await record({ type: 'book.saveAs', folder: bookFolder })
  return { path: targetAbs, folderName: basename(targetAbs) }
}

/** 轻量读取磁盘当前 book.json 的字节哈希，供窗口聚焦时无感判断外部是否改过文件（不触发迁移写盘）。 */
export async function peekBookToken({ bookFolder }) {
  const library = await currentLibrary()
  const exists = await pathExists(join(bookDir(library, bookFolder), 'book.json'))
  return { token: await currentToken(library, bookFolder), exists }
}

export async function loadBook({ bookFolder }) {
  const library = await currentLibrary()
  // 只有打开/重新载入编辑器时才执行一次性历史迁移写盘；后台 getManuscript/createSnapshot 等纯读不写盘。
  const r = await readBookOnOpen(library, bookFolder)
  return {
    book: r.book, existed: r.existed, recovered: r.recovered,
    token: r.token, boardToken: r.boardToken, savedAt: r.savedAt,
  }
}

export async function saveBook({ book, token, boardToken, bookFolder }) {
  const library = await currentLibrary()
  if (book === null || typeof book !== 'object' || Array.isArray(book)
    || (!Array.isArray(book.nodes) && !Array.isArray(book.chapters))) {
    throw failError('save requires a book object with a nodes array')
  }
  const startedAt = Date.now()
  // Pass the caller's raw book (not normalizeBook(book)): normalizing fills notes: [] when notes
  // was omitted, which defeats writeBook's guard that preserves notes.json in that case.
  const written = await writeBook(library, book, { expectedToken: token, folder: bookFolder, expectedBoardToken: boardToken })
  await record({ type: 'save', folder: bookFolder, title: book.title, ok: true, ms: Date.now() - startedAt })
  return { ...written }
}

export async function createSnapshot({ bookFolder, label }) {
  const library = await currentLibrary()
  const { book } = await readBook(library, bookFolder)
  const note = typeof label === 'string' ? label.trim() : ''
  const snapshot = await writeSnapshot(library, book, { label: note, folder: bookFolder })
  await record({ type: 'snapshot', folder: bookFolder, id: snapshot.id })
  return { ...snapshot }
}

export async function restoreSnapshot({ bookFolder, id }) {
  const library = await currentLibrary()
  const snapshot = await readSnapshot(library, id, bookFolder)
  if (snapshot === null) throw failError('这份快照不在了。')
  if (typeof snapshot !== 'object' || Array.isArray(snapshot)
    || (!Array.isArray(snapshot.nodes) && !Array.isArray(snapshot.chapters))) {
    throw failError('这份快照已损坏，缺了 nodes，无法回滚。')
  }
  const { book, token } = await readBook(library, bookFolder)
  await writeSnapshot(library, book, { label: '回滚前自动备份', folder: bookFolder })
  const next = normalizeBook({ ...book, nodes: snapshot.nodes, chapters: snapshot.chapters })
  const written = await writeBook(library, next, { expectedToken: token, folder: bookFolder })
  await record({ type: 'restore', folder: bookFolder, id })
  return { book: written.book, token: written.token, savedAt: written.savedAt }
}

/**
 * Snapshot list from `<book>/snapshots/*.json`.
 *
 * `readBook` does not load this folder into `book.snapshots`, so a panel that reads only
 * `book.snapshots` always sees an empty history. Files that fail to parse or lack `id` are
 * skipped rather than failing the whole list.
 */
export async function listSnapshots({ bookFolder }) {
  const library = await currentLibrary()
  const dir = join(bookDir(library, bookFolder), 'snapshots')
  const entries = (await listDir(dir)) ?? []
  const rows = (await Promise.all(entries
    .filter((entry) => (typeof entry.isFile === 'function' ? entry.isFile() : !entry.isDirectory())
      && entry.name.endsWith('.json'))
    .map(async (entry) => {
      try {
        const item = JSON.parse(await readTextFile(join(dir, entry.name)))
        if (item === null || typeof item !== 'object' || typeof item.id !== 'string' || item.id === '') return undefined
        return { id: item.id, at: Number.isFinite(item.at) ? item.at : 0, label: typeof item.label === 'string' ? item.label : '' }
      } catch { return undefined }
    }))).filter((item) => item !== undefined)
  rows.sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0) || String(b.id).localeCompare(String(a.id)))
  return { snapshots: rows }
}

export async function listAnswers({ bookFolder, limit }) {
  const library = await currentLibrary()
  return { answers: await listAnswersOnDisk(library, bookFolder, limit) }
}

export async function saveAnswer({ bookFolder, answer }) {
  const library = await currentLibrary()
  if (answer === null || typeof answer !== 'object') throw failError('answer.save 需要一条应答。')
  if (answer.id !== undefined && (typeof answer.id !== 'string' || !/^[0-9A-Za-z][0-9A-Za-z._-]*$/.test(answer.id))) {
    throw failError('answer.save 的 id 不合法。')
  }
  const saved = await writeAnswer(library, bookFolder, answer)
  await trimAnswers(library, bookFolder, ANSWER_LIMIT)
  return { answer: saved }
}

export async function removeAnswer({ bookFolder, id }) {
  const library = await currentLibrary()
  if (typeof id !== 'string' || id === '') throw failError('answer.delete needs an id')
  const removed = await deleteAnswerOnDisk(library, bookFolder, id)
  return { removed }
}
