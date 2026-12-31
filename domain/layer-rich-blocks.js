/**
 * 数字层富文本块与归属区间映射（纯函数，不依赖 UI/IO）：
 * 把 composeContainerLayerPieces 产出的片段整理为连续段落块；每段记录它在归属存储字符串中的精确起始下标 srcStart，
 * 使第 1 层改 node.text、第 N 层改字段 text 都只做局部切片替换，不整段覆盖、不丢尾部内容。
 */
import { parseCodeTypography } from './code-style.js'

const SEP_PARENT = '__detail_sep__'
const HEAD_PARENT = '__detail_heading__'

/** 计算 backing 字符串里需要隐藏不显示的配置 frontmatter 区间 [start, end)。 */
function frontmatterHiddenRange(backing) {
  const raw = String(backing ?? '')
  const fm = parseCodeTypography(raw).frontmatter
  if (!fm) return null
  const start = raw.indexOf(fm)
  if (start < 0) return null
  let end = start + fm.length
  while (end < raw.length && raw[end] === '\n') end += 1
  return [start, end]
}

/**
 * @param {any[]} pieces composeContainerLayerPieces 片段列表
 * @param {(ownerNodeId: string) => string} readRootText 读取节点完整 node.text（用于定位 frontmatter 隐藏区间）
 */
export function buildLayerRichBlocks(pieces, readRootText) {
  const blocks = []
  let cur = null
  const flush = () => { if (cur && cur.segs.length > 0) blocks.push(cur); cur = null }
  const ensurePara = () => {
    if (!cur || cur.kind !== 'paragraph') { flush(); cur = { kind: 'paragraph', segs: [] } }
    return cur
  }

  for (const p of Array.isArray(pieces) ? pieces : []) {
    const text = String(p?.text ?? '')
    if (p?.isSeparator || p?.anchorParentId === SEP_PARENT) {
      if (/^#{1,6} $/.test(text)) {
        flush()
        cur = { kind: 'heading', level: text.indexOf(' '), nodeId: '', segs: [] }
      } else {
        flush()
      }
      continue
    }
    if (p?.headingNodeId) {
      if (!cur || cur.kind !== 'heading') { flush(); cur = { kind: 'heading', level: 1, nodeId: String(p.headingNodeId), segs: [] } }
      cur.nodeId = String(p.headingNodeId)
      if (text.length > 0) {
        cur.segs.push({ text, ownerNodeId: String(p.ownerNodeId), fieldEntryId: '', anchorParentId: HEAD_PARENT, srcStart: 0, headingNodeId: String(p.headingNodeId) })
      }
      continue
    }

    const ownerNodeId = String(p?.ownerNodeId ?? '')
    const fieldEntryId = String(p?.fieldEntryId ?? '')
    const anchorParentId = String(p?.anchorParentId ?? '')
    const baseOffset = Number(p?.anchorOffset) || 0
    const fmRange = fieldEntryId === '' && anchorParentId === '' ? frontmatterHiddenRange(readRootText(ownerNodeId)) : null

    let last = 0
    const pushChunk = (a, b) => {
      if (b <= a) return
      // 按 frontmatter 隐藏区间裁掉落在其中的字符，同时保持 srcStart 为原 backing 下标
      const absA = baseOffset + a
      const absB = baseOffset + b
      const spans = []
      if (fmRange && absB > fmRange[0] && absA < fmRange[1]) {
        if (absA < fmRange[0]) spans.push([a, fmRange[0] - baseOffset])
        if (absB > fmRange[1]) spans.push([fmRange[1] - baseOffset, b])
      } else {
        spans.push([a, b])
      }
      for (const [sa, sb] of spans) {
        const segText = text.slice(sa, sb)
        if (segText.length === 0) continue
        const hm = /^(#{1,6})(\s+)(.+)$/.exec(segText)
        if (hm) {
          // 正文里独占一行的 ATX 标题渲染为独立标题块；srcStart 精确指向标题文字起点，局部编辑不动 # 前缀
          flush()
          const tStart = sa + hm[1].length + hm[2].length
          blocks.push({
            kind: 'heading',
            level: hm[1].length,
            nodeId: ownerNodeId,
            segs: [{ text: hm[3], ownerNodeId, fieldEntryId, anchorParentId, srcStart: baseOffset + tStart, headingNodeId: '' }],
          })
          cur = null
          continue
        }
        const block = ensurePara()
        block.segs.push({
          text: segText,
          ownerNodeId,
          fieldEntryId,
          anchorParentId,
          srcStart: baseOffset + sa,
          headingNodeId: '',
        })
      }
    }

    const re = /\n+/g
    let m = re.exec(text)
    while (m !== null) {
      pushChunk(last, m.index)
      flush()
      last = m.index + m[0].length
      m = re.exec(text)
    }
    pushChunk(last, text.length)
    // 不在片段边界强制换段：同一句话被字段切开的相邻片段仍留在同一个段落块内，只按底稿本身的换行分段
  }
  flush()
  return blocks
}

export function blocksToRichJson(blocks) {
  const out = []
  for (const b of blocks) {
    const content = b.segs.filter((s) => s.text.length > 0).map((s) => ({ type: 'text', text: s.text }))
    if (content.length === 0) continue
    if (b.kind === 'heading') out.push({ type: 'heading', attrs: { level: b.level, textAlign: null }, content })
    else out.push({ type: 'paragraph', attrs: { textAlign: null }, content })
  }
  if (out.length === 0) out.push({ type: 'paragraph', attrs: { textAlign: null }, content: [{ type: 'text', text: ' ' }] })
  return out
}

/** 期望的编辑器纯文本（各段文字直接拼接，段落块之间一个 \n）。 */
export function blocksExpectedPlain(blocks) {
  const parts = []
  for (const b of blocks) {
    const t = b.segs.map((s) => s.text).join('')
    if (t.length > 0) parts.push(t)
  }
  return parts.join('\n')
}

/** 展平所有段并按顺序定位到编辑器 getText() 纯文本坐标 [pStart, pEnd)。 */
export function locateSegmentsInPlain(blocks, plainText) {
  const plain = String(plainText ?? '')
  const flat = []
  for (const b of blocks) for (const s of b.segs) flat.push({ ...s })
  let cursor = 0
  for (const seg of flat) {
    if (seg.text.length === 0) { seg.pStart = -1; seg.pEnd = -1; continue }
    const atCursor = plain.startsWith(seg.text, cursor) ? cursor : -1
    const idx = atCursor >= 0 ? atCursor : plain.indexOf(seg.text, cursor)
    if (idx < 0) { seg.pStart = -1; seg.pEnd = -1; continue }
    seg.pStart = idx
    seg.pEnd = idx + seg.text.length
    cursor = seg.pEnd
  }
  return flat
}

function segBackingKey(seg) {
  if (seg.headingNodeId) return 'title:' + seg.headingNodeId
  if (seg.fieldEntryId !== '') return 'field:' + seg.ownerNodeId + ':' + seg.fieldEntryId
  return 'src:' + seg.ownerNodeId + ':' + seg.anchorParentId
}

/**
 * 把一次编辑器纯文本变更规划为对各归属字符串的局部替换操作，绝不整段覆盖无关区域。
 * readBacking(seg) 返回该段归属字符串的当前完整文本（title / entry fieldText / node.text）。
 */
export function planLayerPlainEdit(locatedSegs, prevPlain, nowPlain, readBacking) {
  const before = String(prevPlain ?? '')
  const after = String(nowPlain ?? '')
  if (before === after) return { ops: [], changed: false }
  const segs = (Array.isArray(locatedSegs) ? locatedSegs : []).filter((s) => s.pStart >= 0 && s.pEnd > s.pStart)
  if (segs.length === 0) return { ops: [], changed: false }

  let p = 0
  const minL = Math.min(before.length, after.length)
  while (p < minL && before.charCodeAt(p) === after.charCodeAt(p)) p += 1
  let sfx = 0
  while (sfx < minL - p && before.charCodeAt(before.length - 1 - sfx) === after.charCodeAt(after.length - 1 - sfx)) sfx += 1
  const oldEnd = before.length - sfx
  const newEnd = after.length - sfx
  const inserted = after.slice(p, newEnd)
  const pureInsert = p === oldEnd

  const touched = segs.filter((s) => pureInsert ? (s.pStart < p && p < s.pEnd) || (s.pEnd === p) || (s.pStart === p) : (s.pEnd > p && s.pStart < oldEnd))
  if (touched.length === 0) {
    // 落在段落换行间隙上的纯插入：并入前一段末尾
    if (pureInsert) {
      let prev = null
      for (const s of segs) { if (s.pEnd <= p) prev = s; else break }
      if (prev) touched.push(prev)
    }
    if (touched.length === 0) return { ops: [], changed: false }
  }
  // 纯插入且 p 正好落在两段分界：优先严格内部 > 字段段 > 前一段末尾
  let ordered = touched.slice().sort((a, b) => a.pStart - b.pStart || a.pEnd - b.pEnd)
  if (pureInsert && ordered.length > 1) {
    const interior = ordered.find((s) => s.pStart < p && p < s.pEnd)
    if (interior) ordered = [interior]
    else {
      const fld = ordered.find((s) => s.fieldEntryId !== '' && s.pStart <= p && p <= s.pEnd)
      ordered = [fld || ordered[0]]
    }
  }

  // 按相邻同 backing 归组（组间 backing 下标差 <= 4 视为同段内被跳过的换行，不跨不相邻块合并）
  const groups = []
  for (const s of ordered) {
    const key = segBackingKey(s)
    const lastG = groups[groups.length - 1]
    if (lastG && lastG.key === key && s.pStart - lastG.pEnd <= 2) {
      lastG.items.push(s)
      lastG.pEnd = Math.max(lastG.pEnd, s.pEnd)
    } else {
      groups.push({ key, pStart: s.pStart, pEnd: s.pEnd, items: [s] })
    }
  }

  // 每个 backing 独立计算替换区间，自后往前拼接；跨组只把 inserted 放到第一组，其余组仅做局部删除
  const editsByKey = new Map()
  groups.forEach((g, gi) => {
    const ins = gi === 0 ? inserted : ''
    const oStart = pureInsert ? Math.min(Math.max(p, g.pStart), g.pEnd) : Math.max(p, g.pStart)
    const oEnd = pureInsert ? oStart : Math.min(oldEnd, g.pEnd)
    // 组内纯文本偏移映射回 backing 下标：找包含边界或紧邻边界的段
    const posToBacking = (off, isEnd) => {
      if (off <= g.pStart) return g.items[0].srcStart
      if (off >= g.pEnd) { const l = g.items[g.items.length - 1]; return l.srcStart + l.text.length }
      for (let i = 0; i < g.items.length; i++) {
        const s = g.items[i]
        if (off >= s.pStart && off <= s.pEnd) return s.srcStart + (off - s.pStart)
        if (off < s.pStart) {
          // 落在同组两段换行间隙：起点归前段末尾、终点归后段起点
          const prev = g.items[i - 1]
          return isEnd ? s.srcStart : (prev.srcStart + prev.text.length)
        }
      }
      const l = g.items[g.items.length - 1]
      return l.srcStart + l.text.length
    }
    const bS = posToBacking(oStart, false)
    const bE = Math.max(bS, posToBacking(oEnd, true))
    const key = segBackingKey(g.items[0])
    const list = editsByKey.get(key) || []
    list.push({ bS, bE, ins, seg: g.items[0] })
    editsByKey.set(key, list)
  })

  const ops = []
  for (const list of editsByKey.values()) {
    list.sort((a, b) => b.bS - a.bS)
    const seg0 = list[0].seg
    const backing = String(readBacking(seg0) ?? '')
    let next = backing
    for (const e of list) {
      const s0 = Math.max(0, Math.min(next.length, e.bS))
      const s1 = Math.max(s0, Math.min(next.length, e.bE))
      next = next.slice(0, s0) + e.ins + next.slice(s1)
    }
    if (next !== backing) {
      if (seg0.headingNodeId) ops.push({ kind: 'title', nodeId: String(seg0.headingNodeId), text: next })
      else if (seg0.fieldEntryId !== '') ops.push({ kind: 'field', nodeId: String(seg0.ownerNodeId), entryId: String(seg0.fieldEntryId), text: next })
      else if (seg0.anchorParentId !== '') ops.push({ kind: 'field', nodeId: String(seg0.ownerNodeId), entryId: String(seg0.anchorParentId), text: next })
      else ops.push({ kind: 'root', nodeId: String(seg0.ownerNodeId), text: next })
    }
  }
  return { ops, changed: true }
}

/** 选区 [s, t)（编辑器纯文本下标）映射为建下层用的锚点草稿参数。 */
export function mapRichSelectionToDraft(locatedSegs, s, t) {
  const a = Math.max(0, Math.min(s, t))
  const b = Math.max(a, Math.max(s, t))
  if (b <= a) return null
  const segs = (Array.isArray(locatedSegs) ? locatedSegs : []).filter((x) => x.headingNodeId === '' && x.pStart >= 0 && x.pEnd > x.pStart && x.pEnd > a && x.pStart < b)
  if (segs.length === 0) return null
  const first = segs[0]
  const sameParent = segs.filter((x) => x.ownerNodeId === first.ownerNodeId && x.anchorParentId === first.anchorParentId)
  const f = sameParent[0]
  const l = sameParent[sameParent.length - 1]
  const anchorStart = f.srcStart + Math.max(0, a - f.pStart)
  const anchorEnd = l.srcStart + Math.min(l.text.length, b - l.pStart)
  if (anchorEnd <= anchorStart) return null
  return { nodeId: f.ownerNodeId, parentId: f.anchorParentId, anchorStart, anchorEnd }
}
