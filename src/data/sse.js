/**
 * Reading an OpenAI-compatible SSE body, one event at a time. This is the only SSE parser in the
 * app: `model-runtime.js` streams both Agnes and custom providers through `streamEvents`.
 *
 * The rules, in one place:
 *
 *  - Frames are separated by a blank line. Both `\n\n` and `\r\n\r\n` occur in the wild (proxies
 *    and gateways rewrite line endings), and either byte may land in a different network chunk,
 *    so CRLF is normalised on the whole buffer after each chunk is appended.
 *  - `data:` lines carry the payload (multiple `data:` lines of one frame are joined by newline);
 *    `[DONE]` ends the stream immediately; a line that is not JSON is skipped rather than thrown,
 *    because endpoints interleave comments and keep-alives. A JSON `error` field is a failure.
 *  - `finish_reason` maps through `FINISH_KINDS`: `length` means the answer was cut off, and
 *    anything that is not `stop`/`max-tokens` means there is no usable text.
 *  - At most one `finish` event is produced for the whole stream.
 *  - The reader is always cancelled: a consumer that stops early leaves the connection open
 *    otherwise, and a long-running process accumulates those.
 */

/**
 * The finish reasons an OpenAI-compatible stream can report, in this app's vocabulary.
 *
 * ONE table for every caller, so a `content_filter` reply is mapped the same way on every route.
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

function errorMessageOf(error) {
  if (error === undefined || error === null) return undefined
  const message = typeof error === 'string' ? error : error?.message
  if (typeof message === 'string' && message !== '') return message
  try { return JSON.stringify(error) || '模型服务返回错误' } catch { return '模型服务返回错误' }
}

/**
 * The events one SSE frame carries, and whether the frame ended the stream with `[DONE]`.
 *
 * Spec-compliant frames join multiple `data:` lines with a newline. A few gateways send separate
 * JSON objects on separate `data:` lines instead, so when the joined text is not JSON we retry
 * line by line rather than dropping the frame's text.
 */
function readFrame(frame) {
  const payloads = frame.split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim())
    .filter((payload) => payload !== '')
  if (payloads.length === 0) return { events: [], done: false }
  if (payloads.includes('[DONE]')) return { events: [], done: true }

  const parsedList = []
  try {
    parsedList.push(JSON.parse(payloads.join('\n')))
  } catch {
    for (const payload of payloads) {
      try { parsedList.push(JSON.parse(payload)) } catch { /* non-JSON keep-alive or comment */ }
    }
  }

  const events = []
  for (const parsed of parsedList) {
    const errorMessage = errorMessageOf(parsed?.error)
    if (errorMessage !== undefined) throw new Error(errorMessage)
    const text = textOf(parsed?.choices?.[0]?.delta)
    if (text !== '') events.push({ type: 'text-delta', text })
    const reason = parsed?.choices?.[0]?.finish_reason
    if (typeof reason === 'string' && reason !== '') {
      events.push({ type: 'finish', reason: finishReasonOf(reason) })
    }
  }
  return { events, done: false }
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
  let sawDone = false
  try {
    while (!sawDone) {
      const { value, done } = await reader.read()
      // Accumulate FIRST, then normalise. Normalising each chunk on its own never collapses a
      // CRLF whose `\r` ends one chunk and whose `\n` starts the next, so a gateway that writes
      // in that pattern produced no frame separator at all: every event stayed buffered until the
      // body closed and then arrived in one batch, which on the standalone app looks like the
      // model thinking for a long time and then answering all at once.
      // A trailing lone `\r` is left untouched until the next chunk proves whether `\n` follows.
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true })
      buffer = buffer.replace(/\r\n/g, '\n')
      if (done) {
        // The last frame may arrive without its terminating blank line.
        if (buffer.trim() !== '') {
          const { events } = readFrame(buffer)
          for (const event of events) {
            if (event.type === 'finish' && finishSent) continue
            if (event.type === 'finish') finishSent = true
            yield event
          }
        }
        break
      }
      let at = buffer.indexOf('\n\n')
      while (at >= 0 && !sawDone) {
        const frame = buffer.slice(0, at)
        buffer = buffer.slice(at + 2)
        const result = readFrame(frame)
        for (const event of result.events) {
          if (event.type === 'finish' && finishSent) continue
          if (event.type === 'finish') finishSent = true
          yield event
        }
        // [DONE] stops the loop at once: no further reader.read(), and finally cancels the body.
        if (result.done) sawDone = true
        at = buffer.indexOf('\n\n')
      }
    }
  } finally {
    try { await reader.cancel() } catch { /* cancelling an ended or errored body may reject */ }
  }
  if (!finishSent) yield { type: 'finish', reason: { kind: 'stop' } }
}
