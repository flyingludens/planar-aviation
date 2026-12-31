/**
 * Runtime context for the domain modules: where settings/events live, and how model calls are made.
 *
 * Default settings stay at ~/.dsh/storywriting/settings.json. `setRuntimeSettingsPath` redirects the
 * settings file (and with it the default library, prompts.json and events.jsonl) so tests never touch
 * a real user home.
 */
import { dirname, join } from 'path'
import {
  MODEL_ROLES, libraryFrom, readSettings, resolveModelSelection, selectionOf, settingsPath,
} from './settings.js'
import { agnesDefaultModel } from './agnes.js'
import { createEventLog } from './events.js'
import { createModelRuntime } from './model-runtime.js'
import { createWebSearch } from './web-search.js'

import nshManifest from '../../nsh.json'

export const APP_VERSION = String(nshManifest?.version || '0.1.0')

const nullProvider = {
  async listProviders() { return [] },
  async listModels() { return [] },
  async resolveModelInfo() { return {} },
  async *stream() {},
}

let settingsPathOverride
let cachedEvents
let cachedRuntime
let cachedWeb
let runtimeFetch

export function setRuntimeSettingsPath(file) {
  if (typeof file !== 'string' || file.trim() === '') throw failError('settingsPath 要写非空文件路径。')
  settingsPathOverride = file
  cachedEvents = undefined
  cachedRuntime = undefined
  cachedWeb = undefined
}

/** 测试注入网络实现；生产默认用全局 fetch。 */
export function setRuntimeFetch(fetchImpl) {
  if (typeof fetchImpl !== 'function') throw failError('fetchImpl 要传函数。')
  runtimeFetch = fetchImpl
  cachedRuntime = undefined
  cachedWeb = undefined
}

export function resetRuntimeFetch() {
  runtimeFetch = undefined
  cachedRuntime = undefined
  cachedWeb = undefined
}

export function resetRuntimeSettingsPath() {
  settingsPathOverride = undefined
  cachedEvents = undefined
  cachedRuntime = undefined
  cachedWeb = undefined
}

export function settingsFile() {
  return settingsPathOverride ?? settingsPath({})
}

export function appConfig() {
  return { version: APP_VERSION, settingsPath: settingsFile() }
}

export async function currentLibrary() {
  return libraryFrom(await readSettings(settingsFile()), appConfig())
}

function eventLog() {
  const file = join(dirname(settingsFile()), 'events.jsonl')
  if (cachedEvents?.file !== file) {
    cachedEvents = { file, log: createEventLog(file) }
  }
  return cachedEvents.log
}

export function record(event) {
  return eventLog().record(event)
}

export function logModel(event) {
  return eventLog().record(event)
}

export async function listEvents() {
  return { events: await eventLog().read(200) }
}

/** Turn any thrown value (or route failure text) into an Error with a readable message and optional code. */
export function failError(message, code) {
  if (message instanceof Error && code === undefined) return message
  const err = new Error(message instanceof Error ? message.message : messageText(message))
  if (typeof code === 'string' && code !== '') err.code = code
  return err
}

function messageText(message) {
  if (message === null || message === undefined) return ''
  if (typeof message !== 'object') return String(message)
  try {
    const encoded = JSON.stringify(message)
    return typeof encoded === 'string' ? encoded : ''
  } catch {
    return 'unreadable error'
  }
}

export function getModelRuntime() {
  const file = settingsFile()
  if (cachedRuntime?.file !== file) {
    cachedRuntime = {
      file,
      runtime: createModelRuntime({
        host: nullProvider,
        settingsFile: file,
        ...(runtimeFetch === undefined ? {} : { fetchImpl: runtimeFetch }),
      }),
    }
  }
  return cachedRuntime.runtime
}

export function modelCtx() {
  if (cachedWeb === undefined) {
    cachedWeb = createWebSearch(runtimeFetch === undefined ? {} : { fetchImpl: runtimeFetch })
  }
  return {
    llm: getModelRuntime(),
    get: (name) => (name === 'web' ? cachedWeb : undefined),
  }
}

export async function selectionFor(role, stored) {
  const defaults = { provider: 'agnes', model: agnesDefaultModel(role) }
  const roles = stored ?? (await readSettings(settingsFile())).roles
  return resolveModelSelection(defaults, roles, role)
}

export async function rolesOf() {
  const stored = (await readSettings(settingsFile())).roles
  const picked = await Promise.all(MODEL_ROLES.map((role) => selectionFor(role, stored)))
  const roles = {}
  MODEL_ROLES.forEach((role, index) => { roles[role] = selectionOf(picked[index]) })
  return roles
}

export function overviewBudget() {
  return 2000
}
