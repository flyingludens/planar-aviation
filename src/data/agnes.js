/**
 * The built-in Agnes provider.
 *
 * Agnes is the default: its chat and image endpoints are OpenAI-compatible at the same base URL,
 * and the key is the one the writer already keeps in the environment or in the app data directory `.env`.
 * There is no custom-provider row to create and no second credential to enter. A different
 * provider is still possible through the model page; this module only supplies the default.
 */
import { homedir } from 'os'
import { join } from 'path'
import { isMissingError, readTextFile } from './io.js'

/**
 * 应用数据根目录：优先使用 NSH 的 `process.dataDir`，否则沿用 `~/.dsh` 兼容旧数据。
 *
 * Defined HERE, not in `settings.js`, because this module is the one that has to find the
 * 应用数据目录下的 `.env`；settings 模块复用它，保证凭据与设置使用同一根目录。
 */
export function appDataHome() {
  const dataDir = process.dataDir
  if (typeof dataDir === 'string' && dataDir !== '') return dataDir
  return join(homedir(), '.dsh')
}

export const AGNES_PROVIDER = { id: 'agnes', name: 'Agnes', apiKeyEnv: 'AGNES_API_KEY', baseURL: 'https://apihub.agnes-ai.com/v1' }

/**
 * The public names of built-in models.
 *
 * The provider id and model id are internal routing facts; the catalogue shows a preset name
 * built from the version suffix instead. The id still travels in the selection, so the runtime
 * is unaffected.
 */
export function presetModelName(id) {
  return `preset-${String(id).replace(/^agnes-/, '')}`
}

export const AGNES_TEXT_MODELS = [
  'agnes-3.0-flash', 'agnes-2.5-flash', 'agnes-2.5-pro-alpha', 'agnes-2.5-pro-beta',
].map((id) => ({ id, name: presetModelName(id) }))

export const AGNES_IMAGE_MODELS = [
  'agnes-image-2.1-flash', 'agnes-image-2.0-flash', 'agnes-image-2.5-flash',
].map((id) => ({ id, name: presetModelName(id) }))

/** The image model a request names when the settings do not: the first one in the catalogue. */
export const AGNES_IMAGE_MODEL = AGNES_IMAGE_MODELS[0].id

/** The ids the text catalogue offers, as a set — a role's default must be one of them. */
const TEXT_MODEL_IDS = new Set(AGNES_TEXT_MODELS.map((model) => model.id))

/**
 * The per-role default when neither the writer nor the host names a model.
 *
 * Explicit per role, derived from the catalogue above: `chat` is the only role that wants the
 * strongest model, the three typing-time roles want the cheap one. A role added to MODEL_ROLES
 * without a line here falls back to the cheap model ON PURPOSE — but it is visible here, one
 * line per role, rather than hidden in an `if`.
 */
const ROLE_DEFAULT_MODEL = {
  continue: 'agnes-2.5-flash',
  suggest: 'agnes-2.5-flash',
  chat: 'agnes-3.0-flash',
  mosaic: 'agnes-2.5-flash',
}
const FALLBACK_TEXT_MODEL = 'agnes-2.5-flash'

export function agnesDefaultModel(role) {
  const named = ROLE_DEFAULT_MODEL[role] ?? FALLBACK_TEXT_MODEL
  // The catalogue is the source of truth for what exists: a default pinned to a retired model
  // would otherwise reach the provider as an unknown id.
  return TEXT_MODEL_IDS.has(named) ? named : TEXT_MODEL_IDS.values().next().value
}

/**
 * One `KEY=value` pair from a dotenv line, or `undefined` when the line is not one.
 *
 * Handles the two shapes a hand-written `.env` carries and a naive split misses: an `export `
 * prefix (`export AGNES_API_KEY=…`, which is how a shell profile writes it) and a trailing
 * `#` comment after whitespace. A `#` inside the value is kept — API keys can contain one, and
 * guessing wrong there loses the key instead of the comment.
 */
function dotenvPair(line) {
  const trimmed = line.trim()
  if (trimmed === '' || trimmed.startsWith('#')) return undefined
  const body = trimmed.startsWith('export ') ? trimmed.slice('export '.length).trim() : trimmed
  const at = body.indexOf('=')
  if (at <= 0) return undefined
  const key = body.slice(0, at).trim()
  const value = body.slice(at + 1).trim()
  // A QUOTED value is taken as written: a `#` inside it is part of the key, not a comment. The
  // comment strip used to run first, so `AGNES_API_KEY="sk-abc # notacomment"` read back as
  // `"sk-abc` — a 401 that looks exactly like a wrong key. An unquoted value still loses a
  // trailing ` # comment`, which is the shape a shell profile writes.
  const quoted = /^(['"]).*\1$/.test(value)
  const raw = quoted ? value : value.replace(/\s+#.*$/, '').trim()
  return { key, raw }
}

/**
 * The image credential, from the environment or the dotenv file DSH already uses.
 *
 * `process.env` wins. The file is read only when the variable is absent, because DSH loads provider
 * keys from `<dsh home>/.env` rather than exporting them into its own process. A missing file is
 * "no key", which is a normal state; any other read failure propagates, because reporting it as
 * "AGNES_API_KEY is not set" sends the writer looking for a key that is already there.
 */
export async function resolveAgnesKey({ env = process.env, readText = readTextFile } = {}) {
  const fromEnv = env?.[AGNES_PROVIDER.apiKeyEnv]
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') return fromEnv.trim()
  // 独立 NSH 应用先在自身数据目录找 .env；旧 DSH 用户把密钥放在 ~/.dsh/.env，
  // 后者作为兼容来源继续读取，迁移后不必手动复制密钥。
  const candidates = [join(appDataHome(), '.env')]
  const legacy = join(homedir(), '.dsh', '.env')
  if (!candidates.includes(legacy)) candidates.push(legacy)
  for (const file of candidates) {
    let text
    try { text = await readText(file, 'utf8') } catch (error) {
      // A missing .env is "no key"; a read that failed for any other reason is not, and reporting it
      // as "AGNES_API_KEY is not set" hides a broken home directory behind a configuration story.
      if (isMissingError(error)) continue
      throw error
    }
    if (typeof text !== 'string') continue
    for (const line of text.split('\n')) {
      const pair = dotenvPair(line)
      if (pair === undefined || pair.key !== AGNES_PROVIDER.apiKeyEnv) continue
      const unquoted = /^(['"]).*\1$/.test(pair.raw) ? pair.raw.slice(1, -1) : pair.raw
      if (unquoted !== '') return unquoted
    }
  }
  return undefined
}
