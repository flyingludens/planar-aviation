/**
 * The model runtime for this standalone app. Two routes, both over OpenAI-compatible HTTP:
 *
 *  - The built-in Agnes provider (`provider === 'agnes'`), authenticated by `AGNES_API_KEY` from
 *    the environment or `.env`. A missing key fails immediately with a readable error.
 *  - Custom non-image providers stored in `settings.json` (`custom:` ids), authenticated by their
 *    own `apiKey` and `baseURL`.
 *
 * There is no host fallback: an unknown provider or missing key must throw, never yield an empty
 * stream that callers mistake for "the model said nothing".
 */
import { readSettings } from './settings.js'
import { AGNES_PROVIDER, AGNES_TEXT_MODELS, resolveAgnesKey } from './agnes.js'
import { streamEvents } from './sse.js'

const DEFAULT_TIMEOUT_MS = 180000

const textOf = (content) => (Array.isArray(content)
  ? content.map((part) => (part?.type === 'text' ? String(part.text ?? '') : '')).join('')
  : String(content ?? ''))

function namedError(message, name) {
  const error = new Error(message)
  error.name = name
  return error
}

async function* streamOpenAI(provider, options) {
  const {
    model, messages, system, maxTokens, reasoningEffort, signal, fetchImpl,
  } = options
  if (typeof provider.apiKey !== 'string' || provider.apiKey.trim() === '') {
    throw new Error(`模型服务 ${provider.name} 没有配置 API key。`)
  }
  const apiKey = provider.apiKey.trim()
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const body = {
    model,
    stream: true,
    ...(maxTokens === undefined ? {} : { max_tokens: maxTokens }),
    ...(reasoningEffort !== undefined && reasoningEffort !== null && reasoningEffort !== ''
      ? { reasoning_effort: reasoningEffort }
      : {}),

    messages: [
      ...(system ? [{ role: 'system', content: system }] : []),
      ...(messages ?? []).map((message) => ({ role: message.role, content: textOf(message.content) })),
    ],
  }

  // One internal controller drives fetch and reader.read(), fed by both the user's stop button
  // and our own wall-clock timer. Keeping the two causes apart is what lets us report a timeout
  // as a timeout while letting a manual stop keep its AbortError name.
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  const onExternalAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', onExternalAbort, { once: true })
  }

  const mapError = (error) => {
    if (signal?.aborted) {
      if (error?.name === 'AbortError') return error
      if (signal.reason?.name === 'AbortError') return signal.reason
      return namedError('请求已取消', 'AbortError')
    }
    if (timedOut) return new Error('模型响应超时，请稍后重试')
    return error
  }

  try {
    let response
    try {
      response = await fetchImpl(`${provider.baseURL}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(body),
        signal: controller.signal,
      })
    } catch (error) {
      if (signal?.aborted || timedOut) throw mapError(error)
      throw new Error(`${provider.name} 连接失败：${error?.message ?? error}`, { cause: error })
    }
    if (!response.ok || response.body === null) {
      // A non-2xx usually carries the provider's reason in the body (bad key, unknown model,
      // moderation); "answered HTTP 200" for an empty body tells the writer nothing.
      const detail = await response.text().then((text) => text.trim().slice(0, 300), () => '')
      throw new Error(`${provider.name} 返回 HTTP ${response.status}：${detail === '' ? '响应体为空' : detail}`)
    }
    const reader = response.body.getReader()
    // streamEvents reads through this adapter so a body that ignores abort (a test stream, or a
    // stalled proxy socket) still stops the moment the shared signal fires.
    const boundReader = {
      read: () => new Promise((resolve, reject) => {
        if (controller.signal.aborted) {
          reject(mapError(namedError('请求已取消', 'AbortError')))
          return
        }
        const cleanup = () => controller.signal.removeEventListener('abort', onSignalAbort)
        const onSignalAbort = () => {
          cleanup()
          reject(mapError(namedError('请求已取消', 'AbortError')))
        }
        controller.signal.addEventListener('abort', onSignalAbort, { once: true })
        reader.read().then(
          (result) => { cleanup(); resolve(result) },
          (error) => { cleanup(); reject(error) },
        )
      }),
      cancel: () => reader.cancel(),
    }
    for await (const event of streamEvents(boundReader)) yield event
  } catch (error) {
    throw mapError(error)
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onExternalAbort)
  }
}

export function createModelRuntime({ settingsFile, fetchImpl = fetch, timeoutMs } = {}) {
  const customProviders = async () => (await readSettings(settingsFile)).providers ?? []
  const findProvider = async (id) => (await customProviders()).find((provider) => provider.id === id && provider.kind !== 'image')
  return {
    async listProviders() {
      const custom = (await customProviders())
        .filter((provider) => provider.kind !== 'image')
        .map((provider) => ({ id: provider.id, name: provider.name }))
      return [
        { id: AGNES_PROVIDER.id, name: AGNES_PROVIDER.name },
        ...custom,
      ]
    },
    async listModels(providerId) {
      if (providerId === AGNES_PROVIDER.id) return AGNES_TEXT_MODELS
      const custom = await findProvider(providerId)
      if (custom !== undefined) return custom.models.filter((model) => model.enabled !== false)
      return []
    },
    async resolveModelInfo() {
      // 独立 HTTP 模型服务不暴露模型元信息
      return {}
    },
    async *stream(options) {
      if (options.provider === AGNES_PROVIDER.id) {
        const apiKey = await resolveAgnesKey()
        if (apiKey !== undefined) {
          yield* streamOpenAI({ ...AGNES_PROVIDER, apiKey }, { ...options, fetchImpl, timeoutMs: options.timeoutMs ?? timeoutMs })
          return
        }
        throw new Error('未配置 AGNES_API_KEY。请在系统环境变量中设置 AGNES_API_KEY，或在应用数据目录 / ~/.dsh 的 .env 文件中写入 AGNES_API_KEY=你的密钥后重试。')
      }
      const custom = await findProvider(options.provider)
      if (custom !== undefined) {
        yield* streamOpenAI(custom, { ...options, fetchImpl, timeoutMs: options.timeoutMs ?? timeoutMs })
        return
      }
      throw new Error(`未配置模型服务商：${options.provider}`)
    },
  }
}
