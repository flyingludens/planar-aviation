/**
 * Model, image-model, custom-provider and library settings.
 */
import { isAbsolute } from 'path'
import { isDirectory, pathExists } from './io.js'
import {
  MODEL_ROLES, displayPath, libraryFrom, maskImageSettings, maskProviders, mergeImageSettings,
  modelOverride, normalizeProviders, patchSettings, readSettings, selectionOf, writeSettings,
} from './settings.js'
import { fetchProviderModels } from './custom-provider.js'
import { AGNES_IMAGE_MODEL, AGNES_IMAGE_MODELS, AGNES_PROVIDER } from './agnes.js'
import {
  appConfig, failError, modelCtx, rolesOf, settingsFile,
} from './runtime.js'

const EFFORT_CACHE_LIMIT = 200
const effortCache = new Map()

const keyForForm = (body, existing) => {
  const typed = typeof body?.apiKey === 'string' ? body.apiKey.trim() : ''
  if (typed !== '') return typed
  return typeof existing?.apiKey === 'string' ? existing.apiKey : ''
}

export async function getMeta() {
  return { roles: await rolesOf() }
}

export async function getModelSettings() {
  const config = appConfig()
  const ctx = modelCtx()
  const file = settingsFile()
  if (!await pathExists(file)) await writeSettings(file, {})
  const read = await readSettings(file)
  const stored = read.roles
  const inherited = ctx.get('agentDefaultModel')?.currentSelection?.()
  const roles = await rolesOf()
  return {
    roles,
    overrides: stored,
    inherited: selectionOf(inherited),
    image: maskImageSettings(read.image),
    library: libraryFrom(read, config),
    file: displayPath(file),
  }
}

export async function listModelCatalog() {
  const ctx = modelCtx()
  const groups = []
  const byProvider = new Map()
  const ensure = (id) => {
    if (!byProvider.has(id)) {
      const group = { id, name: id, models: [] }
      byProvider.set(id, group)
      groups.push(group)
    }
    return byProvider.get(id)
  }
  let providers = []
  try {
    providers = typeof ctx.llm?.listProviders === 'function' ? await ctx.llm.listProviders() : []
  } catch { providers = [] }
  const catalogues = await Promise.all(providers.map(async (provider) => {
    try { return await ctx.llm.listModels(provider.id) } catch { return [] }
  }))
  for (const [index, provider] of providers.entries()) {
    const group = ensure(provider.id)
    group.name = provider.name ?? provider.id
    for (const model of catalogues[index] ?? []) group.models.push({ model: model.id, name: model.name ?? model.id })
  }
  const inUse = [ctx.get('agentDefaultModel')?.currentSelection?.(), ...Object.values((await readSettings(settingsFile())).roles)]
  for (const selection of inUse) {
    if (selection === null || selection === undefined) continue
    if (typeof selection.provider !== 'string' || typeof selection.model !== 'string') continue
    const group = ensure(selection.provider)
    if (!group.models.some((row) => row.model === selection.model)) {
      group.models.push({ model: selection.model, name: selection.model })
    }
  }
  return { groups: groups.filter((group) => group.models.length > 0) }
}

export async function modelEfforts({ provider, model }) {
  if (typeof provider !== 'string' || typeof model !== 'string' || provider === '' || model === '') {
    throw failError('efforts need a provider and a model')
  }
  const ctx = modelCtx()
  const key = `${provider}/${model}`
  if (!effortCache.has(key)) {
    let value = { efforts: [], defaultEffort: null }
    try {
      const modelInfo = typeof ctx.llm.resolveModelInfo === 'function'
        ? await ctx.llm.resolveModelInfo(provider, model)
        : await ctx.llm.resolveModel(provider, model)
      const efforts = Array.isArray(modelInfo?.reasoning?.efforts) ? modelInfo.reasoning.efforts : []
      value = {
        efforts: efforts.map((effort) => ({ id: effort.id, name: effort.name ?? effort.id })),
        defaultEffort: modelInfo?.reasoning?.defaultEffort ?? null,
      }
    } catch { /* no reasoning support */ }
    if (effortCache.size >= EFFORT_CACHE_LIMIT) effortCache.clear()
    effortCache.set(key, value)
  }
  return { ...effortCache.get(key) }
}

export async function setRoleModel({ role, selection }) {
  if (!MODEL_ROLES.includes(role)) throw failError('unknown model role')
  const file = settingsFile()
  let next = null
  let invalid = false
  const stored = await patchSettings(file, (current) => {
    const roles = { ...current.roles }
    if (selection === null || selection === undefined) {
      delete roles[role]
    } else {
      const value = modelOverride({ roles: { [role]: selection } }, role)
      if (value === undefined) { invalid = true; return undefined }
      roles[role] = value
    }
    next = roles
    return { roles }
  })
  if (invalid) throw failError('a model selection needs a provider and a model')
  return { roles: await rolesOf(), overrides: next, image: maskImageSettings(stored.image), file: displayPath(file) }
}

export async function setImageSettings({ image }) {
  const file = settingsFile()
  const stored = await patchSettings(file, (current) => ({ image: mergeImageSettings(current.image, image) }))
  return { image: maskImageSettings(stored.image), file: displayPath(file) }
}

export async function listImageModels(body = {}) {
  const stored = await readSettings(settingsFile())
  const providerId = typeof body?.provider === 'string' && body.provider.trim() !== ''
    ? body.provider.trim()
    : stored.image.provider
  if (providerId === AGNES_PROVIDER.id) return { models: AGNES_IMAGE_MODELS }
  const provider = stored.providers.find((row) => row.id === providerId && row.kind === 'image')
  if (provider === undefined) throw failError('生图模型没有配置')
  return { models: provider.models }
}

export async function testProvider(input = {}) {
  const body = input ?? {}
  const current = await readSettings(settingsFile())
  const existing = current.providers.find((row) => row.id === body?.id)
  const apiKey = keyForForm(body, existing)
  const startedAt = Date.now()
  const models = await fetchProviderModels({ baseURL: body?.baseURL, apiKey })
  return { count: models.length, ms: Date.now() - startedAt }
}

export async function listCustomProviders() {
  const current = await readSettings(settingsFile())
  return { providers: maskProviders(current.providers) }
}

export async function fetchCustomProviderModels(input = {}) {
  const body = input ?? {}
  const current = await readSettings(settingsFile())
  const existing = current.providers.find((row) => row.id === body?.id)
  const apiKey = keyForForm(body, existing)
  const models = await fetchProviderModels({ baseURL: body?.baseURL, apiKey })
  return { models }
}

export async function saveCustomProvider({ provider: rawProvider } = {}) {
  const provider = rawProvider && typeof rawProvider === 'object' ? rawProvider : {}
  const file = settingsFile()
  const id = typeof provider.id === 'string' ? provider.id.trim() : ''
  const name = String(provider.name ?? '').trim()
  const baseURL = String(provider.baseURL ?? '').trim()
  const models = Array.isArray(provider.models) ? provider.models : []
  if (name === '' || baseURL === '' || models.length === 0) {
    throw failError('自定义模型需要名称、接口地址和至少一个模型 ID')
  }
  if (!/^https?:\/\//i.test(baseURL)) throw failError('接口地址必须以 http:// 或 https:// 开头')
  let saved
  let next = null
  await patchSettings(file, (current) => {
    const existing = current.providers.find((row) => row.id === id)
    const apiKey = typeof provider.apiKey === 'string' && provider.apiKey.trim() !== ''
      ? provider.apiKey.trim()
      : (existing?.apiKey ?? '')
    const kind = provider.kind === undefined || provider.kind === null || provider.kind === ''
      ? existing?.kind
      : provider.kind
    saved = normalizeProviders([{ ...provider, id: id === '' ? undefined : id, apiKey, ...(kind === undefined ? {} : { kind }) }])[0]
    if (saved === undefined) return undefined
    next = [...current.providers.filter((row) => row.id !== saved.id), saved]
    return { providers: next }
  })
  if (saved === undefined || next === null) throw failError('自定义模型配置不完整')
  return { providers: maskProviders(next), saved: maskProviders([saved])[0] }
}

export async function setCustomModelEnabled({ providerId, modelId, enabled } = {}) {
  if (typeof providerId !== 'string' || typeof modelId !== 'string') throw failError('缺少要设置的模型。')
  const file = settingsFile()
  let next = null
  await patchSettings(file, (current) => {
    if (!current.providers.some((row) => row.id === providerId)) return undefined
    next = current.providers.map((row) => row.id !== providerId ? row : {
      ...row,
      models: (row.models ?? []).map((model) => model.id === modelId ? { ...model, enabled: enabled !== false } : model),
    })
    return { providers: next }
  })
  if (next === null) throw failError('这个模型提供商已经不在了。')
  return { providers: maskProviders(next) }
}

export async function deleteCustomProvider({ id }) {
  if (typeof id !== 'string' || id.trim() === '') throw failError('缺少要删除的模型 ID。')
  const file = settingsFile()
  let next = null
  const released = []
  await patchSettings(file, (current) => {
    if (!current.providers.some((row) => row.id === id)) return undefined
    next = current.providers.filter((row) => row.id !== id)
    const roles = { ...current.roles }
    for (const role of MODEL_ROLES) {
      if (roles[role]?.provider === id) {
        delete roles[role]
        released.push(role)
      }
    }
    const image = current.image.provider === id
      ? { ...current.image, provider: AGNES_PROVIDER.id, model: AGNES_IMAGE_MODEL }
      : undefined
    return { roles, image, providers: next }
  })
  if (next === null) throw failError('这个自定义模型已经不在了。')
  return { providers: maskProviders(next), released }
}

export async function changeLibrary({ path }) {
  const file = settingsFile()
  const trimmed = typeof path === 'string' ? path.trim() : ''
  if (trimmed !== '' && !isAbsolute(trimmed)) throw failError('书库目录要写绝对路径。')
  if (trimmed !== '' && await pathExists(trimmed) && !await isDirectory(trimmed)) {
    throw failError('书库目录要是一个文件夹。')
  }
  await patchSettings(file, () => ({ library: trimmed }))
  const resolved = libraryFrom({ library: trimmed }, appConfig())
  return { library: resolved, isDefault: trimmed === '', file: displayPath(file) }
}
