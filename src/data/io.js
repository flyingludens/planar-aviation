/**
 * The one module that touches the filesystem.
 *
 * Every other module in `lib/` names FILES and their MEANING (which file, what a corrupt file
 * means); this module owns the FILESYSTEM MECHANICS and their invariants, so each invariant is
 * stated once:
 *
 *  - `writeFileAtomic` — a reader sees the old bytes or the new bytes, never a partial write.
 *    The temp file lives in the target's own directory (same volume, so the rename cannot
 *    degrade into a copy) and is removed if anything fails.
 *  - `readTextFile` / `readBytesFile` / `modifiedTime` / `listDir` — a
 *    MISSING thing is `undefined`, not an exception: "the file is not there" is a normal state
 *    every caller handles, while every other error is real and propagates. "Missing" is exactly
 *    two codes, `ENOENT` and `ENOTDIR` (a path component is not a directory), and they are
 *    decided in one place (`orUndefined`) so the rule cannot drift between functions.
 *  - `pathExists` — the same rule as a boolean: `false` for a missing path, every other error
 *    propagates. A permission error reported as "does not exist" is how a caller ends up
 *    overwriting data it was never allowed to read.
 *  - `appendLine` — creates the parent directory, because a first append to a fresh home is the
 *    normal case, not a failure to recover from.
 *
 * Only this module imports the filesystem; every other module goes through it.
 */
import { lstat, mkdir, readFile, readdir, rename, rmdir, stat, unlink, writeFile } from 'fs/promises'
import { dirname, join, resolve } from 'path'
import { randomUUID } from 'crypto'

/** Create the directory (and its parents). Re-running on an existing one does nothing. */
export async function ensureDir(path) {
  await mkdir(path, { recursive: true })
}

/**
 * Create ONE directory, exclusively: `true` when this call created it, `false` when something is
 * already there. The parent must exist. This is the atomic "claim this name" that a caller needs
 * when a directory name is a chosen address — two writers racing for the same name cannot both
 * win, which recursive `ensureDir` cannot promise.
 */
export async function createDirExclusive(path) {
  try { await mkdir(path); return true } catch (error) {
    if (error?.code === 'EEXIST') return false
    throw error
  }
}

/**
 * One read-modify-write at a time, per key (usually a file path).
 *
 * `writeFileAtomic` promises the file is never half-written; it does not promise that two callers
 * compute from the same snapshot. A caller that reads a small file, changes one part and writes
 * the whole thing back (the settings file, the prompts file) loses the other caller's change when
 * they overlap — silently, because both writes succeeded. This is the queue that makes overlapping
 * callers take turns; it serialises THIS process, which is where two panels of one host meet.
 */
const writeQueues = new Map()

export function serializeByKey(key, task) {
  const previous = writeQueues.get(key) ?? Promise.resolve()
  const run = previous.then(task, task)
  const settled = run.then(() => {}, () => {})
  writeQueues.set(key, settled)
  // The chain is dropped once it is the last one for this key: a library of two hundred books must
  // not keep two hundred promise chains alive for the life of the process.
  settled.then(() => {
    if (writeQueues.get(key) === settled) writeQueues.delete(key)
  })
  return run
}

/**
 * The two codes that mean "nothing is here" rather than "something went wrong".
 *
 * Exported because a caller that reads through its OWN reader (the credential lookup takes an
 * injected one) has to answer the same question, and the answer must not be written twice.
 */
export const isMissingError = (error) => error?.code === 'ENOENT' || error?.code === 'ENOTDIR'

/** Run one read, answering `undefined` when the thing read does not exist. */
async function orUndefined(run) {
  try { return await run() } catch (error) {
    if (isMissingError(error)) return undefined
    throw error
  }
}

/** The file's text, or `undefined` when it does not exist. Other errors propagate. */
export async function readTextFile(path) {
  return orUndefined(() => readFile(path, 'utf8'))
}

/** A file's size in bytes, or `undefined` when it is not there. Other errors propagate. */
export async function sizeOf(path) {
  return orUndefined(async () => (await stat(path)).size)
}

/** The file's bytes, or `undefined` when it does not exist. Other errors propagate. */
export async function readBytesFile(path) {
  return orUndefined(() => readFile(path))
}

/** A plain write. The caller has ensured the directory; this does not. */
export async function writeTextFile(path, text) {
  await writeFile(path, text)
}

/**
 * Write through a temp file in the target's own directory, then rename: readers see old or new,
 * never partial. The temp file is removed if anything fails. `content` is text or bytes.
 */
export async function writeFileAtomic(target, content) {
  await ensureDir(resolve(target, '..'))
  const tempPath = join(resolve(target, '..'), `.tmp-${randomUUID()}`)
  try {
    await writeFile(tempPath, content)
    await rename(tempPath, target)
  } catch (error) {
    // The cleanup must not replace the real reason: a read-only directory fails both the write
    // and the removal, and reporting the removal's EACCES hides what actually went wrong.
    try { await removePath(tempPath, { force: true }) } catch { /* the original error is the one to keep */ }
    throw error
  }
}

/**
 * Append one line to a JSON Lines file, creating the parent directory first. Returns the
 * appended BYTE count — the caller compares it against a byte ceiling, and a line of Chinese or
 * emoji is several bytes per character.
 *
 * nsh has no append mode on its filesystem module, so the old content is read and rewritten with
 * the line at the end; a missing file starts empty.
 */
export async function appendLine(file, line) {
  return serializeByKey(file, async () => {
    await ensureDir(dirname(file))
    const previous = await readTextFile(file)
    const body = String(line)
    const suffix = body.endsWith('\n') ? body : `${body}\n`
    await writeFileAtomic(file, `${previous ?? ''}${suffix}`)
    return Buffer.byteLength(suffix, 'utf8')
  })
}

/**
 * The directory's entries, or `undefined` when the directory does not exist. An entry carries its
 * own name and type, so a caller that wants names reads `.name`, and a caller pruning a mixed
 * directory does not need a second stat.
 */
export async function listDir(path) {
  return orUndefined(() => readdir(path, { withFileTypes: true }))
}

/**
 * Copy every regular file and subdirectory from fromDir into an already-existing toDir.
 * Binary-safe (readBytesFile + writeFile) so portraits and attachments copy byte-for-byte;
 * skips transient `.tmp-*` atomic-write scratch files.
 */
export async function copyDirContents(fromDir, toDir) {
  const entries = await listDir(fromDir)
  if (entries === undefined) throw new Error(`读不了目录：${fromDir}`)
  for (const entry of entries) {
    const name = String(entry.name ?? '')
    if (name === '' || name.startsWith('.tmp-')) continue
    const src = join(fromDir, name)
    const dst = join(toDir, name)
    if (entry.isDirectory()) {
      await ensureDir(dst)
      await copyDirContents(src, dst)
    } else {
      const bytes = await readBytesFile(src)
      if (bytes !== undefined) await writeFile(dst, bytes)
    }
  }
}

/** Rename — a move within a volume, which is also how an atomic write lands. */
export async function renamePath(from, to) {
  await rename(from, to)
}

/**
 * Remove a file or tree. `force` tolerates a missing target by default, because "already gone"
 * is the outcome removal wanted; `recursive` is opt-in, because deleting a tree by accident is
 * not recoverable and deserves to be written out at the call site.
 *
 * nsh's filesystem module has no `rm`, so the walk is written here: `lstat` decides whether the
 * target is a directory (a symlink is removed itself, never its target), a directory is emptied
 * entry by entry and then removed, and anything else is unlinked.
 */
export async function removePath(path, { recursive = false, force = true } = {}) {
  let stats
  try {
    stats = await lstat(path)
  } catch (error) {
    if (force && isMissingError(error)) return
    throw error
  }
  try {
    if (stats.isDirectory()) {
      if (recursive) {
        for (const entry of await readdir(path, { withFileTypes: true })) {
          await removePath(join(path, entry.name), { recursive: true, force })
        }
      }
      await rmdir(path)
      return
    }
    await unlink(path)
  } catch (error) {
    if (force && isMissingError(error)) return
    throw error
  }
}

/**
 * Whether anything — file or directory — exists at the path.
 *
 * `false` means MISSING, nothing else: a permission error or a symlink loop is thrown, because a
 * caller that reads it as "not there" would create or overwrite something it cannot see.
 */
export async function pathExists(path) {
  try { await stat(path); return true } catch (error) {
    if (isMissingError(error)) return false
    throw error
  }
}

/**
 * Whether the path is a DIRECTORY.
 *
 * Separate from `pathExists` because the callers ask a different question: "the shelf must be a
 * folder, and a file there is a mistake the writer has to hear about". A missing path answers
 * false; anything else propagates, for the same reason `pathExists` does not swallow it.
 */
export async function isDirectory(path) {
  try { return (await stat(path)).isDirectory() } catch (error) {
    if (isMissingError(error)) return false
    throw error
  }
}

/** When the file was last modified, as ms since the epoch, or `undefined` when it does not exist. */
export async function modifiedTime(path) {
  return orUndefined(async () => (await stat(path)).mtimeMs)
}
