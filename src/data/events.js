/**
 * The panel's own event log: one JSON Lines file in the app data directory.
 *
 * Every model call, picture request, save and snapshot appends one line here. Appends are
 * serialised through ONE queue per log and written atomically. The current text is kept in memory
 * for the lifetime of this log instance: nsh's fs module has no append mode, so a write always
 * replaces the file, and re-reading the whole log before every append doubled the I/O. The log
 * stays bounded: once its byte size exceeds COMPACT_AT (~256 KB), the same queued write keeps the
 * newest KEEP lines instead of the full text.
 *
 * Compaction runs in the same queue as appends, so no line can land between a size check and a
 * rewrite. The in-memory text is only trusted for this process's own log instance; callers that
 * need the file as it is on disk (read()) still read from disk.
 */
import { readTextFile, writeFileAtomic } from './io.js'

/** How many lines the log keeps. A line is ~150 bytes, so a compacted file is ~60 KB. */
const KEEP = 400
/** Compact once the log file itself exceeds this many bytes on disk. */
const COMPACT_AT = 256 * 1024

export function createEventLog(file) {
  /** The tail of the write queue: every append and every compaction waits for its predecessor. */
  let queue = Promise.resolve()
  /** Current file text once loaded; null until the first record reads the file. */
  let cachedText = null
  let cachedBytes = 0
  const byteLength = (text) => (typeof Buffer !== "undefined" && typeof Buffer.byteLength === "function" ? Buffer.byteLength(text, "utf8") : new TextEncoder().encode(text).length)
  const serialized = (task) => {
    const run = queue.then(task, task)
    // The queue keeps running after a failed task: one bad write must not stop the log for good.
    queue = run.then(() => {}, () => {})
    return run
  }
  return {
    /** Append one event. A logging failure is swallowed: the log must never break the call it logs. */
    async record(event) {
      try {
        await serialized(async () => {
          if (cachedText === null) {
            cachedText = (await readTextFile(file)) ?? ""
            cachedBytes = byteLength(cachedText)
          }
          const line = JSON.stringify({ time: Date.now(), ...event })
          let next = cachedText + line + "\n"
          let nextBytes = cachedBytes + byteLength(line) + 1
          if (nextBytes > COMPACT_AT) {
            const lines = next.split("\n").filter((row) => row.trim() !== "")
            if (lines.length > KEEP) {
              next = lines.slice(-KEEP).join("\n") + "\n"
              nextBytes = byteLength(next)
            }
          }
          await writeFileAtomic(file, next)
          cachedText = next
          cachedBytes = nextBytes
        })
      } catch { return }
    },
    /** The most recent `limit` events, oldest first. A torn line is skipped, not fatal. */
    async read(limit = 200) {
      const text = await readTextFile(file)
      if (text === undefined) return []
      const lines = text.split("\n").filter((line) => line.trim() !== "")
      // A limit of 0 is "none", not "all of them" — `slice(-0)` is `slice(0)`.
      const keep = Number.isFinite(limit) ? Math.max(0, Math.trunc(limit)) : lines.length
      if (keep === 0) return []
      const out = []
      for (const line of lines.slice(-keep)) {
        try { out.push(JSON.parse(line)) } catch { /* skip */ }
      }
      return out
    },
  }
}
