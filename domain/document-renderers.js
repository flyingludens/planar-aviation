/**
 * 工作区可插拔文档渲染器与编码层语法标签高亮注册表（纯函数、不读写磁盘、不依赖框架）。
 * 默认渲染器为 markdown；codeFormat 为文档编码层语言标识（默认 'markdown'，可切为 'latex'）。
 * 后续接入新渲染器（如完整 LaTeX 排版引擎）只需调用 registerDocumentRenderer 覆盖对应 id 的实现。
 */

export const CODE_FORMAT_MARKDOWN = 'markdown'
export const CODE_FORMAT_LATEX = 'latex'
export const DEFAULT_CODE_FORMAT = CODE_FORMAT_MARKDOWN

export function normalizeCodeFormat(raw) {
  return raw === CODE_FORMAT_LATEX ? CODE_FORMAT_LATEX : CODE_FORMAT_MARKDOWN
}

export function normalizeTokenSpans(spans) {
  const sorted = (Array.isArray(spans) ? spans : [])
    .filter((s) => s && Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start)
    .map((s, i) => ({ start: Math.trunc(s.start), end: Math.trunc(s.end), tone: String(s.tone || 'tag'), index: i }))
    .sort((a, b) => (a.start - b.start) || (a.index - b.index))
  const out = []
  let cursor = 0
  for (const s of sorted) {
    if (s.end <= cursor) continue
    const start = Math.max(cursor, s.start)
    if (s.end <= start) continue
    out.push({ start, end: s.end, tone: s.tone })
    cursor = s.end
  }
  return out
}

const BT = String.fromCharCode(96)
const BT3 = BT.repeat(3)
const TILDE3 = '~~~'

export function highlightMarkdownTags(rawSource) {
  const src = typeof rawSource === 'string' ? rawSource : ''
  const spans = []
  const push = (start, end, tone) => { if (end > start) spans.push({ start, end, tone }) }

  const lines = src.split('\n')
  let offset = 0
  let inFence = false
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const trimmed = line.trim()
    const isFenceLine = trimmed.startsWith(BT3) || trimmed.startsWith(TILDE3)
    if (!inFence && isFenceLine) {
      inFence = true
      push(offset, offset + line.length, 'fence')
    } else if (inFence && isFenceLine) {
      push(offset, offset + line.length, 'fence')
      inFence = false
    } else if (inFence) {
      if (line.length > 0) push(offset, offset + line.length, 'fence-block')
    } else {
      const hm = /^[ \t]*(#{1,6})[ \t]/.exec(line)
      if (hm) push(offset + line.indexOf(hm[1]), offset + line.indexOf(hm[1]) + hm[1].length, 'heading')
      const qm = /^[ \t]*>[ \t]?/.exec(line)
      if (qm) {
        const gt = line.indexOf('>')
        push(offset + gt, offset + gt + 1, 'quote')
      }
      const lm = /^[ \t]*([-+*]|[0-9]+\.)[ \t]+/.exec(line)
      if (lm) {
        const tok = lm[0].trim()
        const pos = line.indexOf(tok)
        push(offset + pos, offset + pos + tok.length, 'list')
      }
    }
    offset += line.length + (i < lines.length - 1 ? 1 : 0)
  }

  for (const m of src.matchAll(/<[a-zA-Z/!][^>]*>/g)) push(m.index, m.index + m[0].length, 'tag')
  const NL = String.fromCharCode(10)
  const codeRe = new RegExp(BT + '[^' + BT + NL + ']+' + BT, 'g')
  for (const m of src.matchAll(codeRe)) push(m.index, m.index + m[0].length, 'code')
  for (const delim of ['**', '__', '~~']) {
    const esc = delim === '**' ? '\\*\\*' : delim
    const re = new RegExp(esc + '([^\\n]+)' + esc, 'g')
    for (const m of src.matchAll(re)) {
      const s = m.index
      push(s, s + delim.length, delim === '~~' ? 'strike' : 'emph')
      const closeStart = s + m[0].length - delim.length
      push(closeStart, closeStart + delim.length, delim === '~~' ? 'strike' : 'emph')
    }
  }
  for (const m of src.matchAll(/\[[^\]\n]*\]\([^()\n]+\)/g)) push(m.index, m.index + m[0].length, 'link')
  return normalizeTokenSpans(spans)
}

export function highlightLatexTags(rawSource) {
  const src = typeof rawSource === 'string' ? rawSource : ''
  const spans = []
  const push = (start, end, tone) => { if (end > start) spans.push({ start, end, tone }) }
  for (const m of src.matchAll(/\\(?:begin|end)\{[^}\n]*\}/g)) push(m.index, m.index + m[0].length, 'env')
  for (const m of src.matchAll(/\\[a-zA-Z]+\*?/g)) push(m.index, m.index + m[0].length, 'command')
  for (const m of src.matchAll(/\$/g)) push(m.index, m.index + 1, 'math')
  for (const m of src.matchAll(/%[^\n]*/g)) push(m.index, m.index + m[0].length, 'comment')
  return normalizeTokenSpans(spans)
}

export function latexToRenderMarkdown(rawSource) {
  let s = typeof rawSource === 'string' ? rawSource : ''
  s = s.replace(/\\\[([\s\S]*?)\\\]/g, (_m, body) => '\n\n$$' + body + '$$\n\n')
  s = s.replace(/\\\(([\s\S]*?)\\\)/g, (_m, body) => '$' + body + '$')
  s = s.replace(/\\begin\{equation\*?\}([\s\S]*?)\\end\{equation\*?\}/g, (_m, body) => '\n\n$$' + body + '$$\n\n')
  s = s.replace(/\\section\{([^}]*)\}/g, (_m, t) => '\n\n## ' + t + '\n\n')
  s = s.replace(/\\subsection\{([^}]*)\}/g, (_m, t) => '\n\n### ' + t + '\n\n')
  s = s.replace(/\\subsubsection\{([^}]*)\}/g, (_m, t) => '\n\n#### ' + t + '\n\n')
  s = s.replace(/\\textbf\{([^}]*)\}/g, '**$1**')
  s = s.replace(/\\(?:emph|textit)\{([^}]*)\}/g, '*$1*')
  s = s.replace(/\\texttt\{([^}]*)\}/g, (_m, t) => BT + t + BT)
  s = s.replace(/\\begin\{itemize\}|\\end\{itemize\}/g, '\n')
  s = s.replace(/\\item\s*/g, '- ')
  return s.trim()
}

const TONE_CLASSES = {
  heading: ['bg-[#e3edf5] text-[#1d5a85]', 'bg-[#1e3648] text-[#8fd0ff]'],
  emph: ['bg-[#ece7f5] text-[#64459e]', 'bg-[#33294d] text-[#c9b2ff]'],
  strike: ['bg-[#f2e6ec] text-[#8c4560]', 'bg-[#392430] text-[#e8a3bd]'],
  code: ['bg-[#e2f1ee] text-[#1b6b5c]', 'bg-[#183830] text-[#7fe0c8]'],
  fence: ['bg-[#dfece9] text-[#155f51]', 'bg-[#15332c] text-[#6fd4bc]'],
  'fence-block': ['bg-[#e6f0ee] text-[#1c5c4f]', 'bg-[#162f2a] text-[#79cbb6]'],
  link: ['bg-[#e6ecfa] text-[#2d4fa3]', 'bg-[#223052] text-[#9cb8ff]'],
  quote: ['bg-[#f5eedf] text-[#8a5a16]', 'bg-[#3c311c] text-[#f0c778]'],
  list: ['bg-[#f5eedf] text-[#8a5a16]', 'bg-[#3c311c] text-[#f0c778]'],
  tag: ['bg-[#fbe6ea] text-[#a82945]', 'bg-[#431d26] text-[#ff96ab]'],
  command: ['bg-[#e3edf5] text-[#1d5a85]', 'bg-[#1e3648] text-[#8fd0ff]'],
  env: ['bg-[#fbe6ea] text-[#a82945]', 'bg-[#431d26] text-[#ff96ab]'],
  math: ['bg-[#ece7f5] text-[#64459e]', 'bg-[#33294d] text-[#c9b2ff]'],
  comment: ['bg-[#ececec] text-[#666666]', 'bg-[#282828] text-[#a0a0a0]'],
}

export function syntaxToneClass(tone, light) {
  const pair = TONE_CLASSES[tone] ?? TONE_CLASSES.tag
  const cls = light ? pair[0] : pair[1]
  return cls.replace(/bg-\[#([0-9a-fA-F]{6})\]/g, "bg-[#$1ff]")
}

const renderers = new Map()

export function registerDocumentRenderer(spec) {
  if (!spec || typeof spec.id !== 'string' || spec.id.trim() === '' || typeof spec.highlight !== 'function') {
    throw new Error('invalid document renderer spec')
  }
  renderers.set(spec.id, {
    label: String(spec.label || spec.id),
    tagLabel: String(spec.tagLabel || spec.id),
    toRenderMarkdown: typeof spec.toRenderMarkdown === 'function' ? spec.toRenderMarkdown : (s) => String(s ?? ''),
    ...spec,
  })
}

export function getDocumentRenderer(id) {
  const key = String(id ?? '')
  return renderers.get(key) ?? renderers.get(DEFAULT_CODE_FORMAT)
}

export function listDocumentRenderers() {
  return Array.from(renderers.values())
}

registerDocumentRenderer({
  id: CODE_FORMAT_MARKDOWN,
  label: 'Markdown',
  tagLabel: 'Markdown',
  highlight: highlightMarkdownTags,
  toRenderMarkdown: (src) => String(src ?? ''),
})

registerDocumentRenderer({
  id: CODE_FORMAT_LATEX,
  label: 'LaTeX',
  tagLabel: 'LaTeX',
  highlight: highlightLatexTags,
  toRenderMarkdown: latexToRenderMarkdown,
})
