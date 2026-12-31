/**
 * 描写精细度层级：纯函数、不读写磁盘、不依赖框架。
 * 节点正文 node.text 恒为第 1 层（最上层），未挂层级条目的文字天然属于第 1 层。
 * 每个 detailLayers 条目是挂在上一层某段原文下方的一层更精细的描写：
 *   { id, parentId, anchorStart, anchorEnd, anchorText, text, at }
 * - parentId 为 '' 表示上一层是节点原始正文 node.text（本条目 depth=2）；否则指向同节点另一条目（depth=父 depth+1）。
 * - [anchorStart, anchorEnd) 是该条目在上层来源文本里的原位替换区间；anchorText 记住创建时的选段原文。
 * - text 是该层自己的描写正文（新建时默认填入 anchorText 作底稿，之后可手改或 AI 生成）。
 */
import { newId } from './ids.js'

export const ROOT_LAYER_DEPTH = 1
export const LAYER_MARK_NAME = 'layerSpan'

const str = (v) => (typeof v === 'string' ? v : '')
const arr = (v) => (Array.isArray(v) ? v : [])
const nonNegInt = (v, fallback = 0) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.trunc(Number(v)) : fallback)

/**
 * @typedef {{ id: string, parentId: string, anchorStart: number, anchorEnd: number, anchorText: string, text: string, at: number }} DetailLayerEntry
 */
/** @param {unknown} raw @returns {DetailLayerEntry[]} */
export function normalizeDetailLayers(raw) {
  const seen = new Set()
  const rows = []
  for (const item of arr(raw)) {
    if (!item || typeof item !== 'object') continue
    const id = str(item.id)
    if (id === '' || seen.has(id)) continue
    seen.add(id)
    const anchorText = str(item.anchorText)
    const start = nonNegInt(item.anchorStart, 0)
    const rawEnd = Number(item.anchorEnd)
    const end = Number.isFinite(rawEnd) && rawEnd >= start ? Math.trunc(rawEnd) : start + Math.max(anchorText.length, 0)
    rows.push({
      id,
      parentId: str(item.parentId),
      anchorStart: start,
      anchorEnd: end,
      anchorText,
      text: str(item.text),
      at: Number.isFinite(item.at) ? item.at : 0,
    })
  }
  const ids = new Set(rows.map((r) => r.id))
  const parentOf = new Map()
  for (const row of rows) {
    const p = row.parentId
    parentOf.set(row.id, p !== '' && p !== row.id && ids.has(p) ? p : '')
  }
  // 父链成环时把该条目的父引用拉回根正文层下，保证深度有限。
  for (const row of rows) {
    const visited = new Set([row.id])
    let cur = parentOf.get(row.id) ?? ''
    while (cur !== '') {
      if (visited.has(cur)) {
        parentOf.set(row.id, '')
        break
      }
      visited.add(cur)
      cur = parentOf.get(cur) ?? ''
    }
  }
  return rows.map((row) => ({ ...row, parentId: parentOf.get(row.id) ?? '' }))
}

function compareSiblings(a, b) {
  if (a.anchorStart !== b.anchorStart) return a.anchorStart - b.anchorStart
  if (a.at !== b.at) return a.at - b.at
  return a.index - b.index
}

export function flattenDetailLayers(rawLayers) {
  const clean = normalizeDetailLayers(rawLayers)
  const childrenOf = new Map()
  clean.forEach((entry, index) => {
    const list = childrenOf.get(entry.parentId) ?? []
    list.push({ entry, index })
    childrenOf.set(entry.parentId, list)
  })
  for (const list of childrenOf.values()) list.sort((a, b) => compareSiblings({ ...a.entry, index: a.index }, { ...b.entry, index: b.index }))
  const out = []
  const walk = (parentId, parentDepth) => {
    for (const item of childrenOf.get(parentId) ?? []) {
      const depth = parentDepth + 1
      out.push({ ...item.entry, depth })
      walk(item.entry.id, depth)
    }
  }
  walk('', ROOT_LAYER_DEPTH)
  return out
}

export function layerDepth(rawLayers, entryOrId) {
  const id = typeof entryOrId === 'string' ? entryOrId : str(entryOrId?.id)
  if (id === '') return ROOT_LAYER_DEPTH
  const hit = flattenDetailLayers(rawLayers).find((e) => e.id === id)
  return hit ? hit.depth : ROOT_LAYER_DEPTH
}

export function maxLayerDepth(rawLayers) {
  const all = flattenDetailLayers(rawLayers)
  let max = ROOT_LAYER_DEPTH
  for (const entry of all) if (entry.depth > max) max = entry.depth
  return max
}


/**
 * 为一次选区新建/更新子层字段做「相邻或重叠合并」：
 * 同一 parentId 下所有与选区首尾相接或区间重叠（含经选区桥接的传递相邻）的子层条目，与选区并集成一个区间 [uStart, uEnd)。
 * 下层文字按原文位置顺序合并：已有条目的 text 保留在各自锚点段位置；未被任何已有条目覆盖的新增缝隙填入该段原文作底稿；
 * 保留第一个已有条目的 id（纯新建时生成新 id），其余被合并条目移除并把其子条目重挂到合并后的条目下。
 * 返回 { layers, entry, mergedCount }：mergedCount 为参与合并的已有条目数（0 表示纯新建）。
 */
/** @param {unknown} rawLayers @param {string} sourceText @param {{ parentId?: string, anchorStart?: number, anchorEnd?: number, at?: number }} input @returns {{ layers: DetailLayerEntry[], entry: DetailLayerEntry, mergedCount: number }} */
export function mergeLayerForSelection(rawLayers, sourceText, input = {}) {
  const clean = normalizeDetailLayers(rawLayers)
  const src = str(sourceText)
  const pid = str(input.parentId)
  const s0 = Math.max(0, Math.min(src.length, nonNegInt(input.anchorStart, 0)))
  const s1 = Math.max(s0, Math.min(src.length, nonNegInt(input.anchorEnd, s0)))
  if (s1 <= s0) return { layers: clean, entry: { id: '', parentId: pid, anchorStart: s0, anchorEnd: s1, anchorText: '', text: '', at: 0 }, mergedCount: -1 }

  const siblings = clean.filter((e) => e.parentId === pid)
  const pickedIds = new Set()
  let uStart = s0
  let uEnd = s1
  let changed = true
  while (changed) {
    changed = false
    for (const e of siblings) {
      if (pickedIds.has(e.id)) continue
      if (e.anchorEnd >= uStart && e.anchorStart <= uEnd) {
        pickedIds.add(e.id)
        uStart = Math.min(uStart, e.anchorStart)
        uEnd = Math.max(uEnd, e.anchorEnd)
        changed = true
      }
    }
  }
  uStart = Math.max(0, Math.min(src.length, uStart))
  uEnd = Math.max(uStart, Math.min(src.length, uEnd))

  const matched = siblings.filter((e) => pickedIds.has(e.id)).sort((a, b) => (a.anchorStart - b.anchorStart) || (a.at - b.at))
  if (matched.length === 0) {
    return { ...createLayerEntry(clean, { parentId: pid, anchorStart: s0, anchorEnd: s1, anchorText: src.slice(s0, s1), text: src.slice(s0, s1), at: input.at }), mergedCount: 0 }
  }

  // 计算已有锚点覆盖不到的区间缝隙（这些新加入的区间用原文作底稿填进下层）。
  const covered = matched.map((e) => ({ s: Math.max(uStart, Math.min(uEnd, e.anchorStart)), e: Math.max(uStart, Math.min(uEnd, e.anchorEnd)) })).sort((a, b) => a.s - b.s)
  const gaps = []
  let cursor = uStart
  for (const c of covered) {
    if (c.s > cursor) gaps.push({ s: cursor, e: c.s })
    cursor = Math.max(cursor, c.e)
  }
  if (cursor < uEnd) gaps.push({ s: cursor, e: uEnd })

  const contributions = [
    ...matched.map((e) => ({ pos: e.anchorStart, order: 0, text: e.text, entryId: e.id })),
    ...gaps.map((g) => ({ pos: g.s, order: 1, text: src.slice(g.s, g.e), entryId: null })),
  ].sort((a, b) => (a.pos - b.pos) || (a.order - b.order))
  const textBaseByEntryId = new Map()
  let accLen = 0
  for (const c of contributions) {
    if (c.entryId !== null) textBaseByEntryId.set(c.entryId, accLen)
    accLen += c.text.length
  }
  const mergedTextRaw = contributions.map((c) => c.text).join("")
  const anchorText = src.slice(uStart, uEnd)

  const survivorId = matched[0].id
  const removedIds = new Set(matched.slice(1).map((e) => e.id))
  const mergedEntry = {
    id: survivorId,
    parentId: pid,
    anchorStart: uStart,
    anchorEnd: uEnd,
    anchorText,
    text: mergedTextRaw,
    at: matched.reduce((minAt, e) => (e.at > 0 && e.at < minAt ? e.at : minAt), matched[0].at),
  }

  const out = []
  for (const e of clean) {
    if (e.id === survivorId) out.push(mergedEntry)
    else if (!removedIds.has(e.id)) {
      if (removedIds.has(e.parentId)) {
        const shift = textBaseByEntryId.get(e.parentId) ?? 0
        const ns = e.anchorStart + shift
        const ne = e.anchorEnd + shift
        out.push({ ...e, parentId: survivorId, anchorStart: ns, anchorEnd: ne, anchorText: mergedTextRaw.slice(ns, ne) || e.anchorText })
      } else {
        out.push(e)
      }
    }
  }
  return { layers: normalizeDetailLayers(out), entry: mergedEntry, mergedCount: matched.length }
}

/** @param {unknown} rawLayers @param {any} input @returns {{ layers: DetailLayerEntry[], entry: DetailLayerEntry }} */
export function createLayerEntry(rawLayers, input = {}) {
  const clean = normalizeDetailLayers(rawLayers)
  const reqParent = str(input.parentId)
  const parentId = reqParent !== '' && clean.some((e) => e.id === reqParent) ? reqParent : ''
  const start = nonNegInt(input.anchorStart, 0)
  const rawEnd = Number(input.anchorEnd)
  const end = Number.isFinite(rawEnd) && rawEnd >= start ? Math.trunc(rawEnd) : start + str(input.anchorText).length
  const anchorText = str(input.anchorText)
  const atRaw = Number(input.at)
  const entry = {
    id: newId('dl'),
    parentId,
    anchorStart: start,
    anchorEnd: end,
    anchorText,
    text: str(input.text),
    at: Number.isFinite(atRaw) && atRaw > 0 ? atRaw : Date.now(),
  }
  return { layers: [...clean, entry], entry }
}

export function updateLayerEntryText(rawLayers, id, text) {
  return normalizeDetailLayers(rawLayers).map((entry) => (entry.id === id ? { ...entry, text: str(text) } : entry))
}

/** 删除某条目连同其全部后代，避免留下找不到上一层来源的孤儿条目。 */
export function removeLayerEntry(rawLayers, id) {
  const clean = normalizeDetailLayers(rawLayers)
  const doomed = new Set([str(id)])
  let changed = true
  while (changed) {
    changed = false
    for (const entry of clean) {
      if (!doomed.has(entry.id) && doomed.has(entry.parentId)) {
        doomed.add(entry.id)
        changed = true
      }
    }
  }
  return clean.filter((entry) => !doomed.has(entry.id))
}

/** 第 1 层正文发生一次编辑（oldText -> newText）时，按公共前后缀计算位移并平移根级锚点区间。 */
export function shiftRootAnchorsAfterEdit(rawLayers, oldText, newText) {
  const clean = normalizeDetailLayers(rawLayers)
  const before = str(oldText)
  const after = str(newText)
  if (before === after) return clean
  let prefix = 0
  const minLen = Math.min(before.length, after.length)
  while (prefix < minLen && before.charCodeAt(prefix) === after.charCodeAt(prefix)) prefix += 1
  let suffix = 0
  while (suffix < minLen - prefix && before.charCodeAt(before.length - 1 - suffix) === after.charCodeAt(after.length - 1 - suffix)) suffix += 1
  const oldEditEnd = before.length - suffix
  const newEditEnd = after.length - suffix
  const shift = newEditEnd - oldEditEnd
  const mapped = clean.map((entry) => {
    if (entry.parentId !== '') return entry
    let s = entry.anchorStart
    let e = entry.anchorEnd
    if (e <= prefix) return { ...entry }
    if (s >= oldEditEnd) {
      s += shift
      e += shift
    } else {
      s = s <= prefix ? s : prefix
      e = e >= oldEditEnd ? e + shift : newEditEnd
      if (e < s) e = s
    }
    s = Math.max(0, Math.min(after.length, s))
    e = Math.max(s, Math.min(after.length, e))
    return { ...entry, anchorStart: s, anchorEnd: e }
  })
  // 强制根级锚点按位置互不重叠；被删空或完全被覆盖而坍缩成零宽的根锚点连同其下级一并清理，避免留下空层。
  const rootsSorted = mapped.filter((e) => e.parentId === '').sort((a, b) => (a.anchorStart - b.anchorStart) || (a.at - b.at))
  const collapsedRootIds = new Set()
  let prevEnd = 0
  const fixedRoot = new Map()
  for (const r of rootsSorted) {
    const s = Math.max(prevEnd, Math.min(after.length, r.anchorStart))
    const e = Math.max(s, Math.min(after.length, r.anchorEnd))
    if (e <= s) {
      collapsedRootIds.add(r.id)
      continue
    }
    prevEnd = e
    fixedRoot.set(r.id, { ...r, anchorStart: s, anchorEnd: e, anchorText: after.slice(s, e) })
  }
  const doomed = new Set(collapsedRootIds)
  let changed = true
  while (changed) {
    changed = false
    for (const e of mapped) {
      if (!doomed.has(e.id) && doomed.has(e.parentId)) {
        doomed.add(e.id)
        changed = true
      }
    }
  }
  return mapped.filter((e) => !doomed.has(e.id)).map((e) => (e.parentId === '' ? fixedRoot.get(e.id) : e)).filter(Boolean)
}

/**
 * 计算某一层视图里连续排版的片段列表：
 * - 第 1 层视图：整段 node.text 一个片段，可编辑、无底色。
 * - 第 N（N>=2）层视图：在上一层来源里，有目标深度条目的区间替换成该条目 text（fieldEntryId 非空，可编辑、带本层底色）；
 *   没有目标深度条目的部分仍显示来源原文切片（fieldEntryId 为空，只读、透明底，选中它新建层级时仍按它的来源层归属挂载）。
 */
/** @param {string} sourceText @param {unknown} rawLayers @param {number} targetDepth @param {string} [ownerNodeId] @returns {any[]} */
export function composeDetailPieces(sourceText, rawLayers, targetDepth, ownerNodeId = '') {
  const layers = normalizeDetailLayers(rawLayers)
  const srcAll = str(sourceText)
  const target = Math.max(ROOT_LAYER_DEPTH, Math.trunc(Number(targetDepth) || ROOT_LAYER_DEPTH))
  const flat = flattenDetailLayers(layers)
  const depthById = new Map(flat.map((e) => [e.id, e.depth]))
  const childrenOf = new Map()
  for (const e of layers) {
    const list = childrenOf.get(e.parentId) ?? []
    list.push(e)
    childrenOf.set(e.parentId, list)
  }
  for (const list of childrenOf.values()) list.sort((a, b) => (a.anchorStart - b.anchorStart) || (a.at - b.at))

  const out = []
  const emitSourceSlice = (ownerId, src, start, end) => {
    if (end <= start) return
    const ownerDepth = ownerId === '' ? ROOT_LAYER_DEPTH : (depthById.get(ownerId) ?? ROOT_LAYER_DEPTH)
    out.push({
      ownerNodeId: str(ownerNodeId),
      text: src.slice(start, end),
      fieldEntryId: '',
      anchorParentId: ownerId,
      anchorOffset: start,
      sourceDepth: ownerDepth,
    })
  }
  const walk = (ownerId, src, currentLevel) => {
    if (currentLevel >= target) {
      emitSourceSlice(ownerId, src, 0, src.length)
      return
    }
    const nextLevel = currentLevel + 1
    const kids = (childrenOf.get(ownerId) ?? []).filter((e) => depthById.get(e.id) === nextLevel)
    if (kids.length === 0) {
      emitSourceSlice(ownerId, src, 0, src.length)
      return
    }
    let cursor = 0
    for (const kid of kids) {
      const clampedStart = Math.min(src.length, kid.anchorStart)
      const clampedEnd = Math.min(src.length, Math.max(clampedStart, kid.anchorEnd))
      // 与前面的同层条目重叠且已被覆盖的部分直接跳过：绝不把同一段原文的多个重复条目文字首尾拼接。
      if (clampedEnd <= cursor || clampedEnd <= clampedStart) continue
      const s = Math.max(cursor, clampedStart)
      const e = Math.max(s, clampedEnd)
      if (s > cursor) emitSourceSlice(ownerId, src, cursor, s)
      // 字段被清空为空串时回落到底稿 anchorText：保证字段在文档里始终有带标记的文字承载（不塌成 0 宽无标记洞）。
      const fieldText = kid.text !== '' ? kid.text : kid.anchorText
      if (nextLevel === target) {
        out.push({
          ownerNodeId: str(ownerNodeId),
          text: fieldText,
          fieldEntryId: kid.id,
          anchorParentId: kid.id,
          anchorOffset: 0,
          sourceDepth: nextLevel,
        })
      } else {
        walk(kid.id, fieldText, nextLevel)
      }
      cursor = e
    }
    if (cursor < src.length) emitSourceSlice(ownerId, src, cursor, src.length)
  }
  walk('', srcAll, ROOT_LAYER_DEPTH)
  return out
}

export function piecesPlainText(pieces) {
  return arr(pieces).map((p) => str(p?.text)).join('')
}

/**
 * 把片段列表转成 ProseMirror doc JSON（按 \n 切段落，fieldEntryId 非空的片段打 layerSpan 标记），
 * 并返回每个非空文本 run 在 ProseMirror 文档里的精确位置区间及其对应片段/片内偏移。
 */
/** ProseMirror doc JSON 构建：段落记录 layerEntryId 归属，返回 run 位置与纯文本。 */
export function buildDetailDoc(pieces) {
  const list = arr(pieces)
  const paragraphs = []
  let current = []
  list.forEach((piece, pieceIndex) => {
    const entryId = str(piece.fieldEntryId) || null
    const parts = str(piece.text).split('\n')
    let partStartInPiece = 0
    parts.forEach((part, idx) => {
      if (idx > 0) {
        paragraphs.push(current)
        current = []
      }
      if (part !== '') current.push({ text: part, entryId, pieceIndex, partStartInPiece })
      partStartInPiece += part.length + 1
    })
  })
  paragraphs.push(current)
  const runs = []
  let paraTextStart = 1
  const content = paragraphs.map((runsInPara) => {
    let offsetInPara = 0
    const nodes = []
    for (const r of runsInPara) {
      const from = paraTextStart + offsetInPara
      runs.push({
        from,
        to: from + r.text.length,
        pieceIndex: r.pieceIndex,
        charStartInPiece: r.partStartInPiece,
        entryId: r.entryId,
        text: r.text,
      })
      offsetInPara += r.text.length
      const node = { type: 'text', text: r.text }
      if (r.entryId) node.marks = [{ type: LAYER_MARK_NAME, attrs: { entryId: r.entryId } }]
      nodes.push(node)
    }
    const paraNode = { type: 'paragraph' }
    if (nodes.length > 0) paraNode.content = nodes
    paraTextStart += offsetInPara + 2
    return paraNode
  })
  return { doc: { type: 'doc', content }, runs, plainText: paragraphs.map((rs) => rs.map((r) => r.text).join('')).join('\n') }
}

export function reconcileFieldEdit(acceptedPieces, nowPlain) {
  const prev = arr(acceptedPieces)
  const nextText = str(nowPlain)
  const prevText = piecesPlainText(prev)
  if (prevText === nextText) return { accepted: true, pieces: prev }
  let prefix = 0
  const minL = Math.min(prevText.length, nextText.length)
  while (prefix < minL && prevText.charCodeAt(prefix) === nextText.charCodeAt(prefix)) prefix += 1
  let suffix = 0
  while (suffix < minL - prefix && prevText.charCodeAt(prevText.length - 1 - suffix) === nextText.charCodeAt(nextText.length - 1 - suffix)) suffix += 1
  const oldEnd = prevText.length - suffix
  const newEnd = nextText.length - suffix
  const isPureInsert = prefix === oldEnd
  let targetIdx = -1
  let spanStart = 0
  for (let i = 0; i < prev.length; i += 1) {
    const piece = prev[i]
    const start = spanStart
    const end = start + str(piece.text).length
    spanStart = end
    if (piece.fieldEntryId === '') continue
    if (isPureInsert) {
      if (start <= prefix && prefix <= end) { targetIdx = i; break }
    } else {
      if (prefix >= start && oldEnd <= end) { targetIdx = i; break }
    }
  }
  if (targetIdx < 0) return { accepted: false, pieces: prev }
  const tStart = prev.slice(0, targetIdx).reduce((acc, p) => acc + str(p.text).length, 0)
  const relFrom = prefix - tStart
  const relTo = oldEnd - tStart
  const oldPieceText = str(prev[targetIdx].text)
  const updatedText = oldPieceText.slice(0, relFrom) + nextText.slice(prefix, newEnd) + oldPieceText.slice(relTo)
  const out = prev.map((p, i) => (i === targetIdx ? { ...p, text: updatedText } : p))
  if (piecesPlainText(out) !== nextText) return { accepted: false, pieces: prev }
  return { accepted: true, pieces: out }
}

/** 把纯文本（段落间 \n）里的 UTF-16 下标转成 ProseMirror 文档位置；用于 InputRef.setSelection 语义的富文本适配。 */
/** @param {any} docJson @param {number} plainOffset @returns {number} */
const __pmPlainIndexCache = new WeakMap()
function __indexForDoc(docJson) {
  if (docJson && typeof docJson === 'object' && __pmPlainIndexCache.has(docJson)) return __pmPlainIndexCache.get(docJson)
  const blocks = arr(docJson?.content)
  const plainEnds = new Float64Array(blocks.length)
  const pmEnds = new Float64Array(blocks.length)
  const plainStarts = new Float64Array(blocks.length)
  const pmStarts = new Float64Array(blocks.length)
  const lens = new Float64Array(blocks.length)
  let nodeStart = 0
  let plainStart = 0
  for (let i = 0; i < blocks.length; i += 1) {
    const len = arr(blocks[i]?.content).reduce((acc, it) => (it?.type === 'text' ? acc + str(it.text).length : acc), 0)
    lens[i] = len
    plainStarts[i] = plainStart
    pmStarts[i] = nodeStart + 1
    plainEnds[i] = plainStart + len
    pmEnds[i] = nodeStart + 1 + len
    nodeStart += len + 2
    plainStart += len + 1
  }
  const idx = { plainEnds, pmEnds, plainStarts, pmStarts, lens, count: blocks.length }
  if (docJson && typeof docJson === 'object') __pmPlainIndexCache.set(docJson, idx)
  return idx
}
function __lowerBoundFirstGE(arrF, target) {
  let lo = 0
  let hi = arrF.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (arrF[mid] < target) lo = mid + 1
    else hi = mid
  }
  return lo
}
export function pmPosFromPlainOffset(docJson, plainOffset) {
  const idx = __indexForDoc(docJson)
  if (idx.count === 0) return 1
  const target = Math.max(0, Math.trunc(Number(plainOffset) || 0))
  const found = __lowerBoundFirstGE(idx.plainEnds, target)
  const i = found < idx.count ? found : idx.count - 1
  return idx.pmStarts[i] + Math.max(0, Math.min(idx.lens[i], target - idx.plainStarts[i]))
}

/** pmPosFromPlainOffset 的逆映射：把 ProseMirror 文档位置转成纯文本 UTF-16 下标（供 editorSelection 润色/查找使用）。 */
/** @param {any} docJson @param {number} pmPos @returns {number} */
export function plainOffsetFromPmPos(docJson, pmPos) {
  const idx = __indexForDoc(docJson)
  if (idx.count === 0) return 0
  const pn = Number(pmPos)
  const p = Number.isFinite(pn) ? pn : 0
  const found = __lowerBoundFirstGE(idx.pmEnds, p)
  const i = found < idx.count ? found : idx.count - 1
  return idx.plainStarts[i] + Math.max(0, Math.min(idx.lens[i], p - idx.pmStarts[i]))
}

/** 把编辑器选区 [from, to) 映射回某一段来源文本的局部锚点区间；跨不同来源不映射。 */
export function mapDocSelectionToAnchor(pieces, runs, from, to) {
  const list = arr(pieces)
  const runList = arr(runs)
  if (list.length === 0 || runList.length === 0 || !(to > from)) return null
  const toPieceOffset = (p, isEnd) => {
    if (!isEnd) {
      const inner = runList.find((r) => p >= r.from && p < r.to)
      if (inner) return { pieceIndex: inner.pieceIndex, offset: inner.charStartInPiece + (p - inner.from) }
      const atEnd = [...runList].reverse().find((r) => p === r.to)
      if (atEnd) return { pieceIndex: atEnd.pieceIndex, offset: atEnd.charStartInPiece + atEnd.text.length }
      const nextR = runList.find((r) => p <= r.from)
      if (nextR) return { pieceIndex: nextR.pieceIndex, offset: nextR.charStartInPiece }
      return null
    }
    const innerE = runList.find((r) => p > r.from && p <= r.to)
    if (innerE) return { pieceIndex: innerE.pieceIndex, offset: innerE.charStartInPiece + (p - innerE.from) }
    const atStart = runList.find((r) => p === r.from)
    if (atStart) return { pieceIndex: atStart.pieceIndex, offset: atStart.charStartInPiece }
    const prevR = [...runList].reverse().find((r) => r.to <= p)
    if (prevR) return { pieceIndex: prevR.pieceIndex, offset: prevR.charStartInPiece + prevR.text.length }
    return null
  }
  const sLoc = toPieceOffset(from, false)
  const eLoc = toPieceOffset(to, true)
  if (!sLoc || !eLoc) return null
  const p1 = list[sLoc.pieceIndex]
  const pEnd = list[eLoc.pieceIndex]
  if (!p1 || p1.isSeparator || !pEnd || pEnd.isSeparator) return null
  // 跨来源时把区间收在起始片段末尾（下面 endInSource 已夹取到 p1 范围），保证 ⌘A 等整段选区可用且不串入其他来源。
  const startInSource = p1.anchorOffset + sLoc.offset
  const sameSource = p1.anchorParentId === pEnd.anchorParentId && p1.ownerNodeId === pEnd.ownerNodeId
  const endInSource = sameSource ? Math.min(p1.anchorOffset + p1.text.length, pEnd.anchorOffset + eLoc.offset) : (p1.anchorOffset + p1.text.length)
  if (endInSource <= startInSource) return null
  return {
    ownerNodeId: str(p1.ownerNodeId),
    anchorParentId: str(p1.anchorParentId),
    anchorStart: startInSource,
    anchorEnd: endInSource,
    sourceDepth: Number(p1.sourceDepth) || ROOT_LAYER_DEPTH,
  }
}
