/**
 * 原版图标矢量路径（对应原版 src/client/shared/icons.js 与 outline.js 的 st-caret）。
 * 全部以 16×16 viewBox、1.5 描边画成 data URI，交给 nsh 原生 <Image> 显示，不依赖外部资源文件。
 */

export function glyphUri(inner: string, color = "#f2f2f3", stroke = 1.6): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
export const GLYPH_RAIL = `<path d="M4 12h16"/><path d="M4 18h16"/><path d="M4 6h16"/>`;
export const GLYPH_BOARD = `<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>`;
export const GLYPH_NOTES_LINE = `<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>`;
export const GLYPH_NOTES = `<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>`;
export const GLYPH_MODEL = `<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>`;
export const GLYPH_SETTINGS = `<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>`;
export const GLYPH_SHELF = `<path d="m16 6 4 14"/><path d="M12 6v14"/><path d="M8 8v12"/><path d="M4 4v16"/>`;
export const GLYPH_FOLDER = `<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>`;
export const GLYPH_START = `<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>`;
export const GLYPH_SAVE = `<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/>`;
// 另存为：Lucide save-all（双软盘叠放，官方原始路径，与单软盘保存同族但可区分）
export const GLYPH_SAVE_AS = `<path d="M10 2v3a1 1 0 0 0 1 1h5"/><path d="M18 18v-6a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6"/><path d="M18 22H4a2 2 0 0 1-2-2V6"/><path d="M8 18a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9.172a2 2 0 0 1 1.414.586l2.828 2.828A2 2 0 0 1 22 6.828V16a2 2 0 0 1-2.01 2z"/>`;
export const GLYPH_EXPORT = `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>`;
export const GLYPH_UPDATE = `<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>`;
export const GLYPH_INFO = `<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>`;
export const GLYPH_CONTEXT = `<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>`;
export const GLYPH_RENAME = `<path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/>`;
export const GLYPH_TRASH = `<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>`;
export const GLYPH_SEARCH = `<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>`;
export const GLYPH_ARROW_UP = `<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>`;
export const GLYPH_ARROW_DOWN = `<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>`;
export const GLYPH_CLOSE = `<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`;
export const GLYPH_HISTORY = `<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>`;
export const GLYPH_PANEL_RIGHT = `<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/>`;
export const GLYPH_PANEL_LEFT = `<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>`;
export const GLYPH_ALIGN_LEFT = `<path d="M15 12H3"/><path d="M17 18H3"/><path d="M21 6H3"/>`;
export const GLYPH_ALIGN_CENTER = `<path d="M17 12H7"/><path d="M19 18H5"/><path d="M21 6H3"/>`;
export const GLYPH_ALIGN_RIGHT = `<path d="M21 12H9"/><path d="M21 18H7"/><path d="M21 6H3"/>`;
export const GLYPH_ALIGN_JUSTIFY = `<path d="M3 12h18"/><path d="M3 18h18"/><path d="M3 6h18"/>`;
/** 文字大小图标：纯矢量 A 字（24×24 画布居中，字号档位越大 A 的高度越大；glyphUri 统一给描边色与线宽）。 */
export function fontGlyphHeightForSize(size: number): number {
  if (size <= 14) return 10;
  if (size <= 16) return 12.5;
  if (size <= 18) return 15;
  return 17.5;
}
export function fontSizeGlyphInner(size: number): string {
  const h = fontGlyphHeightForSize(size);
  const w = h * 0.42;
  const yT = Math.round((12 - h / 2) * 100) / 100;
  const yB = Math.round((12 + h / 2) * 100) / 100;
  const xL = Math.round((12 - w) * 100) / 100;
  const xR = Math.round((12 + w) * 100) / 100;
  const yC = Math.round((12 + h * 0.14) * 100) / 100;
  const cw = Math.round((w * 0.64) * 100) / 100;
  return '<path d="M' + xL + ' ' + yB + 'L12 ' + yT + 'L' + xR + ' ' + yB + 'M' + (12 - cw) + ' ' + yC + 'L' + (12 + cw) + ' ' + yC + '"/>';
}
export const GLYPH_FONT_SM = fontSizeGlyphInner(14);
export const GLYPH_FONT_MD = fontSizeGlyphInner(16);
export const GLYPH_FONT_LG = fontSizeGlyphInner(18);
export const GLYPH_FONT_XL = fontSizeGlyphInner(20);

/** 段落间距图标：三条横线 + 左侧上下箭头，线间距随紧(5) / 标准(7) / 松(9) 依次拉开。 */
export function spacingLineYs(kind: 'tight' | 'standard' | 'loose'): [number, number, number] {
  if (kind === 'tight') return [7, 12, 17];
  if (kind === 'loose') return [3, 12, 21];
  return [5, 12, 19];
}
export function spacingGlyphInner(kind: 'tight' | 'standard' | 'loose'): string {
  const ys = spacingLineYs(kind);
  const yT = ys[0];
  const yB = ys[2];
  const lines = ys.map((y) => 'M8 ' + y + 'H21').join('');
  const arrow = 'M3.2 ' + yT + 'V' + yB + 'M1.5 ' + (yT + 1.6) + 'L3.2 ' + yT + 'L4.9 ' + (yT + 1.6) + 'M1.5 ' + (yB - 1.6) + 'L3.2 ' + yB + 'L4.9 ' + (yB - 1.6);
  return '<path d="' + lines + arrow + '"/>';
}
export const GLYPH_SPACING_TIGHT = spacingGlyphInner('tight');
export const GLYPH_SPACING_STANDARD = spacingGlyphInner('standard');
export const GLYPH_SPACING_LOOSE = spacingGlyphInner('loose');
export const GLYPH_PLUS = `<path d="M5 12h14"/><path d="M12 5v14"/>`;
export const GLYPH_LAYERS = `<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>`;
export const GLYPH_CHEVRON_DOWN = `<path d="m6 9 6 6 6-6"/>`;
export const GLYPH_CHEVRON_RIGHT = `<path d="m9 18 6-6-6-6"/>`;
export const GLYPH_LAYOUT = `<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>`;
export const GLYPH_KEYBOARD = `<path d="M10 8h.01"/><path d="M12 12h.01"/><path d="M14 8h.01"/><path d="M16 12h.01"/><path d="M18 8h.01"/><path d="M6 8h.01"/><path d="M7 16h10"/><path d="M8 12h.01"/><rect width="20" height="16" x="2" y="4" rx="2"/>`;
export const GLYPH_IMAGE = `<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>`;
export const GLYPH_CUBE = `<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/>`;
export const GLYPH_BACK_ICON = `<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>`;
export const GLYPH_CHECK = `<path d="M20 6 9 17l-5-5"/>`;
