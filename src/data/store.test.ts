import { expect, test } from 'nsh/test'
import { join } from 'path'
import { randomUUID } from 'crypto'
import { createBook, readBook, writeBook } from './store.js'
import { readTextFile, removePath } from './io.js'

test('文稿 token 过期时拒绝覆盖并报 STALE_BOOK，磁盘保留新内容', async () => {
  const root = join('/tmp', `nsh-store-test-${randomUUID()}`)
  const library = join(root, 'library')
  try {
    const created = await createBook(library, '守卫测试书')
    const folder = created.folder
    const first = await readBook(library, folder)

    const written = await writeBook(
      library,
      { ...first.book, title: '改过的书名' },
      { expectedToken: first.token, folder, expectedBoardToken: first.boardToken },
    )
    expect(written.token !== first.token).toBe(true)

    let caught: any = null
    try {
      await writeBook(
        library,
        { ...first.book, title: '旧窗口想写的书名' },
        { expectedToken: first.token, folder, expectedBoardToken: first.boardToken },
      )
    } catch (error) {
      caught = error
    }
    expect(caught !== null).toBe(true)
    expect(caught?.code).toBe('STALE_BOOK')
    expect(caught?.message).toBe('stale book: the manuscript changed since it was read')

    const after = await readBook(library, folder)
    expect(after.book.title).toBe('改过的书名')
    expect(after.token).toBe(written.token)
  } finally {
    await removePath(root, { recursive: true, force: true })
  }
})

test('画板 token 过期时保留磁盘上的新画板并照常保存文稿', async () => {
  const root = join('/tmp', `nsh-board-test-${randomUUID()}`)
  const library = join(root, 'library')
  try {
    const created = await createBook(library, '画板冲突书')
    const folder = created.folder
    const s0 = await readBook(library, folder)

    const boardWithJia = {
      ...s0.book.mosaic,
      entities: [{ id: 'ea', kind: 'character', name: '甲' }],
    }
    const s1 = await writeBook(
      library,
      { ...s0.book, mosaic: boardWithJia },
      { expectedToken: s0.token, folder, expectedBoardToken: s0.boardToken },
    )
    expect(s1.boardToken !== s0.boardToken).toBe(true)
    expect((s1.book.mosaic as any).entities.map((row: any) => row.name)).toEqual(['甲'])

    const boardWithYi = {
      ...s0.book.mosaic,
      entities: [{ id: 'eb', kind: 'character', name: '乙' }],
    }
    let thrown: any = null
    let result: any = null
    try {
      result = await writeBook(
        library,
        { ...s1.book, title: '正文已更新', mosaic: boardWithYi },
        { expectedToken: s1.token, folder, expectedBoardToken: s0.boardToken },
      )
    } catch (error) {
      thrown = error
    }
    expect(thrown).toBe(null)
    expect(result.boardStale).toBe(true)
    expect(result.book.title).toBe('正文已更新')
    expect(result.book.mosaic.entities.map((row: any) => row.name)).toEqual(['甲'])
    expect(result.boardToken).toBe(s1.boardToken)

    const onDisk = await readBook(library, folder)
    expect(onDisk.book.title).toBe('正文已更新')
    expect(onDisk.book.mosaic.entities.map((row: any) => row.name)).toEqual(['甲'])
    expect(onDisk.boardToken).toBe(s1.boardToken)
    const manuscript = await readTextFile(join(created.absolutePath, 'manuscript.md'))
    // 保存不再镜像 manuscript.md；正文落盘在 book.json，现算 Markdown 由 renderMarkdown 提供。
    expect(manuscript).toBe(undefined)
    expect(await readTextFile(join(created.absolutePath, 'book.json'))).toContain('正文已更新')
  } finally {
    await removePath(root, { recursive: true, force: true })
  }
})
