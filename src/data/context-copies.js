/**
 * Context composition and prompt/section copies.
 */
import { listBooks, readBook, writeContextOverrides } from './store.js'
import { buildContext, contextCatalog } from './context.js'
import { addPromptDoc, listPrompts, resetPromptOverride, savePromptOverride } from './prompts.js'
import { REPLACEABLE_SECTIONS, SCENES } from './scenes.js'
import { serializeByKey } from './io.js'
import { appConfig, currentLibrary, failError } from './runtime.js'

const VERSION_LIMIT = 50
const LEGACY_APPLIED_ID = '__applied__'

const versionId = () => `v${Date.now()}-${Math.random().toString(36).slice(2, 6)}`

async function folderOfBook(library, bookId) {
  const row = (await listBooks(library)).find((entry) => entry.id === bookId)
  return row?.folder
}

async function resolveSceneBook(body, name, { part = false } = {}) {
  if (body === null || typeof body !== 'object') throw failError(`${name} 需要一个 JSON 对象。`)
  if (typeof body.bookId !== 'string' || body.bookId === '') throw failError(`${name} 需要书 id。`)
  if (!SCENES.some((row) => row.id === body.scene)) throw failError('未知的场景。')
  if (part && (typeof body.part !== 'string' || !REPLACEABLE_SECTIONS.has(body.part))) {
    throw failError('这一部分不能替换。')
  }
  const library = await currentLibrary()
  const folder = await folderOfBook(library, body.bookId)
  if (folder === undefined) throw failError('找不到这本书：书 id 不在当前书库里。')
  return { library, folder, scene: body.scene, part: body.part, body, key: `${library}|${folder}` }
}

function sceneComposition(scene, book, promptRows, chapterId, config) {
  const parts = []
  if (scene.recipe !== undefined) {
    const overrides = book.contextOverrides?.[scene.id] ?? {}
    const official = buildContext(scene.recipe, book, { chapterId, config })
    const hasCopy = Object.values(overrides).some((copy) => typeof copy === 'string' && copy !== '')
    const assembled = hasCopy
      ? buildContext(scene.recipe, book, { chapterId, config, overrides })
      : official
    const declared = contextCatalog().recipes[scene.recipe] ?? []
    const keys = [...assembled.sections]
    for (const key of [...declared, ...Object.keys(overrides)]) {
      if (REPLACEABLE_SECTIONS.has(key) && !keys.includes(key)) keys.push(key)
    }
    for (const key of keys) {
      const override = typeof overrides[key] === 'string' ? overrides[key] : ''
      const versions = (book.contextVersions?.[scene.id]?.[key]) ?? []
      parts.push({
        key,
        official: official.parts[key] ?? '',
        text: assembled.parts[key] ?? '',
        override,
        replaceable: REPLACEABLE_SECTIONS.has(key),
        versions: override !== '' && versions.length === 0
          ? [{ id: LEGACY_APPLIED_ID, text: override, at: null }]
          : versions,
      })
    }
  }
  const prompt = scene.promptKey === undefined ? undefined : promptRows.find((row) => row.key === scene.promptKey)
  return {
    id: scene.id,
    promptKey: scene.promptKey ?? '',
    system: prompt === undefined ? null : { text: prompt.official, override: prompt.override },
    parts,
  }
}

function promptBody(body, name) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw failError(`${name} 需要一个 JSON 对象。`)
  }
  const key = typeof body.key === 'string' ? body.key.trim() : ''
  if (key === '') throw failError(`${name} 需要提示词 key。`)
  return { key, text: body.text }
}

export async function getContext({ bookFolder, bookId, chapterId }) {
  const library = await currentLibrary()
  const config = appConfig()
  if (typeof bookId !== 'string' || bookId === '') throw failError('context 需要书 id。')
  const folder = await folderOfBook(library, bookId)
  if (folder === undefined) throw failError('找不到这本书：书 id 不在当前书库里。')
  const { book } = await readBook(library, folder)
  const promptRows = await listPrompts(config)
  const scope = typeof chapterId === 'string' && book.chapters.some((row) => row.id === chapterId)
    ? chapterId
    : undefined
  return {
    bookId: book.id,
    bookFolder: folder,
    scenes: SCENES.map((scene) => sceneComposition(scene, book, promptRows, scope, config)),
    prompts: promptRows,
  }
}

export async function saveContextOverride(input) {
  const resolved = await resolveSceneBook(input, 'context.save', { part: true })
  const value = typeof resolved.body.text === 'string' ? resolved.body.text : String(resolved.body.text ?? '')
  return serializeByKey(resolved.key, async () => {
    const { book } = await readBook(resolved.library, resolved.folder)
    const all = { ...(book.contextOverrides ?? {}) }
    const forScene = { ...(all[resolved.scene] ?? {}) }
    if (value.trim() === '') delete forScene[resolved.part]
    else forScene[resolved.part] = value
    if (Object.keys(forScene).length === 0) delete all[resolved.scene]
    else all[resolved.scene] = forScene
    const saved = await writeContextOverrides(resolved.library, { overrides: all, folder: resolved.folder, versions: book.contextVersions ?? {} })
    return { overrides: saved.overrides, versions: saved.versions }
  })
}

export async function addContextVersion(input) {
  const resolved = await resolveSceneBook(input, 'context.version.add', { part: true })
  const value = typeof resolved.body.text === 'string' ? resolved.body.text : ''
  if (value.trim() === '') throw failError('context.version.add 需要一段文本。')
  return serializeByKey(resolved.key, async () => {
    const { book } = await readBook(resolved.library, resolved.folder)
    const savedVersions = { ...(book.contextVersions ?? {}) }
    const forSceneVersions = { ...(savedVersions[resolved.scene] ?? {}) }
    const list = [...(forSceneVersions[resolved.part] ?? []), { id: versionId(), text: value, at: Date.now() }]
    const kept = list.slice(-VERSION_LIMIT)
    forSceneVersions[resolved.part] = kept
    savedVersions[resolved.scene] = forSceneVersions
    const saved = await writeContextOverrides(resolved.library, { overrides: book.contextOverrides ?? {}, folder: resolved.folder, versions: savedVersions })
    return { versions: saved.versions, truncated: list.length > kept.length }
  })
}

export async function resetContextOverride(input) {
  const resolved = await resolveSceneBook(input, 'context.reset', { part: true })
  return serializeByKey(resolved.key, async () => {
    const { book } = await readBook(resolved.library, resolved.folder)
    const all = { ...(book.contextOverrides ?? {}) }
    if (all[resolved.scene] !== undefined) {
      const forScene = { ...all[resolved.scene] }
      delete forScene[resolved.part]
      if (Object.keys(forScene).length === 0) delete all[resolved.scene]
      else all[resolved.scene] = forScene
    }
    const saved = await writeContextOverrides(resolved.library, { overrides: all, folder: resolved.folder, versions: book.contextVersions ?? {} })
    return { overrides: saved.overrides, versions: saved.versions }
  })
}

export async function deleteContextVersion(input) {
  const resolved = await resolveSceneBook(input, 'context.version.delete', { part: true })
  const id = resolved.body.id
  if (typeof id !== 'string' || id === '') throw failError('context.version.delete 需要版本 id。')
  if (id === LEGACY_APPLIED_ID) throw failError('这条副本来自旧版保存，请用「恢复官方文本」清除。')
  return serializeByKey(resolved.key, async () => {
    const { book } = await readBook(resolved.library, resolved.folder)
    const allVersions = { ...(book.contextVersions ?? {}) }
    const forScene = { ...(allVersions[resolved.scene] ?? {}) }
    const rows = forScene[resolved.part] ?? []
    const kept = rows.filter((row) => row.id !== id)
    if (kept.length === rows.length) throw failError('这条副本已经不在了。')
    if (kept.length === 0) delete forScene[resolved.part]
    else forScene[resolved.part] = kept
    if (Object.keys(forScene).length === 0) delete allVersions[resolved.scene]
    else allVersions[resolved.scene] = forScene
    const saved = await writeContextOverrides(resolved.library, { overrides: book.contextOverrides ?? {}, folder: resolved.folder, versions: allVersions })
    return { versions: saved.versions }
  })
}

export async function savePromptCopy(input) {
  const checked = promptBody(input, 'prompt.save')
  return serializeByKey('prompts', async () => {
    try {
      return { prompts: await savePromptOverride(checked.key, checked.text, appConfig()) }
    } catch (error) {
      throw failError(error)
    }
  })
}

export async function addPromptDocCopy(input) {
  const checked = promptBody(input, 'prompt.doc.add')
  return serializeByKey('prompts', async () => {
    try {
      return { prompts: await addPromptDoc(checked.key, checked.text, appConfig()) }
    } catch (error) {
      throw failError(error)
    }
  })
}

export async function resetPromptCopy(input) {
  const checked = promptBody(input, 'prompt.reset')
  return serializeByKey('prompts', async () => {
    try {
      return { prompts: await resetPromptOverride(checked.key, appConfig()) }
    } catch (error) {
      throw failError(error)
    }
  })
}
