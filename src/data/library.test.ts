import { expect, test } from 'nsh/test'
import { join } from 'path'
import { randomUUID } from 'crypto'
import {
  createBook, deleteBook, exportMarkdown, listShelf, loadBook, saveBook,
} from './library.js'
import { changeLibrary } from './model-settings.js'
import { savePromptCopy, resetPromptCopy, saveContextOverride } from './context-copies.js'
import { appConfig, resetRuntimeSettingsPath, setRuntimeSettingsPath } from './runtime.js'
import { promptFor } from './prompts.js'
import { ensureDir, pathExists, readTextFile, removePath } from './io.js'

test('领域函数直调：书库读写冲突、导出校验、两档删书与提示词副本', async () => {
  const root = join('/tmp', `nsh-library-test-${randomUUID()}`)
  const libDir = join(root, 'library')
  setRuntimeSettingsPath(join(root, 'settings.json'))
  try {
    await ensureDir(libDir)
    const changed = await changeLibrary({ path: libDir })
    expect(changed.library).toBe(libDir)

    const createdA = await createBook({ title: '保留文件书' })
    const createdB = await createBook({ title: '彻底删除书' })
    const shelf = await listShelf()
    expect(shelf.library).toBe(libDir)
    expect(shelf.books.length).toBe(2)

    const loaded = await loadBook({ bookFolder: createdA.folder })
    expect(loaded.book.title).toBe('保留文件书')
    const saved = await saveBook({
      book: { ...loaded.book, title: '改名后的书' },
      token: loaded.token,
      boardToken: loaded.boardToken,
      bookFolder: createdA.folder,
    })
    expect(saved.token !== loaded.token).toBe(true)
    const reloaded = await loadBook({ bookFolder: createdA.folder })
    expect(reloaded.book.title).toBe('改名后的书')
    expect(await readTextFile(join(createdA.absolutePath, 'book.json'))).toContain('改名后的书')
    expect(await readTextFile(join(createdA.absolutePath, 'manuscript.md'))).toBe(undefined)

    let staleCaught: any = null
    try {
      await saveBook({
        book: { ...loaded.book, title: '旧 token 覆盖' },
        token: loaded.token,
        boardToken: loaded.boardToken,
        bookFolder: createdA.folder,
      })
    } catch (error) {
      staleCaught = error
    }
    expect(staleCaught !== null).toBe(true)
    expect(staleCaught?.code).toBe('STALE_BOOK')
    expect((await loadBook({ bookFolder: createdA.folder })).book.title).toBe('改名后的书')

    let shapeCaught: any = null
    try {
      await saveBook({ book: {}, token: reloaded.token, bookFolder: createdA.folder, boardToken: loaded.boardToken })
    } catch (error) {
      shapeCaught = error
    }
    expect(shapeCaught !== null).toBe(true)
    expect(shapeCaught?.message).toBe('save requires a book object with a nodes array')

    let relDirCaught: any = null
    try {
      await exportMarkdown({ dir: 'relative/dir', name: 'a.md', text: 'x' })
    } catch (error) {
      relDirCaught = error
    }
    expect(relDirCaught !== null).toBe(true)
    expect(relDirCaught?.message).toBe('导出位置要写绝对路径。')

    let badNameCaught: any = null
    try {
      await exportMarkdown({ dir: root, name: '../x.md', text: 'x' })
    } catch (error) {
      badNameCaught = error
    }
    expect(badNameCaught !== null).toBe(true)
    expect(badNameCaught?.message).toBe('文件名不能带路径。')

    const exported = await exportMarkdown({ dir: root, name: '导出.md', text: '# 导出内容\n' })
    expect(exported.path).toBe(join(root, '导出.md'))
    expect(await readTextFile(exported.path)).toBe('# 导出内容\n')

    await deleteBook({ bookFolder: createdA.folder, removeFiles: false })
    expect(await pathExists(createdA.absolutePath)).toBe(true)
    expect(await pathExists(join(createdA.absolutePath, 'book.json'))).toBe(false)
    expect(await pathExists(join(createdA.absolutePath, 'mosaic.json'))).toBe(false)
    expect(await readTextFile(join(createdA.absolutePath, 'manuscript.md'))).toContain('改名后的书')
    expect((await listShelf()).books.map((row: any) => row.folder)).toEqual([createdB.folder])

    await deleteBook({ bookFolder: createdB.folder, removeFiles: true })
    expect(await pathExists(createdB.absolutePath)).toBe(false)
    expect((await listShelf()).books).toEqual([])

    const promptSaved = await savePromptCopy({ key: 'review', text: '我的审阅提示词副本' })
    expect(promptSaved.prompts.find((row: any) => row.key === 'review')?.override).toBe('我的审阅提示词副本')
    expect(await promptFor('review', appConfig())).toBe('我的审阅提示词副本')
    expect(await pathExists(join(root, 'prompts.json'))).toBe(true)

    await resetPromptCopy({ key: 'review' })
    expect(await promptFor('review', appConfig()) !== '我的审阅提示词副本').toBe(true)

    let sceneCaught: any = null
    try {
      await saveContextOverride({ bookId: 'any-id', scene: 'no-such-scene', part: 'boardDigest', text: 'y' })
    } catch (error) {
      sceneCaught = error
    }
    expect(sceneCaught !== null).toBe(true)
    expect(sceneCaught?.message).toBe('未知的场景。')
  } finally {
    resetRuntimeSettingsPath()
    await removePath(root, { recursive: true, force: true })
  }
})
