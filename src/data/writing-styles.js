/**
 * Writing styles (流派): named style prompts shared by a library.
 */
import { randomUUID } from 'crypto'
import { serializeByKey } from './io.js'
import { readWritingStyles, writeWritingStyles } from './store.js'
import { callModelFull, modelMaxTokens } from './ai.js'
import { promptFor } from './prompts.js'
import {
  appConfig, currentLibrary, failError, logModel, modelCtx, selectionFor,
} from './runtime.js'

const NAME_LIMIT = 200
const PROMPT_LIMIT = 8000
const SOURCE_LIMIT = 20000
const SAMPLE_LIMIT = 12000
const STYLE_TOKENS = 900

const str = (v) => (typeof v === 'string' ? v : '')
const logged = (action) => (event) => logModel({ ...event, action })

function limited(raw, label, limit) {
  const value = str(raw).trim()
  if (value.length > limit) throw failError(`${label}最多 ${limit} 字，请删短一些。`)
  return value
}

export async function listWritingStyles({ bookFolder }) {
  const library = await currentLibrary()
  return { ...(await readWritingStyles(library, bookFolder)) }
}

export async function saveWritingStyle({ bookFolder, id, name, prompt, source } = {}) {
  const library = await currentLibrary()
  const named = limited(name, '流派名称', NAME_LIMIT)
  const described = limited(prompt, '风格描述', PROMPT_LIMIT)
  const sampled = limited(source, '样本文本', SOURCE_LIMIT)
  if (named === '') throw failError('流派需要一个名称。')
  if (described === '') throw failError('流派需要一段风格描述。')
  if (id !== undefined && id !== null && typeof id !== 'string') throw failError('流派的 id 不合法。')
  const wantedId = typeof id === 'string' ? id : ''
  return serializeByKey(library, async () => {
    const current = await readWritingStyles(library, bookFolder)
    const at = Date.now()
    const existing = wantedId !== ''
      ? current.writingStyles.find((row) => row.id === wantedId)
      : undefined
    if (wantedId !== '' && existing === undefined) throw failError('这个流派已经不在了，请重新打开面板。')
    const writingStyle = existing === undefined
      ? { id: randomUUID(), name: named, prompt: described, source: sampled, at }
      : { ...existing, name: named, prompt: described, source: sampled, at }
    const writingStyles = existing === undefined
      ? [...current.writingStyles, writingStyle]
      : current.writingStyles.map((row) => (row.id === writingStyle.id ? writingStyle : row))
    const activeId = existing === undefined && current.activeId === '' ? writingStyle.id : current.activeId
    const written = await writeWritingStyles(library, bookFolder, { ...current, activeId, writingStyles })
    return { ...written, saved: writingStyle }
  })
}

export async function setActiveWritingStyle({ bookFolder, id }) {
  const library = await currentLibrary()
  if (typeof id !== 'string') throw failError('缺少要激活的流派。')
  return serializeByKey(library, async () => {
    const current = await readWritingStyles(library, bookFolder)
    if (id !== '' && !current.writingStyles.some((row) => row.id === id)) throw failError('流派不存在。')
    const written = await writeWritingStyles(library, bookFolder, { ...current, activeId: id })
    return { ...written }
  })
}

export async function deleteWritingStyle({ bookFolder, id }) {
  const library = await currentLibrary()
  if (typeof id !== 'string' || id === '') throw failError('缺少要删除的流派。')
  return serializeByKey(library, async () => {
    const current = await readWritingStyles(library, bookFolder)
    if (!current.writingStyles.some((row) => row.id === id)) throw failError('这个流派已经不在了。')
    const writingStyles = current.writingStyles.filter((row) => row.id !== id)
    const activeId = current.activeId === id ? '' : current.activeId
    const written = await writeWritingStyles(library, bookFolder, { ...current, writingStyles, activeId })
    return { ...written }
  })
}

export async function generateWritingStyle({ source, signal = undefined }) {
  const config = appConfig()
  const ctx = modelCtx()
  const sample = str(source).trim()
  if (sample === '') throw failError('先给一段用来提取风格的文本。')
  if (sample.length > SOURCE_LIMIT) throw failError(`样本文本最多 ${SOURCE_LIMIT} 字，请删短一些。`)
  const selection = await selectionFor('suggest')
  const { text, truncated } = await callModelFull(ctx, {
    log: logged('writingStyle.generate'),
    selection,
    system: await promptFor('writingStyle', config),
    input: sample.slice(0, SAMPLE_LIMIT),
    maxTokens: await modelMaxTokens(ctx, selection, STYLE_TOKENS),
    signal,
  })
  const generated = text.trim()
  if (generated === '') {
    throw failError(truncated ? '这次回答被截断了，请重试或换一个模型。' : '这次没有生成出风格描述，请重试。')
  }
  return { prompt: generated, truncated }
}
