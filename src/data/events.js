/**
 * The panel's own event log: one JSON Lines file in the plugin's home directory.
 *
 * The writer's only window into a model failure used to be the error line in the composer, which
 * vanished with the next attempt — an UNKNOWN code with nothing around it cannot be diagnosed.
 * Every model call and every picture request appends one line here: what ran, on which provider,
 * how long it took, and how it ended. The log answers "does this happen on one action or on all
 * of them, on one model or on every model" — the two questions a bare UNKNOWN code cannot.
 *
 * The file is appended to and compacted on write, so it cannot grow without bound. The real
 * ceiling is COMPACT_AT plus the line that crossed it (~256 KB); compaction then rewrites the file
 * to the newest KEEP lines (~400 × ~150 bytes, so ~60 KB), through the atomic write, so a reader
 * never sees a half-trimmed file.
 *
 * Every append and every compaction runs through ONE queue. Compaction is a read-modify-write of
 * the whole file: letting an append land between its read and its rename would have the rename
 * write back a snapshot without that line, which is silent loss of exactly the record someone is
 * looking for.
 */
import { appendLine, readTextFile, writeFileAtomic } from './io.js'

/** How many lines the log keeps. A line is ~150 bytes, so a compacted file is ~60 KB. */
const KEEP = 400
/** Compact once this many BYTES have been appended since the last compaction. */
const COMPACT_AT = 256 * 1024

export function createEventLog(file) {
  let appended = 0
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
          appended += await appendLine(file, JSON.stringify({ time: Date.now(), ...event }) + '\n')
          if (appended >= COMPACT_AT) {
            // Inside the queue, so no append can interleave with the read-modify-write. The
            // counter resets only once the rewrite landed: a failed compaction keeps it high, so
            // the next record tries again instead of waiting for another 256 KB.
            await compact()
            appended = 0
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
