/**
 * Reading the model catalogue of a writer-supplied OpenAI-compatible endpoint.
 *
 * The page should not ask the writer to type model ids by hand: the endpoint already publishes
 * them at /models. This module is the one place that knows the request shape, the two common
 * response envelopes, and the timeout; routes and tests call it with an injected fetch.
 *
 * The address is the writer's own, typed on the model page, and a local server on 127.0.0.1
 * (Ollama, LM Studio, llama.cpp) is a first-class target — so loopback and private hosts are
 * allowed on purpose. Refusing them would remove the main reason this feature exists, and the
 * value never comes from third-party content: no response body, model name or file ever decides
 * where the next request goes.
 */
export async function fetchProviderModels({ baseURL, apiKey, fetchImpl = fetch, timeoutMs = 15000 }) {
  const base = String(baseURL ?? '').trim().replace(/\/+$/, '')
  if (!/^https?:\/\//i.test(base)) throw new Error('接口地址必须以 http:// 或 https:// 开头')
  // A key of `undefined` or of spaces is no key: sending `Bearer undefined` turns "not configured
  // yet" into a 401 that reads like a wrong key.
  const hasKey = typeof apiKey === 'string' && apiKey.trim() !== ''
  const controller = new globalThis.AbortController()
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetchImpl(`${base}/models`, {
      headers: {
        ...(hasKey ? { authorization: `Bearer ${apiKey.trim()}` } : {}),
        accept: 'application/json',
      },
      signal: controller.signal,
    })
    if (!response.ok) {
      // The provider usually says why in the body (invalid key, unknown model, quota). Keeping a
      // slice of it is the difference between a fixable message and a bare status code.
      const detail = await response.text().then((text) => text.trim().slice(0, 200), () => '')
      throw new Error(`模型接口返回 HTTP ${response.status}${detail === '' ? '' : `：${detail}`}`)
    }
    const body = await response.json()
    const rows = rowsOf(body)
    const models = []
    const seen = new Set()
    for (const row of rows) {
      const id = typeof row === 'string' ? row : String(row?.id ?? row?.model ?? '')
      if (id === '' || seen.has(id)) continue
      seen.add(id)
      const name = typeof row === 'string' ? row : String(row?.name ?? row?.id ?? id)
      models.push({ id, name })
    }
    if (models.length === 0) throw new Error('接口没有返回任何模型')
    return models
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('读取模型列表超时', { cause: error })
    throw new Error(`无法读取模型列表：${error?.message ?? error}`, { cause: error })
  } finally {
    globalThis.clearTimeout(timer)
  }
}

/** The model rows of the three envelopes a /models answer uses: a bare list, `data`, `models`. */
function rowsOf(body) {
  if (Array.isArray(body)) return body
  if (Array.isArray(body?.data)) return body.data
  if (Array.isArray(body?.models)) return body.models
  return []
}
