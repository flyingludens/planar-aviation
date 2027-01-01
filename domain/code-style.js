/**
 * 编码层代码中的真实排版参数解析（纯函数，不依赖框架与 IO）：
 * 支持 Markdown 标准 frontmatter 形式的样式块（--- ... ---），键严格限定为 fontSize 与 lineHeight，
 * 键值全部合法形态（数字串如 '20' 也接受）才识别为配置块，避免把正文里的 --- 分隔线误判为样式。
 */

const ALLOWED_KEY = /^(fontSize|lineHeight)$/;
const KV_LINE = /^\s*([a-zA-Z]+)\s*:\s*([^\s]+)\s*$/;

export function parseCodeTypography(rawSource) {
  const src = String(rawSource ?? '');
  const lines = src.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].trim() !== '---') continue;
    // 找最近的闭合 ---（只扫到 i+8 行以内，防止跨正文大块误配）
    for (let j = i + 1; j < Math.min(lines.length, i + 9); j += 1) {
      if (lines[j].trim() === '---') {
        const inner = lines.slice(i + 1, j);
        if (inner.length === 0) break;
        let allValidShape = true;
        const parsed = {};
        for (const ln of inner) {
          const m = KV_LINE.exec(ln);
          if (!m || !ALLOWED_KEY.test(m[1])) { allValidShape = false; break; }
          parsed[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
        }
        if (allValidShape) {
          const out = { fontSize: undefined, lineHeight: undefined, body: '', frontmatter: lines.slice(i, j + 1).join('\n') };
          if (parsed.fontSize !== undefined) {
            const v = Number(parsed.fontSize);
            if (Number.isFinite(v) && v >= 10 && v <= 32) out.fontSize = v;
          }
          if (parsed.lineHeight !== undefined) {
            const v = Number(parsed.lineHeight);
            if (Number.isFinite(v) && v >= 1.2 && v <= 3) out.lineHeight = v;
          }
          // 移除 [i..j] 样式块，并清理它留下的一行多余空行（保持正文段落间距干净）
          const before = lines.slice(0, i);
          const after = lines.slice(j + 1);
          let left = before.length > 0 && before[before.length - 1].trim() === '' ? before.slice(0, -1) : before;
          let right = after.length > 0 && after[0].trim() === '' ? after.slice(1) : after;
          out.body = left.concat(right.length > 0 && left.length > 0 ? [''].concat(right) : right).join('\n');
          if (left.length === 0) out.body = (right.length > 0 && right[0] === '' ? right.slice(1) : right).join('\n');
          if (right.length === 0) out.body = left.join('\n');
          if (left.length > 0 && right.length > 0) out.body = left.join('\n') + '\n\n' + right.join('\n');
          return out;
        }
        break;
      }
    }
  }
  return { fontSize: undefined, lineHeight: undefined, body: src, frontmatter: '' };
}

/**
 * 显示层纯文本正文拆分：把 node.text 拆为格式参数块 frontmatter 与正文 body。
 * 与 joinNodeTextBody 严格互逆（body 的前导换行、空行、尾换行均原样保留）。
 */
export function splitNodeTextBody(rawSource) {
  const raw = String(rawSource ?? '')
  // No `---` marker can never be a typography frontmatter block; skip scanning/splitting the text.
  if (raw.indexOf('---') === -1) return { frontmatter: '', body: raw }
  const fm = parseCodeTypography(raw).frontmatter
  if (fm === '') return { frontmatter: '', body: raw }
  const idx = raw.indexOf(fm)
  if (idx < 0) return { frontmatter: '', body: raw }
  const before = raw.slice(0, idx)
  let after = raw.slice(idx + fm.length)
  if (after.startsWith('\n\n')) after = after.slice(2)
  else if (after.startsWith('\n')) after = after.slice(1)
  return { frontmatter: fm, body: before + after }
}

/** 与 splitNodeTextBody 严格互逆：frontmatter 非空时用标准一个空行分隔正文。 */
export function joinNodeTextBody(frontmatter, body) {
  const fm = String(frontmatter ?? '')
  const b = String(body ?? '')
  return fm !== '' ? fm + '\n\n' + b : b
}