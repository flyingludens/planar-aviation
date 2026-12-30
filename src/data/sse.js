/**
 * Reading an OpenAI-compatible SSE body, one event at a time.
 *
 * Two runtimes have this stream: the DSH plugin talks to the host's model service
 * (`lib/model-runtime.js`), the standalone app talks to an endpoint it configures itself
 * (`electron/provider.js`). They must agree on framing, because the failure mode of disagreeing
 * is silence — a stream that never frames yields an empty answer and a fake `finish`.
 *
 * The rules, in one place:
 *
 *  - Frames are separated by a blank line. Both `\n\n` and `\r\n\r\n` occur in the wild (proxies
 *    and gateways rewrite line endings), so CRLF is normalised before scanning.
 *  - `data:` lines carry the payload; `[DONE]` ends the stream; a line that is not JSON is
 *    skipped rather than thrown, because endpoints interleave comments and keep-alives.
 *  - `finish_reason` maps through ONE table (`FINISH_KINDS`), shared with `model-runtime.js`:
 *    `length` means the answer was cut off, and anything that is not `stop`/`max-tokens` means
 *    there is no usable text.
 *  - The reader is always cancelled: a consumer that stops early leaves the connection open
 *    otherwise, and a long-running process accumulates those.
 */

/**
 * The finish reasons an OpenAI-compatible stream can report, in this app's vocabulary.
 *
 * ONE table for both runtimes. It used to exist twice: `model-runtime.js` mapped
 * `content_filter` to `content-filter`, while this file recognised only `stop` and `length` and
 * let everything else fall through to the end-of-stream default of `stop` — so the same filtered
 * answer was a failure in the DSH plugin and a finished reply in the standalone app.
 *
 * Anything that is not `stop` and not `max-tokens` means there is no usable text; that rule lives
 * in `streamText`, which reads these kinds.
 */
export const FINISH_KINDS = {
  stop: 'stop',
  length: 'max-tokens',
  content_filter: 'content-filter',
  tool_calls: 'tool-calls',
  function_call: 'function-call',
}

/**
 * The reason object for one provider word.
 *
 * An unlisted word is still reported, as `reported`, rather than being rewritten as a clean stop:
 * a gateway inventing `eos` or answering `error` is a fact about the answer, and calling it `stop`
 * made a half reply look complete.
 */
export function finishReasonOf(reason) {
  const kind = FINISH_KINDS[reason]
  return kind === undefined ? { kind: 'stop', reported: String(reason) } : { kind }
}

/** The text of a `delta`, whose `content` may be a string or an array of parts. */
function textOf(delta) {
  const content = delta?.content
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content.map((part) => (typeof part?.text === 'string' ? part.text : '')).join('')
}

/**
 * The events one SSE frame carries.
 *
 * A frame is `data: {...}` on one or more lines; anything else is a comment or a keep-alive.
 * `{ kind: 'stop' }` / `{ kind: 'max-tokens' }` is reported as the app's finish reason.
 */
function eventsOfFrame(frame) {
  const events = []
  for (const line of frame.split('\n')) {
    if (!line.startsWith('data:')) continue
    const payload = line.slice(5).trim()
    if (payload === '' || payload === '[DONE]') continue
    let parsed
    try { parsed = JSON.parse(payload) } catch { continue }
    const text = textOf(parsed?.choices?.[0]?.delta)
    if (text !== '') events.push({ type: 'text-delta', text })
    const reason = parsed?.choices?.[0]?.finish_reason
    if (typeof reason === 'string' && reason !== '') {
      events.push({ type: 'finish', reason: finishReasonOf(reason) })
    }
  }
  return events
}

/**
 * Yield `{ type: 'text-delta', text }` and exactly one `{ type: 'finish', reason }`.
 *
 * The trailing `finish` is synthesised when the endpoint never named one: a consumer waiting for
 * it would otherwise hang on a body that was cut off.
 */
export async function* streamEvents(reader) {
  const decoder = new globalThis.TextDecoder()
  let buffer = ''
  let finishSent = false
  const drain = (frame) => {
    const events = eventsOfFrame(frame)
    if (events.some((event) => event.type === 'finish')) finishSent = true
    return events
  }
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      // Accumulate FIRST, then normalise. Normalising each chunk on its own never collapses a
      // CRLF whose `\r` ends one chunk and whose `\n` starts the next, so a gateway that writes
      // in that pattern produced no frame separator at all: every event stayed buffered until the
      // body closed and then arrived in one batch, which on the standalone app looks like the
      // model thinking for a long time and then answering all at once.
      buffer += decoder.decode(value, { stream: true })
      buffer = buffer.replace(/\r\n/g, '\n')
      let at = buffer.indexOf('\n\n')
      while (at >= 0) {
        const frame = buffer.slice(0, at)
        buffer = buffer.slice(at + 2)
        for (const event of drain(frame)) yield event
        at = buffer.indexOf('\n\n')
      }
    }
    // The decoder may hold bytes for a multi-byte character, and the last frame may arrive
    // without its terminating blank line. Both belong to the answer.
    buffer = (buffer + decoder.decode()).replace(/\r\n/g, '\n')
    if (buffer.trim() !== '') for (const event of drain(buffer)) yield event
  } finally {
    await reader.cancel().catch(() => {})
  }
  if (!finishSent) yield { type: 'finish', reason: { kind: 'stop' } }
}
