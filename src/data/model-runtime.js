/**
 * The model runtime the shared service talks to.
 *
 * Two sources, one interface: providers the writer configured in the plugin's settings file and
 * the host's own `ctx.llm`. A role that names a `custom:` provider is served over plain
 * OpenAI-compatible HTTP; every other role is handed to the host unchanged. This is the whole
 * "independent in DSH, host by default" rule — no mode switch, just which provider the selection
 * names.
 */
import { readSettings } from './settings.js'
import { AGNES_PROVIDER, AGNES_TEXT_MODELS, resolveAgnesKey } from './agnes.js'
// ONE finish-reason table for both runtimes. It used to be copied here, and the copy and the one
// in `sse.js` disagreed: a `content_filter` reply was a failure on this path and a finished
// answer on the standalone one.
import { finishReasonOf } from './sse.js'

const textOf = (content) => (Array.isArray(content)
  ? content.map((part) => (part?.type === 'text' ? String(part.text ?? '') : '')).join('')
  : String(content ?? ''))

/** A frame separator: SSE ends a frame with a blank line, written LF or CRLF. */
const FRAME_SEP = /\r?\n\r?\n/


async function* streamOpenAI(provider, { model, messages, system, maxTokens, signal, fetchImpl }) {
  if (typeof provider.apiKey !== 'string' || provider.apiKey.trim() === '') {
    throw new Error(`模型服务 ${provider.name} 没有配置 API key。`)
  }
  const apiKey = provider.apiKey.trim()
  const body = {
    model,
    stream: true,
    ...(maxTokens === undefined ? {} : { max_tokens: maxTokens }),
    messages: [
      ...(system ? [{ role: 'system', content: system }] : []),
      ...(messages ?? []).map((message) => ({ role: message.role, content: textOf(message.content) })),
    ],
  }
  let response
  try {
    response = await fetchImpl(`${provider.baseURL}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
      signal,
    })
  } catch (error) {
    throw new Error(`${provider.name} 连接失败：${error?.message ?? error}`, { cause: error })
  }
  if (!response.ok || response.body === null) {
    // Two different failures, told apart: a non-2xx usually carries the provider's reason in the
    // body (bad key, unknown model, moderation), and "answered HTTP 200" for an empty body tells
    // the writer nothing.
    const detail = await response.text().then((text) => text.trim().slice(0, 300), () => '')
    throw new Error(`${provider.name} 返回 HTTP ${response.status}：${detail === '' ? '响应体为空' : detail}`)
  }
  const reader = response.body.getReader()
  const decoder = new globalThis.TextDecoder()
  let buffer = ''
  let finishSent = false
  /** Complete frames in the buffer; `final` also takes the unterminated tail. */
  const takeFrames = (final) => {
    const frames = []
    let match = FRAME_SEP.exec(buffer)
    while (match !== null) {
      frames.push(buffer.slice(0, match.index))
      buffer = buffer.slice(match.index + match[0].length)
      match = FRAME_SEP.exec(buffer)
    }
    // A stream that ends without its blank line still has one last frame worth reading.
    if (final && buffer.trim() !== '') {
      frames.push(buffer)
      buffer = ''
    }
    return frames
  }
  try {
    while (true) {
      const { value, done } = await reader.read()
      // The flush matters at the end: a multi-byte character split across two chunks is only
      // decoded once the stream says there is no more.
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true })
      for (const frame of takeFrames(done)) {
        for (const line of frame.split(/\r?\n/)) {
          if (!line.startsWith('data:')) continue
          const payload = line.slice(5).trim()
          if (payload === '[DONE]') continue
          let event
          try { event = JSON.parse(payload) } catch { continue }
          const text = event?.choices?.[0]?.delta?.content
          if (typeof text === 'string' && text !== '') yield { type: 'text-delta', text }
          const reason = event?.choices?.[0]?.finish_reason
          if (typeof reason === 'string' && reason !== '' && !finishSent) {
            finishSent = true
            yield { type: 'finish', reason: finishReasonOf(reason) }
          }
        }
      }
      if (done) break
    }
  } finally {
    // A caller that stops reading (the user cancelled, a route only wanted the first frames) must
    // not leave the socket open: the body is cancelled here, and a failure to cancel is not worth
    // masking whatever ended the loop.
    await reader.cancel().catch(() => {})
  }
  if (!finishSent) yield { type: 'finish', reason: { kind: 'stop' } }
}

export function createModelRuntime({ host, settingsFile, fetchImpl = fetch }) {
  const hostRuntime = host ?? {}
  const customProviders = async () => (await readSettings(settingsFile)).providers ?? []
  const findProvider = async (id) => (await customProviders()).find((provider) => provider.id === id && provider.kind !== 'image')
  const hostProviders = async () => {
    const list = typeof hostRuntime.listProviders === 'function' ? await hostRuntime.listProviders() : []
    return Array.isArray(list) ? list : []
  }
  return {
    async listProviders() {
      const custom = (await customProviders())
        .filter((provider) => provider.kind !== 'image')
        .map((provider) => ({ id: provider.id, name: provider.name }))
      const base = await hostProviders()
      // Agnes is always the built-in entry. A host row with the same id is dropped: two Agnes
      // groups would let the writer pick a provider the host may not actually have an adapter
      // for, which is exactly the NO_ADAPTER failure this replaces.
      return [
        { id: AGNES_PROVIDER.id, name: AGNES_PROVIDER.name },
        ...custom,
        ...base.filter((provider) => provider?.id !== AGNES_PROVIDER.id),
      ]
    },
    async listModels(providerId) {
      if (providerId === AGNES_PROVIDER.id) return AGNES_TEXT_MODELS
      const custom = await findProvider(providerId)
      if (custom !== undefined) return custom.models.filter((model) => model.enabled !== false)
      if (typeof hostRuntime.listModels === 'function') {
        // The host is not the settings file: a row it returns may not be a list at all, and the
        // caller's very next step is `.map` on it.
        const list = await hostRuntime.listModels(providerId)
        return Array.isArray(list) ? list : []
      }
      return []
    },
    async resolveModelInfo(providerId, model) {
      // A standalone provider exposes only ids and names, not the reasoning levels or token
      // limits a host adapter may know. Ask the host when one is present; otherwise answer {},
      // so the UI hides the effort axis instead of inventing levels.
      if (typeof hostRuntime.resolveModelInfo === 'function') return hostRuntime.resolveModelInfo(providerId, model)
      if (typeof hostRuntime.resolveModel === 'function') return hostRuntime.resolveModel(providerId, model)
      return {}
    },
    async *stream(options) {
      if (options.provider === AGNES_PROVIDER.id) {
        const apiKey = await resolveAgnesKey()
        if (apiKey !== undefined) {
          yield* streamOpenAI({ ...AGNES_PROVIDER, apiKey }, { ...options, fetchImpl })
          return
        }
        // A host that already routes Agnes can still answer when this process has no key of its
        // own (tests and a profile-managed key both look like this). With no host adapter, the
        // missing key is the real error.
        if (typeof hostRuntime.stream !== 'function') throw new Error(`${AGNES_PROVIDER.apiKeyEnv} is not set`)
      }
      const custom = await findProvider(options.provider)
      if (custom !== undefined) {
        yield* streamOpenAI(custom, { ...options, fetchImpl })
        return
      }
      if (String(options.provider).startsWith('custom:')) {
        throw new Error(`custom provider ${options.provider} is not configured`)
      }
      if (typeof hostRuntime.stream !== 'function') throw new Error('no model runtime is available')
      yield* hostRuntime.stream(options)
    },
  }
}
