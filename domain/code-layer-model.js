/**
 * 统一节点 Markdown 源模型（纯函数，不依赖框架与 IO）：
 * 数字层 TextView 渲染的字符串与编码层持有的源码字符串来自同一个组合器，不分开维护两份结构。
 * 标题文字片段带 headingNodeId（可编辑写回 renameNode），# 前缀与换行分隔为结构片段。
 */
import { composeDetailPieces, piecesPlainText } from './detail-layers.js'

const SEP_PARENT = '__detail_sep__'
const HEAD_PARENT = '__detail_heading__'

function sepPiece(text) {
  return { ownerNodeId: '', text, fieldEntryId: '', anchorParentId: SEP_PARENT, anchorOffset: 0, sourceDepth: 1, isSeparator: true }
}

function titlePiece(text, nodeId) {
  return { ownerNodeId: String(nodeId), text: String(text ?? ''), fieldEntryId: '', anchorParentId: HEAD_PARENT, anchorOffset: 0, sourceDepth: 1, isSeparator: false, headingNodeId: String(nodeId) }
}

/**
 * 节点文档统一片段：当前节点标题（# 标题）与各级子标题（## / ### 按相对层级）及指定深度正文。
 * 对任意节点类型（叶子章、三级标题、容器、书根）都走同一规则。
 */
/**
 * @param {any} ws
 * @param {any} resolveNode
 * @param {number} targetDepth
 * @param {boolean} includeRootHeading
 * @param {null | ((nodeId: string) => number)} headingDepthOf 全书固定树标题深度回调（提供后按节点在整本书的深度定 # 数量）
 */
export function composeContainerLayerPieces(ws, resolveNode, targetDepth, includeRootHeading = true, headingDepthOf = null) {
  const hashesFor = (node, fallbackLevel) => {
    const raw = headingDepthOf ? Number(headingDepthOf(String(node?.id ?? ''))) : (node === ws ? 1 : fallbackLevel)
    const lv = Number.isFinite(raw) ? Math.min(6, Math.max(1, Math.trunc(raw))) : 1
    return '#'.repeat(lv)
  }
  const out = []
  let needSepBeforeNext = false
  const emitSection = (headParts, bodyParts) => {
    if ((!headParts || headParts.length === 0) && bodyParts.length === 0) return
    if (needSepBeforeNext && out.length > 0) out.push(sepPiece('\n\n'))
    needSepBeforeNext = false
    if (headParts && headParts.length > 0) {
      for (const p of headParts) out.push(p)
      // 标题后始终保留空行（正文段分隔），空正文时编码层也有一行正文行供光标输入
      out.push(sepPiece('\n\n'))
    }
    if (bodyParts.length > 0) {
      if (needSepBeforeNext && out.length > 0) out.push(sepPiece('\n\n'))
      for (const p of bodyParts) out.push(p)
      needSepBeforeNext = true
    }
  }
  const bodyPiecesOf = (n) => {
    const full = (resolveNode && resolveNode(String(n.id))) || n
    return composeDetailPieces(String(full.text ?? ''), full.detailLayers ?? [], targetDepth, String(full.id))
  }
  const headFor = (hashes, node) => (String(node?.title ?? '') !== ''
    ? [sepPiece(hashes + ' '), titlePiece(String(node.title ?? ''), String(node.id))]
    : null)

  emitSection(includeRootHeading ? headFor(hashesFor(ws, 1), ws) : null, bodyPiecesOf(ws || {}))
  const walkChildren = (n, level) => {
    for (const child of (Array.isArray(n?.children) ? n.children : [])) {
      const hashes = hashesFor(child, level)
      emitSection(headFor(hashes, child), bodyPiecesOf(child))
      walkChildren(child, level + 1)
    }
  }
  walkChildren(ws || {}, 2)
  return out
}

export function composeCodeLayerPieces(node, depth) {
  if (!node) return []
  return composeDetailPieces(String(node.text ?? ''), node.detailLayers ?? [], depth, String(node.id))
}

/** 编码层稳定基础源码片段：只由持久化 title、整段 text 与全书固定标题深度决定，绝不随查看层级或字段切片重组。 */
export function composeBaseCodeSourcePieces(title, text, treeDepth, nodeId) {
  const lv = Number.isFinite(Number(treeDepth)) ? Math.min(6, Math.max(1, Math.trunc(Number(treeDepth)))) : 1
  const out = []
  if (String(title ?? '') !== '') {
    out.push(sepPiece('#'.repeat(lv) + ' '))
    out.push(titlePiece(String(title ?? ''), String(nodeId)))
    out.push(sepPiece('\n\n'))
  }
  out.push({ ownerNodeId: String(nodeId), text: String(text ?? ''), fieldEntryId: '', anchorParentId: '', anchorOffset: 0, sourceDepth: 1, isSeparator: false })
  return out
}

export function codePiecesPlainText(pieces) {
  return piecesPlainText(Array.isArray(pieces) ? pieces : [])
}

export function reconcileCodeLayerEdit(prevPieces, nowPlain, resolveRootText, emptyNodeId = '') {
  const prev = Array.isArray(prevPieces) ? prevPieces : []
  const nextText = String(nowPlain ?? '')
  const prevText = piecesPlainText(prev)
  const none = { fieldUpdates: [], nodeTextUpdates: [], titleUpdates: [] }
  if (prevText === nextText) return { accepted: true, ...none }
  if (prevText === '' && emptyNodeId !== '') {
    return { accepted: true, ...none, nodeTextUpdates: [{ nodeId: String(emptyNodeId), text: nextText }] }
  }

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
  const starts = []
  for (let i = 0; i < prev.length; i += 1) {
    const piece = prev[i]
    const len = String(piece.text ?? '').length
    starts.push(spanStart)
    if (!piece.isSeparator) {
      const start = spanStart
      const end = start + len
      if (isPureInsert ? (start <= prefix && prefix <= end) : (prefix >= start && oldEnd <= end)) { targetIdx = i; break }
    }
    spanStart += len
  }
  if (targetIdx < 0) return { accepted: false, ...none }

  const piece = prev[targetIdx]
  const tStart = starts[targetIdx]
  const oldText = String(piece.text ?? '')
  const relFrom = prefix - tStart
  const relTo = oldEnd - tStart
  const inserted = nextText.slice(prefix, newEnd)
  const updatedPieceText = oldText.slice(0, relFrom) + inserted + oldText.slice(relTo)

  if (piece.headingNodeId) {
    if (updatedPieceText.trim() === '') return { accepted: false, ...none }
    return { accepted: true, ...none, titleUpdates: [{ nodeId: String(piece.headingNodeId), title: updatedPieceText }] }
  }

  if (piece.fieldEntryId !== '') {
    const updatedPieces = prev.map((p, i) => (i === targetIdx ? { ...p, text: updatedPieceText } : p))
    if (piecesPlainText(updatedPieces) !== nextText) return { accepted: false, ...none }
    return {
      accepted: true,
      ...none,
      fieldUpdates: [{ nodeId: String(piece.ownerNodeId), layerId: String(piece.fieldEntryId), text: updatedPieceText }],
    }
  }

  if (piece.anchorParentId === '') {
    const src = String(resolveRootText(String(piece.ownerNodeId)) ?? '')
    const a0 = piece.anchorOffset
    if (src.slice(a0, a0 + oldText.length) !== oldText) return { accepted: false, ...none }
    const newRoot = src.slice(0, a0 + relFrom) + inserted + src.slice(a0 + relTo)
    return { accepted: true, ...none, nodeTextUpdates: [{ nodeId: String(piece.ownerNodeId), text: newRoot }] }
  }

  return { accepted: false, ...none }
}


/** 把 Markdown 文本按 ATX 标题行切成有序小节（preamble + sections），供富文本/源码编辑回写映射。 */
export function parseMarkdownHeadingSections(markdown) {
  const lines = String(markdown ?? '').replace(/\r\n/g, '\n').trimEnd().split('\n')
  const sections = []
  const preambleLines = []
  let cur = null
  for (const ln of lines) {
    const m = /^(#{1,6})\s+(.*)$/.exec(ln)
    if (m) {
      if (cur !== null) cur.body = cur.bodyLines.join('\n').replace(/^\n+|\n+$/g, '')
      cur = { level: m[1].length, title: m[2].trim(), bodyLines: [] }
      sections.push(cur)
    } else if (cur === null) {
      preambleLines.push(ln)
    } else {
      cur.bodyLines.push(ln)
    }
  }
  if (cur !== null) cur.body = cur.bodyLines.join('\n').replace(/^\n+|\n+$/g, '')
  return { preamble: preambleLines.join('\n').trim(), sections: sections.map((s) => ({ level: s.level, title: s.title, body: s.body ?? '' })) }
}

export function activeLineIndexForOffsets(starts, cursorOffset) {
  const n = Array.isArray(starts) ? starts.length : 0
  if (n === 0) return 0
  const cur = Math.max(0, Number(cursorOffset) || 0)
  let active = 0
  for (let i = 0; i < n; i += 1) {
    if (starts[i] <= cur) active = i
    else break
  }
  return active
}
