/**
 * Standalone web search for the side chat's single search round.
 *
 * DSH supplied this through the host's web service. The native app has no host to ask, so it
 * reads the public HTML results page itself. The page is untrusted data: only the result title,
 * URL and snippet are extracted, and a failed or unparsable page answers with no results.
 */
const SEARCH_ENDPOINT = 'https://www.bing.com/search'
const SEARCH_TIMEOUT_MS = 10000

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

function decodeEntities(text) {
  return String(text ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body) => {
    const lower = String(body).toLowerCase()
    if (lower.startsWith('#x')) return String.fromCodePoint(Number.parseInt(lower.slice(2), 16))
    if (lower.startsWith('#')) return String.fromCodePoint(Number.parseInt(lower.slice(1), 10))
    return ENTITIES[lower] ?? whole
  })
}

function plainText(html) {
  return decodeEntities(String(html ?? '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
}

/** Parse the organic result list of a Bing HTML answer into the shape searchOnce reads. */
export function parseSearchResults(html, maxResults = 5) {
  const results = []
  const blocks = String(html ?? '').match(/<li class="b_algo"[\s\S]*?<\/li>/gi) ?? []
  for (const block of blocks) {
    if (results.length >= maxResults) break
    const anchor = /<h2[^>]*>[\s\S]*?<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(block)
    if (anchor === null) continue
    const url = decodeEntities(anchor[1])
    const title = plainText(anchor[2])
    if (url === '' || title === '') continue
    const paragraph = /<p[^>]*>([\s\S]*?)<\/p>/i.exec(block)
    const snippet = paragraph === null ? '' : plainText(paragraph[1])
    results.push({ title, url, snippet })
  }
  return results
}

export function createWebSearch({ fetchImpl = fetch, timeoutMs = SEARCH_TIMEOUT_MS } = {}) {
  return {
    async search({ query, maxResults = 5 }, signal) {
      const url = `${SEARCH_ENDPOINT}?q=${encodeURIComponent(String(query ?? ''))}&setlang=zh-Hans`
      const controller = signal === undefined ? new globalThis.AbortController() : undefined
      const timer = controller === undefined
        ? undefined
        : globalThis.setTimeout(() => controller.abort(), timeoutMs)
      try {
        const response = await fetchImpl(url, {
          headers: { accept: 'text/html', 'user-agent': 'Mozilla/5.0 (compatible; planar-aviation)' },
          signal: signal ?? controller.signal,
        })
        if (!response.ok) throw new Error(`search endpoint returned HTTP ${response.status}`)
        const html = await response.text()
        return { sources: parseSearchResults(html, maxResults) }
      } catch (error) {
        if (error?.name === 'AbortError') throw new Error('搜索超时')
        throw error
      } finally {
        if (timer !== undefined) globalThis.clearTimeout(timer)
      }
    },
  }
}
