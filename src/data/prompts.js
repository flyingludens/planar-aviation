/**
 * The model's standing instructions, and the writer's copies of them.
 *
 * Each generation path has one official system prompt, kept in the module that owns the prompt's
 * shape (`llm.js` for the prose/board prompts, `ai.js` for chat, review and summaries). This file
 * only indexes them, so the context page can list one row per prompt and a route can ask for the
 * text a call should use.
 *
 * An override is the writer's copy of one prompt. It lives in `prompts.json` beside the plugin's
 * settings, not inside a book: a system prompt is how the model behaves, not something one
 * manuscript owns. Removing the copy restores the official text.
 *
 * Copies are versioned as separate documents (v2): the page can keep several named copies of one
 * prompt, and `替换` only points the override at one of them. The documents themselves are
 * immutable — editing means adding a new document. A v1 file (the value was the override text)
 * is read as a single applied copy with no documents.
 *
 * Two rules protect the writer's copies, because this is the one file in the plugin whose whole
 * content is work they cannot regenerate:
 *
 *  - an UNREADABLE file is backed up as `prompts.json.bak` before anything continues. Reading it
 *    as "no copies" was not the problem (the official prompts are always a usable answer); the
 *    problem was that the next save then wrote that empty state over the file, and every copy was
 *    gone with no prompt and no backup.
 *  - keys this build does not know are WRITTEN BACK untouched. Renaming a prompt key in `PROMPTS`
 *    used to delete every copy stored under the old name on the next write.
 */
import { join } from 'path'
import { readTextFile, serializeByKey, writeFileAtomic } from './io.js'
import { appHome } from './settings.js'
import {
  SUGGEST_SYSTEM, OVERVIEW_CHAPTER_SYSTEM, OVERVIEW_GLOBAL_SYSTEM,
  MOSAIC_CHECK_SYSTEM, MOSAIC_ASK_SYSTEM, MOSAIC_RELATE_SYSTEM,
} from './llm.js'
import {
  CHAT_SYSTEM, REVIEW_SYSTEM, CRITIQUE_SYSTEM, CONSISTENCY_SYSTEM, WRITING_STYLE_SYSTEM,
} from './ai.js'

/** One entry per system prompt the model can be given, in the order the page lists them. */
export const PROMPTS = [
  { key: 'suggest', official: SUGGEST_SYSTEM },
  { key: 'chat', official: CHAT_SYSTEM },
  { key: 'review', official: REVIEW_SYSTEM },
  { key: 'critique', official: CRITIQUE_SYSTEM },
  { key: 'consistency', official: CONSISTENCY_SYSTEM },
  { key: 'overview.chapter', official: OVERVIEW_CHAPTER_SYSTEM },
  { key: 'overview.global', official: OVERVIEW_GLOBAL_SYSTEM },
  { key: 'mosaic.check', official: MOSAIC_CHECK_SYSTEM },
  { key: 'mosaic.ask', official: MOSAIC_ASK_SYSTEM },
  { key: 'mosaic.relate', official: MOSAIC_RELATE_SYSTEM },
  { key: 'writingStyle', official: WRITING_STYLE_SYSTEM },
]

const BY_KEY = new Map(PROMPTS.map((entry) => [entry.key, entry]))

/** One copy document may be this long; a system prompt is a page of text, not a manuscript. */
const MAX_PROMPT_CHARS = 20000
/** How many copies of one prompt are kept. `add` refuses to grow past this. */
const MAX_PROMPT_DOCS = 50

export function promptsPath(config) {
  return join(appHome(config), 'prompts.json')
}

/**
 * The document rows a copy list holds: id, text, and when.
 *
 * `at` may be `null` for a copy that predates versioning: the page draws that row as "我的版本"
 * and it exists only until a real document replaces it. It is accepted here so a row that came
 * through `listPrompts` can be written back, instead of being dropped as malformed.
 */
function normalizeDocRows(list) {
  return (Array.isArray(list) ? list : [])
    .filter((row) => row !== null && typeof row === 'object'
      && typeof row.id === 'string' && row.id !== ''
      && typeof row.text === 'string'
      && (row.at === null || Number.isFinite(row.at)))
    .map((row) => ({ id: row.id, text: row.text, at: row.at }))
}

/**
 * The whole prompts file: per key, the applied override plus the copy documents.
 *
 * `broken` says the file exists and could not be read as the shape above — the caller has to know
 * that, because "no copies" and "a file I could not understand" must not lead to the same write.
 * `unknown` keeps every key this build does not know, to be written back verbatim.
 */
function parsePromptFile(text) {
  const empty = { overrides: {}, docs: {}, unknown: {}, broken: false }
  if (text === undefined) return empty
  let raw
  try { raw = JSON.parse(text) } catch { return { ...empty, broken: true } }
  const held = raw?.prompts
  if (held === null || typeof held !== 'object' || Array.isArray(held)) return { ...empty, broken: true }
  const overrides = {}
  const docs = {}
  const unknown = {}
  for (const [key, value] of Object.entries(held)) {
    if (!BY_KEY.has(key)) {
      // Written back as it came in: a key renamed in a later build must not cost the writer the
      // copies saved under the old name.
      unknown[key] = value
      continue
    }
    if (typeof value === 'string') {
      // v1: the value is the applied copy itself.
      if (value.trim() !== '') overrides[key] = value
      continue
    }
    if (value === null || typeof value !== 'object' || Array.isArray(value)) continue
    if (typeof value.override === 'string' && value.override.trim() !== '') overrides[key] = value.override
    const rows = normalizeDocRows(value.docs)
    if (rows.length > 0) docs[key] = rows
  }
  return { overrides, docs, unknown, broken: false }
}

/** Files already backed up in this process, so a corrupt file is not re-copied on every read. */
const backedUp = new Set()

/**
 * Keep a copy of a file this build cannot read, once per process.
 *
 * Best-effort on purpose: a read-only directory is a reason to lose nothing, not a reason to make
 * every generation path fail. What must NOT happen is writing the empty state over it silently.
 */
async function ensureBackup(file, text) {
  if (backedUp.has(file)) return
  backedUp.add(file)
  try { await writeFileAtomic(`${file}.bak`, text) } catch { /* read-only: the read still works */ }
}

async function readPromptFile(config) {
  const file = promptsPath(config)
  const text = await readTextFile(file)
  const parsed = parsePromptFile(text)
  if (parsed.broken) await ensureBackup(file, text)
  return parsed
}

async function writePromptFile(config, { overrides, docs, unknown }) {
  const cleanOverrides = {}
  for (const [key, value] of Object.entries(overrides ?? {})) {
    if (!BY_KEY.has(key) || typeof value !== 'string' || value.trim() === '') continue
    cleanOverrides[key] = value
  }
  const cleanDocs = {}
  for (const [key, list] of Object.entries(docs ?? {})) {
    if (!BY_KEY.has(key)) continue
    const rows = normalizeDocRows(list)
    if (rows.length > 0) cleanDocs[key] = rows
  }
  // Unknown keys first, then this build's own: a key that appeared in both (impossible while
  // `BY_KEY` is the boundary) would keep the fresher, known value.
  const prompts = { ...(unknown ?? {}) }
  for (const key of new Set([...Object.keys(cleanOverrides), ...Object.keys(cleanDocs)])) {
    prompts[key] = { ...(cleanDocs[key] !== undefined ? { docs: cleanDocs[key] } : {}), ...(cleanOverrides[key] !== undefined ? { override: cleanOverrides[key] } : {}) }
  }
  await writeFileAtomic(promptsPath(config), JSON.stringify({ schemaVersion: 2, prompts }, null, 2))
  return { overrides: cleanOverrides, docs: cleanDocs }
}

/** The text a model call should use: the writer's copy when there is one, the official text otherwise. */
export async function promptFor(key, config) {
  const spec = BY_KEY.get(key)
  if (spec === undefined) throw new Error(`unknown prompt: ${String(key)}`)
  const { overrides } = await readPromptFile(config)
  return overrides[key] ?? spec.official
}

/** Every prompt with both halves and its copy documents, for the context page. */
export async function listPrompts(config) {
  const { overrides, docs } = await readPromptFile(config)
  return PROMPTS.map(({ key, official }) => {
    // A legacy override with no document yet still shows as one entry — the applied copy itself.
    const rows = docs[key] ?? (overrides[key] !== undefined ? [{ id: '__applied__', text: overrides[key], at: null }] : [])
    return { key, official, override: overrides[key] ?? '', docs: rows }
  })
}

/** Point the override at one text. Empty means back to the official prompt. */
export function savePromptOverride(key, text, config) {
  if (!BY_KEY.has(key)) throw new Error(`unknown prompt: ${String(key)}`)
  const value = String(text ?? '')
  if (value.length > MAX_PROMPT_CHARS) throw new Error(`提示词副本过长：最多 ${MAX_PROMPT_CHARS} 字符。`)
  // The whole read-modify-write is one critical section: `add` and `save` arriving together used
  // to each write their own snapshot, and the later one silently undid the other.
  return serializeByKey(promptsPath(config), async () => {
    const { overrides, docs, unknown } = await readPromptFile(config)
    if (value.trim() === '') delete overrides[key]
    else overrides[key] = value
    await writePromptFile(config, { overrides, docs, unknown })
    return listPrompts(config)
  })
}

/** Add one copy document without touching the applied override. */
export function addPromptDoc(key, text, config) {
  if (!BY_KEY.has(key)) throw new Error(`unknown prompt: ${String(key)}`)
  const value = String(text ?? '')
  if (value.trim() === '') throw new Error('提示词副本内容不能为空。')
  if (value.length > MAX_PROMPT_CHARS) throw new Error(`提示词副本过长：最多 ${MAX_PROMPT_CHARS} 字符。`)
  return serializeByKey(promptsPath(config), async () => {
    const { overrides, docs, unknown } = await readPromptFile(config)
    const list = [...(docs[key] ?? []), { id: `d${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, text: value, at: Date.now() }]
    // The cap is refused rather than applied silently: dropping the oldest copy without a word is
    // how a writer lost a 副本 they were still using.
    if (list.length > MAX_PROMPT_DOCS) {
      throw new Error(`这一个提示词最多保存 ${MAX_PROMPT_DOCS} 份副本，请先删掉一份。`)
    }
    docs[key] = list
    await writePromptFile(config, { overrides, docs, unknown })
    return listPrompts(config)
  })
}

/** Drop the writer's copy of one prompt. The official prompt is never rewritten. */
export function resetPromptOverride(key, config) {
  if (!BY_KEY.has(key)) throw new Error(`unknown prompt: ${String(key)}`)
  return serializeByKey(promptsPath(config), async () => {
    const { overrides, docs, unknown } = await readPromptFile(config)
    delete overrides[key]
    await writePromptFile(config, { overrides, docs, unknown })
    return listPrompts(config)
  })
}
