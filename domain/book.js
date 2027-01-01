/**
 * The book's data: the manuscript tree, its stored shape, and the one rule that decides what a
 * chapter's status becomes when the writer types into it.
 *
 * Shared by `lib/` and the browser bundle. It may not import Node built-ins, React, `fetch` or
 * either half of the app; ids come from `ids.js`, the board from `board.js`.
 */
import { newId } from './ids.js'
import { BOOK_SCHEMA_VERSION, NODE_LEVELS, NODE_STATUSES, emptyBoard } from './schema.js'
import { normalizeMosaic } from './board.js'
import { flattenLeaves } from './tree.js'
import { normalizeDetailLayers } from './detail-layers.js'
import { normalizeCodeFormat } from './document-renderers.js'

const str = (v) => (typeof v === 'string' ? v : '')
export const DEFAULT_BOOK_AUTHOR = 'flyingludens'
const arr = (v) => (Array.isArray(v) ? v : [])
const pick = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback)

/** The level a node takes when the file does not name one: a root is a volume, its children chapters. */
const LEVEL_BY_DEPTH = ['volume', 'chapter']
const levelAtDepth = (depth) => LEVEL_BY_DEPTH[depth] ?? 'section'

/**
 * Empty and duplicate ids are what make edits land on the wrong entity: the client picks a
 * chapter by id, so a repeated id silently rewrites the first match. Keep every valid unique id
 * exactly as written; only the offenders get a fresh uuid.
 */
function uniqueIds(items) {
  const seen = new Set()
  for (const item of items) {
    if (item.id === '' || seen.has(item.id)) item.id = newId()
    seen.add(item.id)
  }
  return items
}

/**
 * The same rule for a manuscript tree, applied across the WHOLE tree rather than one level.
 *
 * A per-sibling check misses the case that matters: a chapter under volume A and a section under
 * volume B can both be `c1`, and every lookup in the tree is a depth-first search by id — so the
 * second one would silently resolve to the first. Depth-first order decides the winner: the first
 * node reached keeps its id, later copies get a fresh uuid.
 */
function uniqueTreeIds(nodes) {
  const seen = new Set()
  const walk = (list) => {
    for (const node of list) {
      if (node.id === '' || seen.has(node.id)) node.id = newId()
      seen.add(node.id)
      walk(node.children)
    }
  }
  walk(nodes)
  return nodes
}

/**
 * Text of a node written before the paragraph model was dropped. Reading the old paragraphs as
 * one body is what keeps an existing manuscript openable: the words are the writer's, and losing
 * them to a schema change would be the one unrecoverable mistake this rewrite could make.
 */
function legacyText(raw) {
  if (typeof raw.text === 'string') return raw.text
  if (!Array.isArray(raw.paragraphs)) return ''
  return raw.paragraphs
    .filter((p) => p && typeof p === 'object')
    .map((p) => str(p.text))
    .filter((text) => text !== '')
    .join('\n\n')
}

function normalizeNode(raw, depth = 0) {
  if (!raw || typeof raw !== 'object') return null
  // Children are deduplicated by `uniqueTreeIds` once the whole tree exists, not here: a per-level
  // check cannot see the same id used in two different branches.
  const children = arr(raw.children).map((child) => normalizeNode(child, depth + 1)).filter(Boolean)
  return {
    id: str(raw.id),
    title: str(raw.title),
    level: pick(raw.level, NODE_LEVELS, levelAtDepth(depth)),
    status: pick(raw.status, NODE_STATUSES, 'todo'),
    text: legacyText(raw),
    summary: str(raw.summary),
    detailLayers: normalizeDetailLayers(raw.detailLayers),
    codeFormat: normalizeCodeFormat(raw.codeFormat),
    children,
  }
}

/**
 * Read either shape: the flat `chapters` array written before the tree existed, or the nested
 * `nodes` tree. The flat form becomes one volume of chapters so old files keep opening.
 *
 * A `nodes` array with nothing readable in it falls through to `chapters` rather than answering
 * an empty tree: a save of that answer would write the empty tree back and the manuscript would be
 * gone from disk. Only a file with neither shape is an empty book.
 */
function normalizeTree(raw) {
  const nodes = uniqueTreeIds(arr(raw.nodes).map((node) => normalizeNode(node, 0)).filter(Boolean))
  if (nodes.length > 0) return nodes
  const chapters = arr(raw.chapters)
    .map((chapter) => normalizeNode({ ...chapter, level: 'chapter' }, 1))
    .filter(Boolean)
  if (chapters.length === 0) return []
  // `volume-default` is synthetic, so it is the one that yields: if a real chapter in this file
  // already owns that id, the chapter keeps it (every selection is by chapter id) and the volume
  // takes a fresh uuid instead of the tree ending up with the same id twice.
  const volumeId = chapters.some((chapter) => chapter.id === 'volume-default') ? newId('v') : 'volume-default'
  return uniqueTreeIds([{
    id: volumeId, title: '', level: 'volume', status: 'writing',
    text: '', summary: '', detailLayers: [], children: chapters,
  }])
}

/** Every node id in the tree, containers included. What the per-chapter overview is keyed by. */
function treeIds(nodes) {
  const ids = new Set()
  const walk = (list) => {
    for (const node of list) {
      ids.add(node.id)
      walk(node.children)
    }
  }
  walk(nodes)
  return ids
}

/**
 * The stored snapshots, in the shape a rollback reads.
 *
 * `writeSnapshot` in store.js writes the whole tree under `nodes`, not the flat leaf list; a
 * snapshot read through this file with only `chapters` in mind came back as an empty chapter list,
 * which is a rollback into nothing. Both shapes are read here, and `chapters` is always derived
 * from the tree, so a reader never has to know which shape the file used.
 */
function snapshotList(raw) {
  return uniqueIds(arr(raw).filter((s) => s && typeof s === 'object').map((s) => {
    const nodes = normalizeTree(s)
    return {
      id: str(s.id),
      at: Number.isFinite(s.at) ? s.at : 0,
      label: str(s.label),
      nodes,
      chapters: flattenLeaves(nodes),
    }
  }))
}

/**
 * The book, schema 3.
 *
 * Two things are GONE from schema 2 and are not migrated: `characters`, `relationships` and
 * `settings` were the first generation of "who is in this story", written before the board existed.
 * The board (mosaic) carries the same facts with more structure — roles, categories, beliefs,
 * retired edges, a change log — and keeping both meant two places to write a character and no
 * answer to which one the page should read. There was no manuscript worth migrating when this
 * changed, so the fields are simply dropped: normalizeBook ignores them, and anything still
 * reading them gets an empty list instead of a silently stale second copy.
 */
/** Whether a raw node carries any prose. Mirrors normalizeBook's legacyText rule without cloning. */
function rawNodeHasText(raw) {
  if (typeof raw.text === 'string') return raw.text !== ''
  if (!Array.isArray(raw.paragraphs)) return false
  return raw.paragraphs.some((p) => p && typeof p === 'object' && typeof p.text === 'string' && p.text !== '')
}

/**
 * Lightweight shelf summary for a parsed book.json: the same id/title/chapter counts normalizeBook
 * gives, without cloning and normalizing every node and detail layer. listBooks only needs these
 * five fields; hand-edited or malformed shapes fall back to the full normalizer.
 */
export function summarizeBookForShelf(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    const book = normalizeBook(raw)
    const total = book.chapters.length
    return { id: book.id, title: book.title, chapters: total, finals: book.chapters.filter((c) => (c.text ?? '') !== '').length, total }
  }
  const validNode = (item) => item !== null && typeof item === 'object'
  const nodes = arr(raw.nodes).filter(validNode)
  const roots = nodes.length > 0 ? nodes : arr(raw.chapters).filter(validNode)
  let total = 0
  let finals = 0
  const walk = (list) => {
    for (const node of list) {
      const children = arr(node.children).filter(validNode)
      if (children.length > 0) walk(children)
      else {
        total += 1
        if (rawNodeHasText(node)) finals += 1
      }
    }
  }
  walk(roots)
  return { id: str(raw.id) || newId(), title: str(raw.title), chapters: total, finals, total }
}

export function createEmptyBook(title = '') {
  return {
    // The book's own identity, independent of its folder name.
    //
    // The folder is derived from the title, so renaming a book moves it; anything that has to
    // remember a book across launches or across a rename — the panel's last-open book, a
    // per-book bucket of UI state — has to key on something that survives the move. The id is
    // minted once, at creation, and never rewritten by a rename.
    id: newId(),
    schemaVersion: BOOK_SCHEMA_VERSION, title, author: DEFAULT_BOOK_AUTHOR, genre: '', pov: '', tense: '',
    nodes: [],
    // Present from the start so callers that iterate chapters need no null checks; the writers
    // re-derive it from `nodes` on every normalize.
    chapters: [],
    snapshots: [], overview: { chapters: {} },
    // Loose, whole-book jottings. They belong to the BOOK, not a chapter: an idea for a later
    // scene is not filed under where the caret happened to be when it arrived.
    notes: [],
    mosaic: emptyBoard(),
  }
}

export function normalizeBook(raw) {
  // A book with no shape at all is the one case worth minting a whole empty book for. Every other
  // read fills the fields it needs below, and an id is minted only where there is none — a default
  // id built up front was thrown away on nearly every call, and this function is on the save path.
  if (!raw || typeof raw !== 'object') return createEmptyBook()
  const nodes = normalizeTree(raw)
  const chapterIds = treeIds(nodes)
  return {
    // A book written before ids existed gets one here, and it is then written back by the next
    // save: without that, every load would mint a different id for the same book and nothing
    // that remembered it would ever match twice.
    id: str(raw.id) || newId(),
    schemaVersion: BOOK_SCHEMA_VERSION,
    title: str(raw.title), author: str(raw.author) || DEFAULT_BOOK_AUTHOR, genre: str(raw.genre), pov: str(raw.pov), tense: str(raw.tense),
    nodes,
    // Derived, never stored: the flat leaf list existing callers walk.
    chapters: flattenLeaves(nodes),
    snapshots: snapshotList(raw.snapshots),
    overview: {
      ...(raw.overview && typeof raw.overview === 'object' && raw.overview.global
        ? { global: { text: str(raw.overview.global.text), basedOn: str(raw.overview.global.basedOn) } } : {}),
      // The per-chapter entries are keyed by chapter id, and ids are rewritten above when a file
      // repeats one. An entry whose id survived nowhere in the tree describes a chapter this book
      // does not have, so it is dropped rather than left as a key nothing can look up.
      chapters: Object.fromEntries(
        Object.entries(raw.overview && typeof raw.overview === 'object' ? raw.overview.chapters ?? {} : {})
          .filter(([id, v]) => v && typeof v === 'object' && chapterIds.has(id))
          .map(([id, v]) => [id, { text: str(v.text), basedOn: str(v.basedOn) }]),
      ),
    },
    // A jotting is just its text and when it was started; there is no title to keep in sync with
    // the first line, and no chapter id — the same notebook is open in every chapter of the book.
    notes: uniqueIds(arr(raw.notes)
      .filter((note) => note && typeof note === 'object')
      .map((note) => ({
        id: str(note.id),
        text: str(note.text),
        at: Number.isFinite(note.at) ? note.at : 0,
      }))),
    mosaic: normalizeMosaic(raw.mosaic),
  }
}

/**
 * What a chapter's status becomes after its text changed.
 *
 * The editor used to carry this inline, which made "typing turns todo into writing" a fact about
 * one textarea. It is a rule about the manuscript, so it lives beside the manuscript's schema:
 * an empty chapter is todo, a chapter that was todo and now has text is writing, anything else
 * keeps the status the writer chose.
 */
export function statusAfterText(text, status) {
  if (typeof text !== 'string' || text === '') return 'todo'
  const current = NODE_STATUSES.includes(status) ? status : 'todo'
  return current === 'todo' ? 'writing' : current
}
