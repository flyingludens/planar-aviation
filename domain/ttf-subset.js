/**
 * TrueType / TrueType Collection 字体子集提取（纯 Uint8Array 字节运算，零平台依赖）：
 * 提取文本所需字形及复合字形组件闭包，重建 cmap format 4、glyf、loca、hmtx、hhea、maxp、head 并计算 SFNT 校验和。
 */

function u16(d, o) { return d.getUint16(o, false); }
function i16(d, o) { return d.getInt16(o, false); }
function u32(d, o) { return d.getUint32(o, false); }
function w16(d, o, v) { d.setUint16(o, v & 0xffff, false); }
function pad4(n) { return (n + 3) & ~3; }

function concatParts(parts) {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

function checksum(bytes) {
  const b = new Uint8Array(pad4(bytes.length));
  b.set(bytes);
  const d = new DataView(b.buffer);
  let s = 0;
  for (let i = 0; i < b.length; i += 4) s = (s + u32(d, i)) >>> 0;
  return s >>> 0;
}

export function parseSfnt(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let base = 0;
  if (u32(dv, 0) === 0x74746366) base = u32(dv, 12); // ttcf 首字体
  const numTables = u16(dv, base + 4);
  const tables = new Map();
  for (let i = 0; i < numTables; i += 1) {
    const r = base + 12 + i * 16;
    const tag = String.fromCharCode(bytes[r], bytes[r + 1], bytes[r + 2], bytes[r + 3]);
    tables.set(tag, { offset: u32(dv, r + 8), length: u32(dv, r + 12) });
  }
  const need = (t) => { const x = tables.get(t); if (!x) throw new Error('missing font table ' + t); return bytes.subarray(x.offset, x.offset + x.length); };
  const head = need('head'), maxp = need('maxp'), hhea = need('hhea');
  const hd = new DataView(head.buffer, head.byteOffset, head.byteLength);
  const md = new DataView(maxp.buffer, maxp.byteOffset, maxp.byteLength);
  const hd2 = new DataView(hhea.buffer, hhea.byteOffset, hhea.byteLength);
  return {
    sfntVersion: u32(dv, base),
    head, maxp, hhea,
    glyf: need('glyf'), loca: need('loca'), hmtx: need('hmtx'), cmap: need('cmap'),
    unitsPerEm: u16(hd, 18),
    indexToLocFormat: i16(hd, 50),
    numGlyphs: u16(md, 4),
    numberOfHMetrics: u16(hd2, 34),
    ascent: i16(hd2, 4), descent: i16(hd2, 6),
    bbox: [i16(hd, 36), i16(hd, 38), i16(hd, 40), i16(hd, 42)],
    name: tables.has('name') ? need('name') : null,
    post: tables.has('post') ? need('post') : null,
    os2: tables.has('OS/2') ? need('OS/2') : null,
  };
}

export function createCodePointMapper(cmap) {
  const d = new DataView(cmap.buffer, cmap.byteOffset, cmap.byteLength);
  const n = u16(d, 2);
  let f4 = -1, f12 = -1;
  for (let i = 0; i < n; i++) {
    const r = 4 + i * 8;
    const plat = u16(d, r), enc = u16(d, r + 2), off = u32(d, r + 4);
    const fmt = u16(d, off);
    if (fmt === 4 && (plat === 3 || plat === 0) && f4 < 0) f4 = off;
    if (fmt === 12 && f12 < 0) f12 = off;
    void enc;
  }
  return (code) => {
    if (f4 >= 0 && code <= 0xffff) {
      const segX2 = u16(d, f4 + 6), seg = segX2 / 2;
      const endB = f4 + 14, startB = endB + segX2 + 2, deltaB = startB + segX2, rangeB = deltaB + segX2;
      for (let i = 0; i < seg; i++) {
        if (code <= u16(d, endB + i * 2)) {
          const st = u16(d, startB + i * 2);
          if (code < st) return 0;
          const delta = i16(d, deltaB + i * 2), ro = u16(d, rangeB + i * 2);
          if (ro === 0) return (code + delta) & 0xffff;
          const g = u16(d, rangeB + i * 2 + ro + (code - st) * 2);
          return g === 0 ? 0 : (g + delta) & 0xffff;
        }
      }
      return 0;
    }
    if (f12 >= 0) {
      const ng = u32(d, f12 + 12);
      for (let i = 0; i < ng; i++) {
        const g = f12 + 16 + i * 12, sc = u32(d, g), ec = u32(d, g + 4);
        if (code >= sc && code <= ec) return u32(d, g + 8) + (code - sc);
        if (code < sc) return 0;
      }
    }
    return 0;
  };
}

function buildCmap4(codeToGid) {
  const codes = [...codeToGid.keys()].filter((c) => c > 0 && c <= 0xffff).sort((a, b) => a - b);
  const segs = [];
  for (const c of codes) {
    const g = codeToGid.get(c);
    if (!g) continue;
    const delta = (g - c) & 0xffff;
    const last = segs[segs.length - 1];
    if (last && last.end + 1 === c && last.delta === delta) last.end = c;
    else segs.push({ start: c, end: c, delta });
  }
  segs.push({ start: 0xffff, end: 0xffff, delta: 1 });
  const seg = segs.length, segX2 = seg * 2;
  const pow = Math.pow(2, Math.floor(Math.log(seg) / Math.LN2));
  const sr = padPow(seg);
  const length = 16 + seg * 8;
  const sub = new Uint8Array(pad4(length));
  const d = new DataView(sub.buffer);
  w16(d, 0, 4); w16(d, 2, length); w16(d, 4, 0); w16(d, 6, segX2);
  w16(d, 8, sr); w16(d, 10, Math.floor(Math.log(seg) / Math.LN2)); w16(d, 12, segX2 - sr);
  let o = 14;
  for (const s of segs) { w16(d, o, s.end); o += 2; }
  w16(d, o, 0); o += 2;
  for (const s of segs) { w16(d, o, s.start); o += 2; }
  for (const s of segs) { w16(d, o, s.delta); o += 2; }
  for (let i = 0; i < seg; i++) { w16(d, o, 0); o += 2; }
  void pow;
  const out = new Uint8Array(pad4(12 + sub.length));
  const od = new DataView(out.buffer);
  w16(od, 0, 0); w16(od, 2, 1); w16(od, 4, 3); w16(od, 6, 1); od.setUint32(8, 12, false);
  out.set(sub, 12);
  return out;
}

function padPow(seg) {
  const p = Math.pow(2, Math.floor(Math.log(seg) / Math.LN2));
  return p * 2;
}

export function subsetTrueTypeFont(fontBytes, codePoints) {
  const sf = parseSfnt(fontBytes);
  const mapCp = createCodeMap(sf.cmap);
  const ld = new DataView(sf.loca.buffer, sf.loca.byteOffset, sf.loca.byteLength);
  const loc = (g) => sf.indexToLocFormat === 0 ? u16(ld, g * 2) * 2 : u32(ld, g * 4);
  const gbytes = (g) => {
    if (g < 0 || g >= sf.numGlyphs) return new Uint8Array(0);
    const a = loc(g), b = loc(g + 1);
    return a >= b ? new Uint8Array(0) : sf.glyf.subarray(a, b);
  };
  const oldSet = new Set([0]), queue = [0];
  const cpOld = new Map(), cpGid = new Map(), gidCp = new Map();
  const add = (g) => { if (g > 0 && !oldSet.has(g) && g < sf.numGlyphs) { oldSet.add(g); queue.push(g); } };
  const cps = [...codePoints].filter((c) => Number.isFinite(c) && c >= 32 && c !== 127).sort((a, b) => a - b);
  for (const cp of cps) {
    const g = mapCp(cp);
    if (g > 0) { add(g); cpOld.set(cp, g); if (!gidCp.has(g)) gidCp.set(g, cp); }
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const raw = gbytes(queue[qi]);
    if (raw.length < 10) continue;
    const gd = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    if (i16(gd, 0) >= 0) continue;
    let p = 10;
    for (;;) {
      if (p + 4 > raw.length) break;
      const fl = u16(gd, p), cg = u16(gd, p + 2);
      add(cg);
      p += 4 + (fl & 1 ? 4 : 2) + (fl & 8 ? 2 : (fl & 64 ? 4 : (fl & 128 ? 8 : 0)));
      if ((fl & 32) === 0) break;
    }
  }
  const oldList = [...oldSet].sort((a, b) => a - b);
  if (oldList[0] !== 0) oldList.unshift(0);
  const oldToNew = new Map(oldList.map((g, i) => [g, i]));
  for (const [cp, og] of cpOld.entries()) cpGid.set(cp, oldToNew.get(og));
  for (const [cp, ng] of cpGid.entries()) gidCp.set(ng, cp);
  const nG = oldList.length;

  const gParts = [], locs = [];
  let gLen = 0;
  for (const og of oldList) {
    const r = gbytes(og), pad = new Uint8Array(pad4(r.length));
    pad.set(r); locs.push(gLen); gParts.push(pad); gLen += pad.length;
  }
  locs.push(gLen);
  const loca = new Uint8Array(locs.length * 4), ldOut = new DataView(loca.buffer);
  locs.forEach((v, i) => ldOut.setUint32(i * 4, v, false));
  const glyf = concatParts(gParts);

  const hdv = new DataView(sf.hmtx.buffer, sf.hmtx.byteOffset, sf.hmtx.byteLength);
  const nHM = sf.numberOfHMetrics;
  const advOf = (g) => g < nHM ? hdv.getUint16(g * 4, false) : hdv.getUint16((nHM - 1) * 4, false);
  const lsbOf = (g) => g < nHM ? hdv.getInt16(g * 4 + 2, false) : hdv.getInt16(nHM * 4 + (g - nHM) * 2, false);
  const hmtx = new Uint8Array(nG * 4), hdo = new DataView(hmtx.buffer);
  const advanceWidths = [];
  oldList.forEach((g, ng) => { w16(hdo, ng * 4, advOf(g)); hdo.setInt16(ng * 4 + 2, lsbOf(g), false); advanceWidths.push(advOf(g)); });

  const head = sf.head.slice();
  const hdOut = new DataView(head.buffer);
  hdOut.setUint32(8, 0, false); hdOut.setInt16(50, 1, false);
  const hhea = sf.hhea.slice(); new DataView(hhea.buffer).setUint16(34, nG, false);
  const maxp = sf.maxp.slice(); new DataView(maxp.buffer).setUint16(4, nG, false);

  const tabMap = new Map();
  if (sf.os2) tabMap.set('OS/2', sf.os2);
  tabMap.set('cmap', buildCmap4(cpGid));
  tabMap.set('glyf', glyf);
  tabMap.set('head', head);
  tabMap.set('hhea', hhea);
  tabMap.set('hmtx', hmtx);
  tabMap.set('loca', loca);
  tabMap.set('maxp', maxp);
  if (sf.name) tabMap.set('name', sf.name);
  if (sf.post) tabMap.set('post', sf.post);

  const tags = [...tabMap.keys()].sort();
  const nT = tags.length, p2 = Math.pow(2, Math.floor(Math.log(nT) / Math.LN2));
  const dir = new Uint8Array(12 + nT * 16), dd = new DataView(dir.buffer);
  dd.setUint32(0, sf.sfntVersion, false); dd.setUint16(4, nT, false); dd.setUint16(6, p2 * 16, false);
  dd.setUint16(8, Math.floor(Math.log(nT) / Math.LN2), false); dd.setUint16(10, nT * 16 - p2 * 16, false);
  const parts = [dir];
  let off = dir.length, headOff = 0;
  tags.forEach((tag, i) => {
    const data = tabMap.get(tag), r = 12 + i * 16;
    dir[r] = tag.charCodeAt(0); dir[r + 1] = tag.charCodeAt(1); dir[r + 2] = tag.charCodeAt(2); dir[r + 3] = tag.charCodeAt(3);
    dd.setUint32(r + 4, checksum(data), false); dd.setUint32(r + 8, off, false); dd.setUint32(r + 12, data.length, false);
    const pad = new Uint8Array(pad4(data.length)); pad.set(data);
    parts.push(pad);
    if (tag === 'head') headOff = off;
    off += pad.length;
  });
  const font = concatParts(parts);
  new DataView(font.buffer).setUint32(headOff + 8, (0xb1b0afba - checksum(font)) >>> 0, false);
  const gidToChar = [];
  for (const [cp, ng] of cpGid.entries()) gidToChar[ng] = cp;
  return { ttf: font, advanceWidths, unitsPerEm: sf.unitsPerEm, ascent: sf.ascent, descent: sf.descent, bbox: sf.bbox, gidToChar, codeToGid: cpGid, mapCp };
}

function createCodeMap(cmap) { return createCodePointMapper(cmap); }

