/**
 * The board's data: cards, edges, and the rules for reading them into their canonical form.
 *
 * The same module serves `lib/` and the browser bundle, so it may not import Node built-ins,
 * React, `fetch` or either half of the app. It mints ids through `ids.js` and knows nothing
 * about files: `store.js` is the only place that decides where a board lives.
 */
import { newId } from './ids.js'
import {
  BOARD_SCHEMA_VERSION, ENTITY_KINDS, SHARED_FIELDS, KIND_FIELDS,
  REFERENCE_FIELDS, REFERENCE_LIST_FIELDS, EMPTY_MOSAIC, emptyBoard,
} from './schema.js'

const str = (v) => (typeof v === 'string' ? v : '')
const PASSIVE_RELATIONS = new Map([
  ['被调查', '调查'], ['被追查', '追查'], ['被委托', '委托'], ['被通缉', '通缉'],
  ['受雇', '雇用'], ['受雇于', '雇用'], ['受雇於', '雇用'], ['受托', '委托'],
])
/** The active form of a relation kind. A passive/object-angle wording has an active twin. */
const activeKind = (kind) => PASSIVE_RELATIONS.get(kind) ?? kind

/**
 * A relation as the board STORES it: the active wording, with its endpoints in the direction that
 * wording implies.
 *
 * One rule, two callers. Reading a board normalises each edge through this; applying a proposal
 * used to write the model's wording straight in, so 「白鹭 被阿蘅调查」 was stored as written and
 * landed beside the real 调查 edge as a second, mirrored fact. The next normalize then swapped and
 * merged them — after the writer had already seen two wires.
 */
export function normalizeRelation({ from, to, kind } = {}) {
  const written = str(kind).trim()
  const active = activeKind(written)
  return active === written
    ? { from: str(from), to: str(to), kind: active }
    : { from: str(to), to: str(from), kind: active }
}

const arr = (v) => (Array.isArray(v) ? v : [])

/**
 * The provenance of a fact whose source is the PROSE: which chapter said it, and the hash of that
 * chapter's text when the fact was accepted. Absent for hand-made facts — they are the author's
 * word and owe nothing to the prose, so there is nothing to check against. `evidence` carries the
 * verbatim sentence(s) the fact was extracted from; the relate route already required verbatim
 * quotes for `truth.note`, so this generalizes a rule the prompt had.
 */
function provenanceOf(raw) {
  const evidence = arr(raw.evidence).map(str).filter((s) => s !== '')
  const basedOn = raw.basedOn && typeof raw.basedOn === 'object'
    ? { chapter: str(raw.basedOn.chapter), hash: str(raw.basedOn.hash) }
    : null
  const usable = basedOn !== null && basedOn.chapter !== ''
  if (!usable && evidence.length === 0) return {}
  return {
    ...(evidence.length > 0 ? { evidence } : {}),
    ...(usable ? { basedOn } : {}),
  }
}

/**
 * Normalize one entity. Unknown kinds (including the retired 'card') and empty names are dropped.
 * `idSet` is the set of card ids that exist in this mosaic: references pointing anywhere else are
 * cleared. Omitting it means "do not resolve references" — nothing is known to point at.
 */
export function normalizeEntity(raw, idSet) {
  if (!raw || typeof raw !== 'object') return null
  const kind = ENTITY_KINDS.includes(raw.kind) ? raw.kind : null
  if (kind === null) return null
  const name = str(raw.name).trim()
  if (name === '') return null
  const entity = {
    id: str(raw.id),
    kind,
    name,
    // Aliases, translations and former names: what the writer calls this card in another scene.
    // They matter to search and to the check prompt ("is 阿九 the same person as 九爷?").
    aliases: arr(raw.aliases).map(str).map((s) => s.trim()).filter((s) => s !== ''),
    tags: arr(raw.tags).map(str).filter((s) => s !== ''),
    layout: raw.layout && Number.isFinite(raw.layout.x) && Number.isFinite(raw.layout.y)
      ? { x: raw.layout.x, y: raw.layout.y } : null,
    // The portrait is a PATH into the book's own portraits directory, never the bytes: the file
    // already lives beside the book, and inlining a megabyte of base64 here would be rewritten on
    // every save. It used to be missing from this whitelist, so a generated picture appeared and
    // then vanished on the next reload — the file was still on disk, nothing pointed at it.
    portrait: str(raw.portrait),
    /**
     * Where this card's facts claim to come from. 'board' is the author's own word (a card made by
     * hand, which the prose owes nothing to); 'chapter' claims the PROSE states it, and that claim
     * is checkable — see factStatus in lib/facts.js. Absent stays 'board': every card that predates
     * provenance was written by hand.
     */
    source: raw.source === 'chapter' ? 'chapter' : 'board',
    ...provenanceOf(raw),
  }
  for (const field of SHARED_FIELDS) entity[field] = str(raw[field])
  // Statuses are the one list on every kind: "重伤", "已被查封", "丢失" are as true of an item or a
  // place as of a person, and restricting them to characters was an accident of the first schema.
  // A missing id gets one for the same reason a card without an id does: the UI keys the rows by
  // id, and two rows keyed `''` are one row as far as React is concerned.
  entity.statuses = arr(raw.statuses)
    .filter((s) => s && typeof s === 'object' && str(s.label).trim() !== '')
    .map((s) => ({ id: str(s.id) || newId('s'), label: str(s.label).trim() }))
  for (const field of KIND_FIELDS[kind]) entity[field] = str(raw[field])
  // Cross-card references resolve only against cards that exist in THIS mosaic: a dangling id is
  // cleared rather than kept, so a detail page never offers a link to nowhere.
  for (const field of REFERENCE_FIELDS) {
    if (KIND_FIELDS[kind].includes(field)) {
      const target = str(raw[field])
      entity[field] = idSet !== undefined && target !== '' && !idSet.has(target) ? '' : target
    }
  }
  for (const field of REFERENCE_LIST_FIELDS) {
    if (!KIND_FIELDS[kind].includes(field)) continue
    const ids = arr(raw[field]).map(str).filter((id) => id !== '')
    entity[field] = idSet === undefined ? ids : ids.filter((id) => idSet.has(id))
  }
  // The escape hatch: anything the preset fields do not cover. Label+value pairs, so a writer can
  // record "血型: O" or "首次出场: 第三章" without the schema having to know about it.
  entity.custom = arr(raw.custom)
    .filter((row) => row && typeof row === 'object' && str(row.label).trim() !== '')
    .map((row) => ({ id: str(row.id) || newId('c'), label: str(row.label).trim(), value: str(row.value) }))
  return entity
}

/**
 * Normalize one edge's truth and one level of beliefs.
 *
 * `idSet` is required in practice: an edge is only readable when both of its endpoints are cards
 * this board knows, so a caller that supplies no set gets `null` instead of a TypeError — the same
 * "unreadable edge is dropped" answer the callers already handle.
 */
export function normalizeEdge(raw, idSet) {
  if (!raw || typeof raw !== 'object') return null
  const known = idSet instanceof Set ? idSet : new Set()
  // An edge whose endpoints do not exist is unreadable: drop it rather than draw a dangling line.
  if (!known.has(str(raw.from)) || !known.has(str(raw.to))) return null
  const truth = raw.truth && typeof raw.truth === 'object'
    ? { kind: str(raw.truth.kind).trim(), note: str(raw.truth.note) } : { kind: '', note: '' }
  const relation = normalizeRelation({ from: raw.from, to: raw.to, kind: truth.kind })
  const from = relation.from
  const to = relation.to
  truth.kind = relation.kind
  const beliefs = arr(raw.beliefs)
    .filter((b) => b && typeof b === 'object' && known.has(str(b.holderId)))
    // A belief has no endpoints of its own, so only its wording is normalised: a passive label
    // becomes the active word the rest of the board uses. The edge's direction is decided once,
    // by `truth` above, and must not be re-read per belief.
    .map((b) => ({ holderId: str(b.holderId), kind: activeKind(str(b.kind).trim()), note: str(b.note) }))
  return {
    id: str(raw.id), from, to, truth, beliefs,
    retired: raw.retired === true,
    source: raw.source === 'chapter' ? 'chapter' : 'board',
    ...provenanceOf(raw),
    log: arr(raw.log).filter((l) => l && typeof l === 'object' && typeof l.at === 'number')
      .map((l) => ({ at: l.at, what: str(l.what), before: l.before ?? null, after: l.after ?? null })),
  }
}

/**
 * Read any mosaic-shaped value into the canonical form. Empty and duplicate ids are what make an
 * edit land on the wrong entity; only offenders get a fresh uuid, matching book.js.
 */
export function normalizeMosaic(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  // Three passes: shape, then ids, then references.
  //
  // Pass 1 normalizes each card without resolving references, because the set a reference is
  // checked against is not known yet: a card can point at one that comes LATER in the array, and
  // ids are not final until the duplicates are resolved below.
  const shaped = []
  for (const rawEntity of arr(source.entities)) {
    const entity = normalizeEntity(rawEntity, undefined)
    if (entity !== null) shaped.push(entity)
  }
  // Pass 2 settles the ids. Only cards that survived pass 1 are in the set, which is the point:
  // a card dropped for an unknown kind or an empty name must not leave its id behind as a
  // reference target, or other cards would keep a link to something this board does not contain.
  const idSet = new Set()
  for (const entity of shaped) {
    if (entity.id === '' || idSet.has(entity.id)) entity.id = newId()
    idSet.add(entity.id)
  }
  // Pass 3 resolves references against the final ids. Re-normalizing an already-normalized card
  // changes nothing else: every field it reads is now the canonical form of itself.
  const entities = shaped.map((entity) => normalizeEntity(entity, idSet))
  const edges = []
  const seenEdgeIds = new Set()
  // One key per fact: both endpoints AND the relation kind. Two different relations between the
  // same pair of cards ("雇用" and "调查") are two facts, not one told twice; an exact repeat of
  // all three is one fact told twice, and the first one written wins so a later copy never
  // overwrites the author's own wording. Direction is part of the key too — A 雇用 B and B 雇用 A
  // are different claims, and neither shadows the other.
  const edgeKeys = new Set()
  for (const rawEdge of arr(source.edges)) {
    const edge = normalizeEdge(rawEdge, idSet)
    if (edge === null) continue
    const key = JSON.stringify([edge.from, edge.to, edge.truth.kind])
    if (edgeKeys.has(key)) continue
    if (edge.id === '' || seenEdgeIds.has(edge.id)) edge.id = newId()
    edgeKeys.add(key)
    seenEdgeIds.add(edge.id)
    edges.push(edge)
  }
  return { schemaVersion: BOARD_SCHEMA_VERSION, entities, edges }
}

/**
 * A new card of one kind, with every field the kind carries present.
 *
 * The browser's create form, the agent tools and the proposal applier all need this shape. They
 * each built it by hand, which is how a field could be present in one and missing in another and
 * then silently dropped by the normalizer on the next read.
 *
 * Only known fields are copied: a typo in a caller's field name is a programming mistake, and
 * letting it through would mean it survives until the next save and then disappears.
 */
export function createEntity(kind, name, fields = {}) {
  if (!ENTITY_KINDS.includes(kind)) throw new Error(`unknown entity kind: ${String(kind)}`)
  const entity = {
    id: newId(), kind, name: str(name).trim(),
    aliases: [], tags: [], layout: null, portrait: '',
    summary: '', description: '', notes: '', statuses: [], custom: [],
    // Named here rather than left to the normalizer: a card made on this path and the same card
    // read back from disk must be the same shape, or a reader that branches on `source` would
    // see the difference before and after the first save.
    source: 'board',
  }
  for (const field of KIND_FIELDS[kind]) entity[field] = ''
  for (const field of REFERENCE_LIST_FIELDS) {
    if (KIND_FIELDS[kind].includes(field)) entity[field] = []
  }
  for (const field of SHARED_FIELDS) {
    if (typeof fields[field] === 'string') entity[field] = fields[field]
  }
  for (const field of KIND_FIELDS[kind]) {
    if (typeof fields[field] === 'string') entity[field] = fields[field]
  }
  if (Array.isArray(fields.aliases)) {
    entity.aliases = fields.aliases.map(str).map((s) => s.trim()).filter((s) => s !== '')
  }
  if (Array.isArray(fields.tags)) entity.tags = fields.tags.map(str).filter((s) => s !== '')
  if (Array.isArray(fields.statuses)) {
    entity.statuses = fields.statuses
      .filter((s) => s && typeof s === 'object' && str(s.label).trim() !== '')
      .map((s) => ({ id: str(s.id) || newId('s'), label: str(s.label).trim() }))
  }
  if (Array.isArray(fields.custom)) {
    entity.custom = fields.custom
      .filter((row) => row && typeof row === 'object' && str(row.label).trim() !== '')
      .map((row) => ({ id: str(row.id) || newId('c'), label: str(row.label).trim(), value: str(row.value) }))
  }
  if (fields.layout && Number.isFinite(fields.layout.x) && Number.isFinite(fields.layout.y)) {
    entity.layout = { x: fields.layout.x, y: fields.layout.y }
  }
  if (typeof fields.portrait === 'string') entity.portrait = fields.portrait
  return entity
}

/**
 * Change one card's fields, returning a new board. The patched card goes back through the
 * normalizer, so a field the board does not know is dropped here rather than surviving until
 * the next save.
 *
 * `id` and `kind` are identity, not content: a patch that renamed the card would leave every edge
 * and every reference field pointing at an id the board no longer holds, and a patch that changed
 * the kind would strand the old kind's fields on it. Both are dropped before the merge.
 */
export function patchEntity(board, entityId, fields) {
  const current = board ?? emptyBoard()
  const ids = new Set(current.entities.map((entity) => entity.id))
  const patch = fields && typeof fields === 'object' ? { ...fields } : {}
  delete patch.id
  delete patch.kind
  return {
    ...current,
    entities: current.entities.map((entity) => {
      if (entity.id !== entityId) return entity
      return normalizeEntity({ ...entity, ...patch }, ids) ?? entity
    }),
  }
}

/**
 * Remove one card, and every edge and reference that pointed at it.
 *
 * A wire with one endpoint gone is a line to nothing; the normalizer would drop it on the next
 * read anyway, so removing it here is what keeps what is on screen and what is on disk the same.
 * The reference fields (`holder`, `leader`, `members`, …) are cleared for the same reason: until
 * the next normalize they would offer a link to a card this board no longer holds.
 */
export function removeEntity(board, entityId) {
  const current = board ?? emptyBoard()
  const clearReferences = (entity) => {
    const next = { ...entity }
    let touched = false
    for (const field of REFERENCE_FIELDS) {
      if (next[field] === entityId) {
        next[field] = ''
        touched = true
      }
    }
    for (const field of REFERENCE_LIST_FIELDS) {
      const value = next[field]
      if (!Array.isArray(value) || !value.includes(entityId)) continue
      next[field] = value.filter((id) => id !== entityId)
      touched = true
    }
    return touched ? next : entity
  }
  return {
    ...current,
    entities: current.entities
      .filter((entity) => entity.id !== entityId)
      .map(clearReferences),
    edges: current.edges.filter((edge) => edge.from !== entityId && edge.to !== entityId),
  }
}

export { EMPTY_MOSAIC, emptyBoard }
