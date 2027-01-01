/**
 * The book's shape, as the server half names it.
 *
 * The definitions live in `domain/book.js`; this module re-exports the book schema for data-layer
 * callers so one entry point names the manuscript shape.
 *
 * Only what a server caller actually uses is re-exported. `statusAfterText` and `NODE_LEVELS` used
 * to be forwarded too, but nobody imported them from here — the editor reads `statusAfterText`
 * from `domain/book.js` — and a facade that carries two entry points for one symbol is how callers
 * end up disagreeing about where a definition lives.
 *
 * The tree operations are re-exported from `domain/tree.js` for the same reason: `flattenLeaves`
 * and `mapNode` are part of the book's public surface, not a separate topic for its callers.
 */
export { createEmptyBook, normalizeBook, summarizeBookForShelf } from '../../domain/book.js'
export { NODE_STATUSES } from '../../domain/schema.js'
export {
  flattenLeaves, findNode, pathToNode, mapNode, removeNode,
} from '../../domain/tree.js'
