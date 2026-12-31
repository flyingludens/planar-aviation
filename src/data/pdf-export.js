/**
 * PDF 导出数据层：读取系统中文 TrueType 字体，用纯 JS 子集器与 PDF 组装器生成矢量 PDF 并原子写盘。
 */
import { isAbsolute, join, basename } from 'path'
import { homedir } from 'os'
import { pathExists, readBytesFile, writeFileAtomic } from './io.js'
import { buildPdfFromMarkdown } from '../../domain/pdf-export.js'

const CJK_FONT_CANDIDATES = [
  '/System/Library/Fonts/STHeiti Light.ttc',
  '/System/Library/Fonts/STHeiti Medium.ttc',
  '/System/Library/Fonts/PingFang.ttc',
  '/System/Library/Fonts/Hiragino Sans GB.ttc',
  '/System/Library/Fonts/Supplemental/Songti.ttc',
]

export function pdfFileNameOf(name) {
  const raw = String(name ?? '').trim()
  const stem = raw.replace(/\.(md|markdown|pdf|txt)$/i, '')
  return `${stem === '' ? 'manuscript' : stem}.pdf`
}

async function loadCjkFontBytes() {
  for (const path of CJK_FONT_CANDIDATES) {
    const buf = await readBytesFile(path)
    if (buf !== undefined && buf !== null && buf.byteLength > 0) {
      return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
    }
  }
  throw new Error('找不到可用的系统中文字体，无法生成 PDF。')
}

export async function exportPdf({ dir, name, text }) {
  const raw = String(dir ?? '').trim()
  const target = raw === '' ? homedir() : raw
  if (!isAbsolute(target)) throw new Error('导出位置要写绝对路径。')
  const cleanName = pdfFileNameOf(name)
  if (cleanName === '.' || cleanName === '..' || basename(cleanName) !== cleanName) throw new Error('文件名不能带路径。')
  if (typeof text !== 'string') throw new Error('没有要写的内容。')
  if (!await pathExists(target)) throw new Error('导出位置不存在。')
  const fontBytes = await loadCjkFontBytes()
  const pdfBytes = buildPdfFromMarkdown(text, fontBytes)
  const full = join(target, cleanName)
  try {
    await writeFileAtomic(full, pdfBytes)
  } catch (failure) {
    throw new Error(`写不了这个文件：${String(failure?.message ?? failure)}`)
  }
  return { path: full, fileName: cleanName }
}