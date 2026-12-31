/**
 * 版本检查与更新安装的纯工具函数（不依赖框架与 IO）。
 */

/** 把字节数格式化为 KB / MB 可读字符串；空值或非正数返回空串。 */
export function formatBytes(bytes) {
  const n = Number(bytes)
  if (!Number.isFinite(n) || n <= 0) return ''
  if (n < 1024) return String(Math.round(n)) + ' B'
  const kb = n / 1024
  if (kb < 1024) return (kb >= 100 ? kb.toFixed(0) : kb.toFixed(1)) + ' KB'
  const mb = kb / 1024
  return (mb >= 100 ? mb.toFixed(0) : mb.toFixed(1)) + ' MB'
}

/** 计算 0..100 整数下载百分比；总字节未知时返回 null（界面显示已下载量而不伪造百分比）。 */
export function progressPercent(received, total) {
  const t = Number(total)
  if (!Number.isFinite(t) || t <= 0) return null
  const r = Math.max(0, Number(received) || 0)
  return Math.max(0, Math.min(100, Math.round((r / t) * 100)))
}

function parseVer(v) {
  const s = String(v ?? '').trim().replace(/^v/i, '').split('+')[0]
  const dash = s.indexOf('-')
  const core = (dash >= 0 ? s.slice(0, dash) : s).split('.').map((x) => {
    const n = Number.parseInt(x, 10)
    return Number.isFinite(n) && n >= 0 ? n : 0
  })
  while (core.length < 3) core.push(0)
  const pre = dash >= 0 ? s.slice(dash + 1).split('.') : []
  return { core: core.slice(0, 3), pre }
}

/** 进度条填充像素宽度：percent 为 null（总量未知）时返回 0，由文字提示已下载字节数。 */
export function progressFillPx(trackWidth, percent) {
  const w = Number(trackWidth)
  if (!Number.isFinite(w) || w <= 0 || percent === null || percent === undefined) return 0
  const p = Math.max(0, Math.min(100, Number(percent) || 0))
  return Math.round((w * p) / 100)
}

/** 下载中进度文字：有百分比带 MB 数，无总字节数时只报已下载量，不伪造百分比。 */
export function formatDownloadProgressLabel(p) {
  const v = p || {}
  const base = v.percent !== null && v.percent !== undefined ? '正在下载更新… ' + String(v.percent) + '%' : '正在下载更新…'
  if (v.totalText) return base + '（' + (v.receivedText || '0 B') + ' / ' + v.totalText + '）'
  if (v.receivedText) return base + '（已下载 ' + v.receivedText + '）'
  return base
}

/** 语义化版本比较：a<b 返回 -1，相等 0，a>b 返回 1（支持 v 前缀与 -beta.1 预发布号）。 */
export function compareVersions(a, b) {
  const pa = parseVer(a)
  const pb = parseVer(b)
  for (let i = 0; i < 3; i += 1) {
    if (pa.core[i] !== pb.core[i]) return pa.core[i] < pb.core[i] ? -1 : 1
  }
  if (pa.pre.length === 0 && pb.pre.length === 0) return 0
  if (pa.pre.length === 0) return 1
  if (pb.pre.length === 0) return -1
  const len = Math.max(pa.pre.length, pb.pre.length)
  for (let i = 0; i < len; i += 1) {
    const x = pa.pre[i]
    const y = pb.pre[i]
    if (x === undefined) return -1
    if (y === undefined) return 1
    if (x === y) continue
    const nx = /^\d+$/.test(x)
    const ny = /^\d+$/.test(y)
    if (nx && ny) return Number(x) < Number(y) ? -1 : 1
    if (nx !== ny) return nx ? -1 : 1
    return x < y ? -1 : 1
  }
  return 0
}

/** 判断抛出物是否为用户取消下载产生的 AbortError。 */
export function isAbortError(err) {
  if (!err || typeof err !== 'object') return false
  const e = err
  return e.name === 'AbortError' || e.code === 'ABORT_ERR' || e.code === 'ERR_ABORTED'
}

/** 把更新器原生错误码翻译成用户看得懂的中文指引；未知错误保留原始 message 便于排查。 */
export function describeUpdateError(err, phase = 'install') {
  const code = err && typeof err === 'object' ? String(err.code ?? '') : ''
  if (code === 'ERR_NSH_UPDATE_PERMISSION_REQUIRED') {
    return '系统安装权限未授予。请在系统设置中允许「安装未知来源的应用」后重试。'
  }
  if (code === 'ERR_NSH_UPDATE_NOT_DOWNLOADED') {
    return '更新包尚未下载完成，请先下载完成后再安装。'
  }
  if (code === 'ERR_FEATURE_UNAVAILABLE_ON_PLATFORM') {
    return '当前平台或运行方式不支持自动安装更新，请使用「前往下载」手动安装。'
  }
  if (code === 'ERR_ACCESS_DENIED' || code === 'EACCES') {
    return '没有写入安装目录的权限，请检查应用所在目录权限，或改用手动下载。'
  }
  const raw = err instanceof Error ? err.message : (err && typeof err === 'object' && typeof err.message === 'string' ? err.message : String(err ?? ''))
  const clean = String(raw ?? '').trim()
  if (clean !== '' && clean !== 'undefined' && clean !== '[object Object]') return clean
  return phase === 'download' ? '下载更新失败，请检查网络后重试。' : '安装更新失败，请稍后重试。'
}
