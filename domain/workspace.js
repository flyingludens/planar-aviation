/**
 * 工作区显示范围：编辑器显示当前选中的目录条目；选中条目有子条目时，工作区按块列出该条目名下的内容，
 * 并把每个子条目的标题放在它对应正文的上方位置。纯函数、不读写磁盘、不依赖框架。
 *
 * 块结构：{ kind: 'title' | 'body', nodeId, text, level }。
 * - 标题块只在非根层级产生（根条目自身的标题已在侧边栏/顶栏显示，不重复塞进正文），level 相对选中条目从 1 起。
 * - 每个非根子条目始终紧跟一个正文块（即使正文为空也保留可编辑正文框，方便直接在标题下书写）。
 * - 根条目自身已有正文时，在第一个子标题之前放它的正文块。
 */

import { findNode, flattenLeaves } from './tree.js'

const childrenOf = (node) => (Array.isArray(node?.children) ? node.children : [])
const bodyTextOf = (node) => String(node?.text ?? '')
const titleTextOf = (node) => String(node?.title ?? '')

/** 当前工作区对应的目录节点：selectedNodeId 命中优先，其次 chapterId，再次第一个叶子。 */
export function workspaceTargetNode(nodes, selectedNodeId, fallbackChapterId) {
  const list = Array.isArray(nodes) ? nodes : []
  if (selectedNodeId) {
    const hit = findNode(list, selectedNodeId)
    if (hit !== undefined) return hit
  }
  if (fallbackChapterId) {
    const hit = findNode(list, fallbackChapterId)
    if (hit !== undefined) return hit
  }
  return flattenLeaves(list)[0]
}

/** 按阅读顺序生成当前工作区的标题块与正文块序列。 */
export function workspaceBlocks(node) {
  if (node === null || node === undefined || typeof node !== 'object') return []
  if (childrenOf(node).length === 0) {
    return [{ kind: 'body', nodeId: String(node.id), text: bodyTextOf(node), level: 0 }]
  }
  const blocks = []
  const own = bodyTextOf(node)
  if (own !== '') blocks.push({ kind: 'body', nodeId: String(node.id), text: own, level: 0 })
  const walk = (n, level) => {
    blocks.push({ kind: 'title', nodeId: String(n.id), text: titleTextOf(n), level })
    blocks.push({ kind: 'body', nodeId: String(n.id), text: bodyTextOf(n), level })
    for (const child of childrenOf(n)) walk(child, level + 1)
  }
  for (const child of childrenOf(node)) walk(child, 1)
  return blocks
}

/**
 * 工作区文本与正文字数视图（供状态栏字数、查找、AI 上下文读取）：
 * 块之间以空行分隔，跳过空正文块；charCount 只累计正文块字数，不含子标题文字。
 */
export function composeWorkspaceView(node) {
  const blocks = workspaceBlocks(node)
  const nonEmpty = blocks.filter((b) => b.kind === 'title' || b.text !== '')
  const text = nonEmpty.map((b) => b.text).join('\n\n')
  let charCount = 0
  for (const b of blocks) if (b.kind === 'body') charCount += b.text.length
  return { text, charCount }
}
