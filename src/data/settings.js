/**
 * 应用设置文件，以及每个模型角色如何选择服务商与模型。
 *
 * One file holds everything the writer configures: which model runs each role, which model draws
 * portraits, and where the books live. That grouping is deliberate -- it is one read and one write,
 * so a route that changes a model cannot accidentally erase the library.
 *
 * Nothing here knows about HTTP. The routes import these; this file imports only node built-ins.
 */
import { homedir } from 'os'
import { dirname, isAbsolute, join } from 'path'
import { randomUUID } from 'crypto'
import { readTextFile, serializeByKey, writeFileAtomic } from './io.js'
import { AGNES_IMAGE_MODEL, AGNES_PROVIDER, appDataHome } from './agnes.js'

/**
 * Resolve the model for one role. Four roles exist because they want different trade-offs:
 * `continue` runs while typing (cheap and fast), `suggest` rewrites a selection (balanced),
 * `chat` holds a conversation (needs context and reasoning), and `mosaic` serves the mosaic
 * wall's checks, questions and relation reading. Each may name its own provider/model in the plugin
 * config; an unset role falls back to the session's default model, so the plugin works with
 * no configuration at all.
 */
export const MODEL_ROLES = ['continue', 'suggest', 'chat', 'mosaic']

/** 应用设置与书库所在目录；保留 `storywriting` 子目录兼容旧数据。 */
export function appHome(config) {
  if (typeof config?.settingsPath === 'string' && config.settingsPath !== '') return dirname(config.settingsPath)
  return join(appDataHome(), 'storywriting')
}

/**
 * The panel's own settings: model choices, image block, and where the library is.
 *
 * One file, one read, one write. It used to be called models.json and hold only model choices; it
 * now also names the book library, so the name follows what it holds.
 *
 * `config.settingsPath` overrides the file so a test can point at a temporary directory; without it
 * the location follows DSH_HOME, which is how the rest of the harness locates user data.
 */
export function settingsPath(config) {
  if (typeof config?.settingsPath === 'string' && config.settingsPath !== '') return config.settingsPath
  return join(appHome(config), 'settings.json')
}

/**
 * Where books live, from the settings, or the default when none is chosen.
 *
 * A library is not a property of a workspace: it is one directory the writer names once. That is
 * what removes the old three-layer guesswork over the host's workspace list.
 */
export function libraryFrom(settings, config) {
  const chosen = settings?.library
  if (typeof chosen === 'string' && chosen !== '' && isAbsolute(chosen)) return chosen
  return join(appHome(config), 'library')
}

/**
 * A path as a person reads it.
 *
 * Only the default location collapses to `~/.dsh`: a custom DSH_HOME is shown in full, because a
 * tilde there would point at the wrong directory.
 */
export function displayPath(file) {
  const home = join(homedir(), '.dsh')
  if (appDataHome() !== home) return file
  return file.startsWith(`${home}/`) ? `~/.dsh/${file.slice(home.length + 1)}` : file
}

/**
 * A selection, normalised: `undefined` unless it names a provider AND a model.
 *
 * One rule for all three readers — the stored role, the plugin config, and what the panel shows.
 * They used to each decide for themselves, and disagreed: `''` was refused when saving a role and
 * accepted when the same shape arrived through the config, so a value the writer could not save
 * still took effect.
 */
export function normalizeSelection(raw) {
  if (raw === null || typeof raw !== 'object') return undefined
  if (typeof raw.provider !== 'string' || raw.provider.trim() === '') return undefined
  if (typeof raw.model !== 'string' || raw.model.trim() === '') return undefined
  return {
    provider: raw.provider.trim(),
    model: raw.model.trim(),
    ...(typeof raw.reasoningEffort === 'string' && raw.reasoningEffort.trim() !== ''
      ? { reasoningEffort: raw.reasoningEffort.trim() }
      : {}),
  }
}

/** One role's stored choice, or undefined when it follows the default. */
export function modelOverride(raw, role) {
  return normalizeSelection(raw?.roles?.[role])
}

/**
 * The image settings: which model draws the portraits, and in what style.
 *
 * Its own block, not another entry in `roles`. A role names a chat model that answers through dsh's
 * model service; an image model is called over a different endpoint with a different request shape,
 * so putting it in the same list would make every reader of `roles` handle a case it cannot use.
 *
 * The style is a fixed set of four. A free-text style field invites "a bit more like the last one",
 * which is not a thing the model can do — the four that are offered are the four that read clearly
 * at portrait size.
 */
export const IMAGE_STYLES = ['realistic', 'anime', 'pixel', 'sketch']
export const IMAGE_DEFAULT = {
  provider: AGNES_PROVIDER.id,
  // The model id is the Agnes catalogue's first image model; naming it twice is how a retired
  // default survives a catalogue edit.
  model: AGNES_IMAGE_MODEL, style: 'realistic',
}


/**
 * Providers the writer configured themselves.
 *
 * A custom provider is one OpenAI-compatible endpoint: a name, a base URL, a key and the model
 * ids it serves. The ids are prefixed so a custom `openai` can never shadow the host's own
 * `openai`; roles store the prefixed id, which is what makes "fall back to the host" a matter of
 * a role that names no custom provider rather than a mode switch.
 */
export function normalizeProviders(raw) {
  const seen = new Set()
  const rows = []
  for (const item of Array.isArray(raw) ? raw : []) {
    if (item === null || typeof item !== 'object') continue
    let id = typeof item.id === 'string' ? item.id.trim() : ''
    // A row with no id still has to get a unique one: two rows saved in the same millisecond were
    // given the same timestamp id, and the second was then dropped as a duplicate.
    if (id === '') id = `custom:${randomUUID()}`
    if (!id.startsWith('custom:')) id = `custom:${id}`
    if (seen.has(id)) continue
    const baseURL = typeof item.baseURL === 'string' ? item.baseURL.trim().replace(/\/+$/, '') : ''
    const name = typeof item.name === 'string' && item.name.trim() !== '' ? item.name.trim() : id
    if (baseURL === '') continue
    const models = []
    for (const model of Array.isArray(item.models) ? item.models : []) {
      const value = typeof model === 'string' ? model.trim() : String(model?.id ?? '').trim()
      if (value === '') continue
      const label = typeof model === 'object' && typeof model?.name === 'string' && model.name.trim() !== ''
        ? model.name.trim() : value
      if (!models.some((row) => row.id === value)) models.push({ id: value, name: label, enabled: model?.enabled !== false })
    }
    if (models.length === 0) continue
    seen.add(id)
    rows.push({
      id, name, baseURL, models,
      apiKey: typeof item.apiKey === 'string' ? item.apiKey : '',
      // Only an explicit `'image'` makes an image provider. The DEFAULT is `chat`, which is right
      // for a new row and wrong for a re-save: a form that omits `kind` rewrote an image provider
      // as a chat one, and the portrait route then answered "生图模型已不存在" while the catalog
      // offered the image endpoint to chat roles. `provider.save` carries the stored kind forward.
      kind: item.kind === 'image' ? 'image' : 'chat',
    })
  }
  return rows
}

/** The provider rows as the page may see them: never the key itself, only whether one is stored. */
export function maskProviders(providers) {
  return (providers ?? []).map((provider) => ({
    id: provider.id, name: provider.name, baseURL: provider.baseURL,
    // A row that did not come through `normalizeProviders` may have no list at all; the page then
    // shows a provider with no models instead of the route throwing on it.
    models: (provider.models ?? []).map((model) => ({ id: model.id, name: model.name, enabled: model.enabled !== false })),
    // Trimmed, not merely non-empty: `apiKey !== ''` was true for a MISSING key, so a provider
    // with none reported `hasKey: true` and the page told the writer not to bother entering one —
    // and a hand-edited `"   "` reported the same, then failed on the first call with
    // "没有配置 API key", the exact confusion this field exists to prevent.
    hasKey: typeof provider.apiKey === 'string' && provider.apiKey.trim() !== '',
    kind: provider.kind === 'image' ? 'image' : 'chat',
  }))
}

/** Clamp a stored image setting; a missing or unreadable one falls back rather than throwing. */
export function normalizeImageSettings(raw) {
  const provider = typeof raw?.provider === 'string' && raw.provider.trim() !== ''
    ? raw.provider.trim() : IMAGE_DEFAULT.provider
  return {
    provider: provider === AGNES_PROVIDER.id || provider.startsWith('custom:') ? provider : IMAGE_DEFAULT.provider,
    model: typeof raw?.model === 'string' && raw.model.trim() !== ''
      ? raw.model.trim() : IMAGE_DEFAULT.model,
    style: IMAGE_STYLES.includes(raw?.style) ? raw.style : IMAGE_DEFAULT.style,
  }
}

/** Merge one edit into the image block; there is no key here, it lives on the provider. */
export function mergeImageSettings(current, patch) {
  return normalizeImageSettings({ ...(current ?? IMAGE_DEFAULT), ...(patch ?? {}) })
}

/** Kept for callers that used the old masked shape; the image block no longer holds a key. */
export function maskImageSettings(image) {
  return normalizeImageSettings(image)
}

/** The settings a missing or unreadable-as-JSON file yields: nothing is overridden. */
function emptySettings() {
  return { roles: {}, image: { ...IMAGE_DEFAULT }, library: undefined, providers: [] }
}

/**
 * Read the stored settings.
 *
 * A MISSING file and an unparseable one both mean "nothing is overridden" — that is a state the
 * plugin ships in, not a failure. Any other error (a permission change, a bad device) propagates:
 * answering it with defaults would let the next write replace the writer's real settings with
 * them, which is the one mistake in this file that cannot be repaired from inside the app.
 */
export async function readSettings(file) {
  const text = await readTextFile(file)
  if (text === undefined) return emptySettings()
  let raw
  try { raw = JSON.parse(text) } catch { return emptySettings() }
  const roles = {}
  for (const role of MODEL_ROLES) {
    const value = modelOverride(raw, role)
    if (value !== undefined) roles[role] = value
  }
  // The image block and the library travel with the roles because all three live in the same
  // file: one read, one write, and no second config for the writer to find.
  return {
    roles,
    image: normalizeImageSettings(raw?.image),
    // Kept verbatim (or absent): `libraryFrom` decides what an absent one means, so a route that
    // only wanted the roles cannot accidentally invent a library path.
    library: typeof raw?.library === 'string' && raw.library !== '' ? raw.library : undefined,
    providers: normalizeProviders(raw?.providers),
  }
}

/**
 * Change the stored settings inside one critical section.
 *
 * `writeSettings` used to serialise only its WRITE while routes did the read first: two requests
 * arriving together (a model pick and a portrait style) each read the old file, and the later one
 * wrote back its snapshot — silently undoing the other change. `patch` receives the settings as
 * they are on disk right now and answers the whole block it wants stored, so a route names the
 * change and this module owns the read-modify-write.
 *
 * `patch` may return `undefined` to leave the file untouched.
 *
 * @param file - the settings file.
 * @param patch - `(current) => next | undefined`, where `next` is `{ roles, image, library,
 *   providers }`: `undefined` in a block means "leave it alone" (except `library`, where an empty
 *   string means "unset", because that is what the route's empty field means).
 */
export function patchSettings(file, patch) {
  return serializeByKey(file, async () => {
    const before = await readSettings(file)
    const next = patch(before)
    if (next === undefined) return before
    // The image block is PRESERVED when not given, not dropped. It used to be written only when
    // passed, so a caller that changed one role rewrote the file without the image block — and the
    // next read fell back to the defaults, silently resetting the portrait model every time the
    // writer pinned a chat model.
    const image = next.image === undefined ? before.image : normalizeImageSettings(next.image)
    const shelf = next.library === undefined
      ? before.library
      : (typeof next.library === 'string' && next.library !== '' ? next.library : undefined)
    const providers = next.providers === undefined ? before.providers : normalizeProviders(next.providers)
    const body = {
      schemaVersion: 1,
      roles: next.roles === undefined ? before.roles : cleanRoles(next.roles),
      image,
      ...(shelf === undefined ? {} : { library: shelf }),
      ...(providers.length === 0 ? {} : { providers }),
    }
    await writeFileAtomic(file, `${JSON.stringify(body, null, 2)}\n`)
    return { roles: body.roles, image, library: shelf, providers }
  })
}

/**
 * Persist the stored choices, naming the blocks that change.
 *
 * A thin wrapper over `patchSettings` for the callers that already hold the values (the settings
 * page sends whole blocks): `undefined` means "leave that block alone", which is what keeps a
 * route that changes one role from erasing the image block.
 */
export function writeSettings(file, options = {}) {
  const { roles, image, library, providers } = options
  return patchSettings(file, () => ({ roles, image, library, providers }))
}

/** The roles a write may store: the same rule the read applies, so a save cannot store what a read drops. */
function cleanRoles(roles) {
  const out = {}
  for (const role of MODEL_ROLES) {
    const value = normalizeSelection(roles?.[role])
    if (value !== undefined) out[role] = value
  }
  return out
}

/** A selection as the panel reads it: provider, model, and the effort when one is set. */
export function selectionOf(selection) {
  return normalizeSelection(selection) ?? null
}

/**
 * Which model a role runs on: the plugin config's slot for it, or the session default.
 *
 * The slot goes through the same `normalizeSelection` a stored role does, so a half-written or
 * empty-string slot is ignored here exactly as `setModel` would refuse to store it — the config
 * path and the settings page cannot disagree about what a usable selection is.
 */
export function resolveModelSelection(defaults, config, role) {
  return normalizeSelection(config?.[role]) ?? defaults
}
