/**
 * 纯 JavaScript PDF 1.4 生成器：内嵌 TrueType 子集（Type0 + CIDFontType2，Identity-H），
 * 离线生成矢量中文 PDF，文本可复制搜索；不调用任何外部进程。
 */
import { subsetTrueTypeFont } from "./ttf-subset.js";

const ascii = (s) => new TextEncoder().encode(s);

function concatParts(parts) {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

const BT = String.fromCharCode(96);
function cleanInline(s) {
  return String(s).split("**").join("").replace(/\*\*([^*]+)\*\*/g, "$1").split(BT).join("").replace(/\*/g, "").trim();
}

export function markdownToBlocks(markdown) {
  let text = String(markdown ?? "").replace(/\r\n/g, "\n");
  if (text.startsWith('---\n')) {
    const close = text.indexOf('\n---', 4);
    if (close > 0 && close < 300) {
      const fm = text.slice(0, close);
      if (/fontSize|lineHeight/.test(fm)) text = text.slice(close + 4);
    }
  }
  const blocks = [];
  for (const raw of text.split('\n')) {
    const t = raw.trim();
    if (t === '') {
      if (blocks.length > 0) blocks.push({ gap: true, text: '', fontSize: 6, lineHeight: 10, before: 0, after: 0 });
      continue;
    }
    const hm = /^(#{1,6})\s+(.*)$/.exec(t);
    if (hm) {
      const lv = hm[1].length;
      const fs = lv === 1 ? 18 : lv === 2 ? 15 : 13.5;
      blocks.push({ text: cleanInline(hm[2]), fontSize: fs, lineHeight: Math.round(fs * 1.45 * 10) / 10, before: blocks.length ? 8 : 0, after: 4 });
    } else {
      blocks.push({ text: cleanInline(t), fontSize: 11.5, lineHeight: 20, before: 0, after: 0 });
    }
  }
  return blocks.filter((b, i) => !(b.gap && (i === 0 || blocks[i - 1].gap)));
}

function charGid(fontMap, cp) { return fontMap.codeToGid.get(cp) || 0; }
function charWidthPt(gid, font, fs) {
  const w = font.advanceWidths[gid] || font.unitsPerEm / 2;
  return (w / font.unitsPerEm) * fs;
}

const NO_LINE_START = '，。、；：？！）】》」』％,.!?)]}%…';

function layoutBlocks(blocks, font) {
  const maxW = 595.28 - 112; // 左右各 56pt 页边距
  const pageH = 841.89, topY = 841.89 - 58, bottomY = 56;
  const pages = [];
  let cur = [];
  let y = topY;
  const flush = () => { if (cur.length > 0) { pages.push(cur); cur = []; } };
  for (const b of blocks) {
    if (b.gap) { y -= b.lineHeight; continue; }
    y -= (b.before || 0);
    // 按字宽贪心折行
    let line = [];
    let lw = 0;
    const flushLine = () => {
      if (line.length === 0) return;
      if (y - b.lineHeight < bottomY) { flush(); y = topY; }
      cur.push({ text: line.join(''), fontSize: b.fontSize, x: 56, y });
      y -= b.lineHeight;
      line = [];
      lw = 0;
    };
    for (const ch of b.text) {
      const gid = charGid(font, ch.codePointAt(0));
      const cw = charWidthPt(gid, font, b.fontSize);
      // 避头点：句读右括号等标点不落在行首，允许前一行末尾微超一字宽悬挂
      if (lw + cw > maxW && line.length > 0 && NO_LINE_START.indexOf(ch) === -1) flushLine();
      line.push(ch); lw += cw;
    }
    flushLine();
    y -= (b.after || 0);
  }
  flush();
  if (pages.length === 0) pages.push([]);
  return pages;
}

function hex4(n) { return (n & 0xffff).toString(16).padStart(4, '0').toUpperCase(); }


export function buildPdfFromMarkdown(markdown, fontBytes) {
  const blocks = markdownToBlocks(markdown);
  const cps = new Set();
  for (const b of blocks) for (const ch of b.text) cps.add(ch.codePointAt(0));
  const font = subsetTrueTypeFont(fontBytes, cps);
  const pages = layoutBlocks(blocks, font);

  const objs = [null]; // 1-based
  const pushObj = (bodyBytes) => { objs.push(bodyBytes); return objs.length - 1; };
  const asciiObj = (s) => ascii(s);

  // 1: FontFile2 流
  const ttfLen = font.ttf.length;
  const ffHead = ascii('<< /Length ' + ttfLen + ' /Length1 ' + ttfLen + ' >>\nstream\n');
  const fontStreamId = pushObj(concatParts([ffHead, font.ttf, ascii('\nendstream')]));
  // 2: FontDescriptor
  const scale = 1000 / font.unitsPerEm;
  const fd = [
    '<< /Type /FontDescriptor /FontName /HeitiSubset /Flags 4',
    '/FontBBox [' + font.bbox.map((v) => Math.round(v * scale)).join(' ') + ']',
    '/ItalicAngle 0 /Ascent ' + Math.round(font.ascent * scale) + ' /Descent ' + Math.round(font.descent * scale) + ' /CapHeight ' + Math.round(font.bbox[3] * scale) + ' /StemV 80',
    '/FontFile2 ' + fontStreamId + ' 0 R >>',
  ].join(' ');
  const fdId = pushObj(asciiObj(fd));
  // 3: CIDFont（/W 用连续数组形式 0 [w0 w1 ...]）
  const wVals = font.advanceWidths.map((w) => Math.round(w * scale)).join(' ');
  const cid = '<< /Type /Font /Subtype /CIDFontType2 /BaseFont /HeitiSubset /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ' + fdId + ' 0 R /W [0 [' + wVals + ']] /CIDToGIDMap /Identity >>';
  const cidId = pushObj(asciiObj(cid));
  // 4: ToUnicode
  const rows = [];
  for (let g = 0; g < font.gidToChar.length; g++) {
    const cp = font.gidToChar[g];
    if (typeof cp === 'number' && cp > 0 && cp <= 0xffff) rows.push('<' + hex4(g) + '> <' + hex4(cp) + '>');
  }
  const chunks = [];
  for (let i = 0; i < rows.length; i += 100) {
    const part = rows.slice(i, i + 100);
    chunks.push(part.length + ' beginbfchar\n' + part.join('\n') + '\nendbfchar');
  }
  const cmBody = chunks.join('\n');
  const cmStr = [
    '/CIDInit /ProcSet findresource begin',
    '12 dict begin',
    'begincmap',
    '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
    '/CMapName /Adobe-Identity-UCS def',
    '/CMapType 2 def',
    '1 begincodespacerange',
    '<0000> <FFFF>',
    'endcodespacerange',
    cmBody,
    'endcmap',
    'CMapName currentdict /CMap defineresource pop',
    'end',
    'end',
    '',
  ].join('\n');
  const cmBytes = ascii(cmStr);
  const cmId = pushObj(concatParts([ascii('<< /Length ' + cmBytes.length + ' >>\nstream\n'), cmBytes, ascii('\nendstream')]));
  // 5: Type0 字体
  const t0Id = pushObj(asciiObj('<< /Type /Font /Subtype /Type0 /BaseFont /HeitiSubset /Encoding /Identity-H /DescendantFonts [' + cidId + ' 0 R] /ToUnicode ' + cmId + ' 0 R >>'));

  // 6: Pages 占位（稍后回填 Kids）
  objs.push(null);
  const pagesId = objs.length - 1;
  const pageIds = [];
  for (const pg of pages) {
    const parts = [ascii('q 1 1 1 rg 0 0 595.28 841.89 re f Q\n')];
    for (const ln of pg) {
      if (!ln.text) continue;
      let hex = '';
      for (const ch of ln.text) hex += hex4(charGid(font, ch.codePointAt(0)));
      const cmd = 'BT /F1 ' + ln.fontSize + ' Tf 0 g 1 0 0 1 ' + ln.x + ' ' + ln.y.toFixed(2) + ' Tm <' + hex + '> Tj ET\n';
      parts.push(ascii(cmd));
    }
    const data = concatParts(parts);
    const cId = pushObj(concatParts([ascii('<< /Length ' + data.length + ' >>\nstream\n'), data, ascii('\nendstream')]));
    const pId = pushObj(asciiObj('<< /Type /Page /Parent ' + pagesId + ' 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 ' + t0Id + ' 0 R >> >> /Contents ' + cId + ' 0 R >>'));
    pageIds.push(pId);
  }
  objs[pagesId] = asciiObj('<< /Type /Pages /Kids [' + pageIds.map((id) => id + ' 0 R').join(' ') + '] /Count ' + pageIds.length + ' >>');
  const catId = pushObj(asciiObj('<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>'));

  // 序列化与 xref
  const header = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]);
  const fileChunks = [header];
  const offsets = [0];
  let pos = header.length;
  for (let id = 1; id < objs.length; id++) {
    offsets.push(pos);
    const body = objs[id];
    const pre = asciiObj(id + ' 0 obj\n');
    const post = asciiObj('\nendobj\n');
    fileChunks.push(pre, body, post);
    pos += pre.length + body.length + post.length;
  }
  const xrefPos = pos;
  let xr = 'xref\n0 ' + objs.length + '\n0000000000 65535 f\r\n';
  for (let id = 1; id < objs.length; id++) xr += String(offsets[id]).padStart(10, '0') + ' 00000 n\r\n';
  xr += 'trailer\n<< /Size ' + objs.length + ' /Root ' + catId + ' 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF\n';
  fileChunks.push(asciiObj(xr));
  return concatParts(fileChunks);
}
