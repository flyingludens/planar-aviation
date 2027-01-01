/**
 * Walking the manuscript tree.
 *
 * A node is either a container (it owns `children`) or a leaf (it owns `text`). These are the
 * operations both halves need, and they were written twice because the browser bundle cannot
 * reach into `lib/` at runtime. They live here now so there is one answer to "what is a leaf"
 * and "where does this id sit".
 *
 * Nothing in this file reads the clock, mints an id or touches an external surface: the
 * operations are pure and return new arrays.
 */

/** A node's children. A leaf, and a node written before `children` was required, own none. */
const childrenOf = (node) => (Array.isArray(node.children) ? node.children : [])

/** Every leaf node in reading order. Leaves are what carry text and what the writer edits. */
/**
 * Canonical key of a tree's shape (ids, titles, depth, child counts), ignoring prose text and other
 * leaf payloads. Keystrokes replace the root nodes array, so a one-entry cache only helps repeated
 * reads within one revision; comparing the key lets render selectors reuse fresh rows/breadcrumbs.
 */
let structureCacheRef = null
let structureCacheKey = ''
export function treeStructureKey(nodes) {
  if (nodes === structureCacheRef) return structureCacheKey
  const parts = []
  const walk = (list, depth) => {
    for (const node of list ?? []) {
      if (node === null || node === undefined || typeof node !== 'object') continue
      const children = Array.isArray(node.children) ? node.children : []
      parts.push(`${depth}:${String(node.id ?? '')}:${String(node.title ?? '')}:${children.length}`)
      if (children.length > 0) walk(children, depth + 1)
    }
  }
  walk(nodes, 0)
  structureCacheRef = nodes
  structureCacheKey = parts.join('|')
  return structureCacheKey
}

export function flattenLeaves(nodes) {
  const out = []
  const walk = (list) => {
    for (const node of list ?? []) {
      const children = childrenOf(node)
      if (children.length > 0) walk(children)
      else out.push(node)
    }
  }
  walk(nodes)
  return out
}

/** Depth-first search for one node in the tree. */
export function findNode(nodes, id) {
  for (const node of nodes ?? []) {
    if (node.id === id) return node
    const hit = findNode(node.children, id)
    if (hit !== undefined) return hit
  }
  return undefined
}

/** The chain of ancestors leading to a node, outermost first (excludes the node itself). */
export function pathToNode(nodes, id) {
  const walk = (list, trail) => {
    for (const node of list ?? []) {
      if (node.id === id) return trail
      const hit = walk(node.children, [...trail, node])
      if (hit !== undefined) return hit
    }
    return undefined
  }
  return walk(nodes, []) ?? []
}

/**
 * Rewrite one node in a tree, returning the same tree when the id is not in it.
 *
 * Without a `mutate`, a hit is spliced out of its parent's list instead of replaced: that is the
 * whole difference between `mapNode` and `removeNode`, and both go through this one walk so they
 * cannot disagree about what a leaf is or how a change below a container is applied.
 *
 * Nothing is copied along a path that was not changed, so a caller can compare the result with
 * the input by reference and know whether the edit landed (`src/client/panel/tree-state.js`
 * decides "dirty" that way). The path to a hit is copied level by level; everything else is the
 * original node.
 */
function rewriteTree(nodes, id, mutate) {
  const list = nodes ?? []
  let hit = false
  const next = []
  for (const node of list) {
    if (node.id === id) {
      hit = true
      if (mutate !== undefined) next.push(mutate(node))
      continue
    }
    const children = childrenOf(node)
    if (children.length === 0) {
      next.push(node)
      continue
    }
    const mapped = rewriteTree(children, id, mutate)
    if (mapped === children) {
      next.push(node)
      continue
    }
    hit = true
    next.push({ ...node, children: mapped })
  }
  return hit ? next : list
}

/** Replace one node. The path to it is copied; an id that is not in the tree returns the tree itself. */
export function mapNode(nodes, id, mutate) {
  return rewriteTree(nodes, id, mutate)
}

/** Remove one node. The path to it is copied; an id that is not in the tree returns the tree itself. */
export function removeNode(nodes, id) {
  return rewriteTree(nodes, id, undefined)
}
