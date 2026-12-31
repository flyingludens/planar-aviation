/**
 * The panel's own event log: one JSON Lines file in the plugin's home directory.
 *
 * The writer's only window into a model failure used to be the error line in the composer, which
 * vanished with the next attempt — an UNKNOWN code with nothing around it cannot be diagnosed.
 * Every model call and every picture request appends one line here: what ran, on which provider,
 * how long it took, and how it ended. The log answers "does this happen on one action or on all
 * of them, on one model or on every model" — the two questions a bare UNKNOWN code cannot.
 *
 * Appends are serialised in io.js (nsh fs has no append mode; appendLine serialises read-modify-write
 * by path and writes atomically via rename) and compacted on write, so the log cannot grow without
 * bound. Compaction triggers on the file's real byte size passing COMPACT_AT
 * (~256 KB), which also catches an oversized file left by an earlier process. Compaction rewrites
 * the file to the newest KEEP lines (~400 × ~150 bytes, so ~60 KB) through the atomic write.
 *
 * Every append and every compaction runs through ONE queue. Compaction is a read-modify-write of
 * the whole file: letting an append land between its read and its rename would have the rename
 * write back a snapshot without that line, which is silent loss of exactly the record someone is
 * looking for.
 */
import { appendLine, readTextFile, sizeOf, writeFileAtomic } from './io.js'

/** How many lines the log keeps. A line is ~150 bytes, so a compacted file is ~60 KB. */
const KEEP = 400
/** Compact once the log file itself exceeds this many bytes on disk. */
const COMPACT_AT = 256 * 1024

export function createEventLog(file) {
  /** The tail of the write queue: every append and every compaction waits for its predecessor. */
  let queue = Promise.resolve()
  const compact = async () => {
    const text = await readTextFile(file)
    if (text === undefined) return
    const lines = text.split('\n').filter((line) => line.trim() !== '')
    if (lines.length > KEEP) await writeFileAtomic(file, lines.slice(-KEEP).join('\n') + '\n')
  }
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
          await appendLine(file, JSON.stringify({ time: Date.now(), ...event }))
          // Checked inside the same queue as appends: no line can land between the size check and
          // compact()'s read-modify-write, and after a rewrite the size drops below COMPACT_AT.
          const size = await sizeOf(file)
          if (size !== undefined && size > COMPACT_AT) {
            await compact()
          }
        })
      } catch { return }
    },
    /** The most recent `limit` events, oldest first. A torn line is skipped, not fatal. */
    async read(limit = 200) {
      const text = await readTextFile(file)
      if (text === undefined) return []
      const lines = text.split('\n').filter((line) => line.trim() !== '')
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
