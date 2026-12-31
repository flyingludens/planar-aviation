import { expect, test } from 'nsh/test'
import { join } from 'path'
import { randomUUID } from 'crypto'
import {
  createBook, deleteBook, listBooks, readBook, readBookOnOpen, readSnapshot, renderMarkdown, writeBook, writeSnapshot,
} from './store.js'
import { saveBook, createSnapshot, createBook as createLibraryBook } from './library.js'
import { changeLibrary } from './model-settings.js'
import { resetRuntimeSettingsPath, setRuntimeSettingsPath } from './runtime.js'
import { createEventLog } from './events.js'
import {
  ensureDir, listDir, pathExists, readTextFile, removePath, sizeOf, writeFileAtomic, writeTextFile,
} from './io.js'

test('普通保存只写 book.json，不生成也不覆盖 Markdown 镜像，createBook 不预建 chapters 目录', async () => {
  const root = join('/tmp', `nsh-no-mirror-${randomUUID()}`)
  const library = join(root, 'library')
  try {
    const created = await createBook(library, '无镜像书')
    expect(await pathExists(join(created.absolutePath, 'chapters'))).toBe(false)

    const marker = join(created.absolutePath, 'manuscript.md')
    const legacyChapter = join(created.absolutePath, 'chapters', '001-手写保留.md')
    await ensureDir(join(created.absolutePath, 'chapters'))
    await writeTextFile(marker, '手写底稿标记：一个字也不许动')
    await writeTextFile(legacyChapter, '旧章节镜像残留')

    const first = await readBook(library, created.folder)
    const w1 = await writeBook(
      library,
      { ...first.book, nodes: [{ title: '第一章', level: 'chapter', text: '第一版正文' }] },
      { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken },
    )
    const w2 = await writeBook(
      library,
      { ...w1.book, nodes: [{ title: '第一章', level: 'chapter', text: '第二版正文' }] },
      { expectedToken: w1.token, folder: created.folder, expectedBoardToken: w1.boardToken },
    )
    expect(w2.token !== w1.token).toBe(true)
    expect('mdPath' in w2).toBe(false)
    expect('manuscriptPath' in w2).toBe(false)
    expect(await readTextFile(marker)).toBe('手写底稿标记：一个字也不许动')
    expect(await readTextFile(legacyChapter)).toBe('旧章节镜像残留')
    const stored = JSON.parse(String(await readTextFile(join(created.absolutePath, 'book.json'))))
    expect(renderMarkdown(stored)).toContain('第二版正文')
    const chapterFiles = (await listDir(join(created.absolutePath, 'chapters'))) ?? []
    expect(chapterFiles.map((entry: any) => entry.name)).toEqual(['001-手写保留.md'])
  } finally {
    await removePath(root, { recursive: true, force: true })
  }
})

test('全新书普通保存不产生 manuscript.md，但 removeFiles:false 移除时当场现算写一次', async () => {
  const root = join('/tmp', `nsh-remove-keep-${randomUUID()}`)
  const library = join(root, 'library')
  try {
    const created = await createBook(library, '保留纯文本书')
    const first = await readBook(library, created.folder)
    await writeBook(
      library,
      { ...first.book, nodes: [{ title: '正文章', level: 'chapter', text: '留给用户的纯文本底稿' }] },
      { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken },
    )
    const mdFile = join(created.absolutePath, 'manuscript.md')
    expect(await pathExists(mdFile)).toBe(false)

    await deleteBook(library, created.folder, { removeFiles: false })
    expect(await pathExists(join(created.absolutePath, 'book.json'))).toBe(false)
    expect(await pathExists(join(created.absolutePath, 'mosaic.json'))).toBe(false)
    expect(String(await readTextFile(mdFile))).toContain('留给用户的纯文本底稿')
  } finally {
    await removePath(root, { recursive: true, force: true })
  }
})

test('快照最多保留最新 20 个：连写 23 个后只剩 20 个且最新一份可读回', async () => {
  const root = join('/tmp', `nsh-snapshot-cap-${randomUUID()}`)
  const library = join(root, 'library')
  try {
    const created = await createBook(library, '快照上限书')
    const folder = created.folder
    let lastId = ''
    for (let i = 1; i <= 23; i += 1) {
      const snap = await writeSnapshot(library, { title: '快照上限书', nodes: [{ title: `第${i}章`, level: 'chapter', text: `内容${i}` }] }, { label: `第${i}版`, folder })
      lastId = snap.id
    }
    const entries = (await listDir(join(created.absolutePath, 'snapshots'))) ?? []
    const jsonFiles = entries.filter((entry: any) => entry.name.endsWith('.json'))
    expect(jsonFiles.length).toBe(20)
    const latest = await readSnapshot(library, lastId, folder)
    expect(latest?.label).toBe('第23版')
    expect(latest?.nodes?.[0]?.title).toBe('第23章')
    const ordered = await listSnapshotsViaDir(join(created.absolutePath, 'snapshots'))
    const oldestRemaining = await readSnapshot(library, ordered[ordered.length - 1].id, folder)
    expect(oldestRemaining?.label).toBe('第4版')
  } finally {
    await removePath(root, { recursive: true, force: true })
  }
})

async function listSnapshotsViaDir(dir: string): Promise<Array<{ id: string, at: number }>> {
  const entries = (await listDir(dir)) ?? []
  const rows: Array<{ id: string, at: number }> = []
  for (const entry of entries) {
    if (!entry.name.endsWith('.json')) continue
    const parsed = JSON.parse(String(await readTextFile(join(dir, entry.name))))
    rows.push({ id: parsed.id, at: parsed.at })
  }
  rows.sort((a, b) => b.at - a.at)
  return rows
}

test('事件日志串行追加写：连写 50 条逐行可解析；超 256KB 的旧文件下次写入即压缩保留最新 400 行', async () => {
  const root = join('/tmp', `nsh-events-append-${randomUUID()}`)
  const file = join(root, 'nested', 'events.jsonl')
  try {
    const log = createEventLog(file)
    for (let i = 1; i <= 50; i += 1) await log.record({ seq: i, tag: '逐行追加' })
    const raw = String(await readTextFile(file))
    const lines = raw.trimEnd().split('\n')
    expect(lines.length).toBe(50)
    const parsed = lines.map((line) => JSON.parse(line))
    expect(parsed[0].seq).toBe(1)
    expect(parsed[49].seq).toBe(50)
    expect((await log.read(200)).length).toBe(50)

    // Pre-existing file over 256 KB (as if written by an older process): a fresh instance must
    // still compact on the real file size, keeping the newest 400 lines including the new one.
    const bigLines: string[] = []
    for (let i = 1; i <= 520; i += 1) {
      bigLines.push(JSON.stringify({ seq: i, pad: '长'.repeat(300) }))
    }
    await writeTextFile(file, bigLines.join('\n') + '\n')
    const sizeBefore = Number(await sizeOf(file))
    expect(sizeBefore).toBeGreaterThan(256 * 1024)
    const reopened = createEventLog(file)
    await reopened.record({ seq: 9999, tag: '触发压缩' })
    const afterLines = String(await readTextFile(file)).trimEnd().split('\n')
    expect(afterLines.length).toBe(400)
    expect(JSON.parse(afterLines[399]).seq).toBe(9999)
    expect(JSON.parse(afterLines[0]).seq).toBe(122)
    expect(Number(await sizeOf(file))).toBeLessThan(sizeBefore)
  } finally {
    await removePath(root, { recursive: true, force: true })
  }
})

test('library.saveBook 未传 notes 字段时保留磁盘 notes.json 原有随笔', async () => {
  const root = join('/tmp', `nsh-save-notes-${randomUUID()}`)
  const library = join(root, 'library')
  setRuntimeSettingsPath(join(root, 'settings.json'))
  try {
    await ensureDir(library)
    await changeLibrary({ path: library })
    const created = await createLibraryBook({ title: '随笔保护书' })
    const folder = created.folder
    const loaded = await readBook(library, folder)
    const note = { id: 'note-keep-1', text: '不能丢的随笔', at: 12345 }
    await writeFileAtomic(join(created.absolutePath, 'notes.json'), JSON.stringify({ schemaVersion: 1, notes: [note] }, null, 2))

    const rawBook: Record<string, any> = { ...loaded.book, title: '不带 notes 保存' }
    delete rawBook.notes
    const saved = await saveBook({ book: rawBook, token: loaded.token, boardToken: loaded.boardToken, bookFolder: folder })
    expect(saved.book.notes.map((n: any) => n.text)).toEqual(['不能丢的随笔'])
    const storedNotes = JSON.parse(String(await readTextFile(join(created.absolutePath, 'notes.json'))))
    expect(storedNotes.notes.map((n: any) => n.text)).toEqual(['不能丢的随笔'])

    // 显式传 notes: [] 仍是清空随笔的正常语义。
    const cleared = await saveBook({ book: { ...saved.book, notes: [] }, token: saved.token, boardToken: saved.boardToken, bookFolder: folder })
    expect(cleared.book.notes).toEqual([])
  } finally {
    resetRuntimeSettingsPath()
    await removePath(root, { recursive: true, force: true })
  }
})

test('listBooks 补 id 只在内存规范化返回不写盘；readBook 打开时完成补 id 与内嵌 notes/mosaic 迁移', async () => {
  const root = join('/tmp', `nsh-list-pure-${randomUUID()}`)
  const library = join(root, 'library')
  try {
    const dir = join(library, '老书')
    await ensureDir(dir)
    const legacy = {
      title: '老书标题',
      nodes: [{ id: 'n1', title: '旧章', level: 'chapter', text: '旧正文', children: [] }],
      notes: [{ id: 'ln1', text: '内嵌随笔', at: 7 }],
      mosaic: { entities: [{ id: 'e1', kind: 'character', name: '旧人物' }], edges: [] },
    }
    await writeFileAtomic(join(dir, 'book.json'), JSON.stringify(legacy, null, 2))

    const rows = await listBooks(library)
    expect(rows.length).toBe(1)
    expect(String(rows[0].id).length > 0).toBe(true)
    // listBooks 不改写 book.json（原文未补 id，字段原样保留）。
    const rawAfterList = String(await readTextFile(join(dir, 'book.json')))
    expect('id' in JSON.parse(rawAfterList)).toBe(false)
    expect(await pathExists(join(dir, 'notes.json'))).toBe(false)
    expect(await pathExists(join(dir, 'mosaic.json'))).toBe(false)

    // 纯读 readBook：内存里能读到旧内嵌随笔与画板，但绝不往磁盘写迁移文件、不改写 book.json。
    const pureRead = await readBook(library, '老书')
    expect(pureRead.book.notes.map((n: any) => n.text)).toEqual(['内嵌随笔'])
    expect(pureRead.book.mosaic.entities.map((row: any) => row.name)).toEqual(['旧人物'])
    expect(String(await readTextFile(join(dir, 'book.json')))).toBe(rawAfterList)
    expect(await pathExists(join(dir, 'notes.json'))).toBe(false)
    expect(await pathExists(join(dir, 'mosaic.json'))).toBe(false)

    // 打开书时（readBookOnOpen）才做一次性迁移写盘并落盘 id。
    const opened = await readBookOnOpen(library, '老书')
    expect(opened.book.notes.map((n: any) => n.text)).toEqual(['内嵌随笔'])
    expect(opened.book.mosaic.entities.map((row: any) => row.name)).toEqual(['旧人物'])
    const persisted = JSON.parse(String(await readTextFile(join(dir, 'book.json'))))
    expect(persisted.id).toBe(opened.book.id)
    expect(persisted.mosaic).toBe(undefined)
    expect(await pathExists(join(dir, 'notes.json'))).toBe(true)
    expect(await pathExists(join(dir, 'mosaic.json'))).toBe(true)

    const reopened = await readBook(library, '老书')
    expect(reopened.book.id).toBe(opened.book.id)
  } finally {
    await removePath(root, { recursive: true, force: true })
  }
})

test('createSnapshot 走 library 包装同样受 20 个上限约束', async () => {
  const root = join('/tmp', `nsh-lib-snap-cap-${randomUUID()}`)
  setRuntimeSettingsPath(join(root, 'settings.json'))
  try {
    const library = join(root, 'library')
    await changeLibrary({ path: library })
    const created = await createLibraryBook({ title: '库快照书' })
    for (let i = 0; i < 22; i += 1) await createSnapshot({ bookFolder: created.folder, label: `s${i}` })
    const files = (await listDir(join(created.absolutePath, 'snapshots'))) ?? []
    expect(files.filter((entry: any) => entry.name.endsWith('.json')).length).toBe(20)
  } finally {
    resetRuntimeSettingsPath()
    await removePath(root, { recursive: true, force: true })
  }
})