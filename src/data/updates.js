/**
 * 版本检查与更新安装的数据层：走 Native Shell 自带 nsh/updater。
 * - 检查：携带 zh-CN 语言参数，支持可选 channel / 自定义 feed url，只检查整包更新。
 * - 下载：支持进度回调（字节数与百分比）、AbortController 取消（取消后清理状态，NSH 侧删除未完成临时包）。
 * - 安装：只走整包安装并重启（installAndRestart，Android 等平台会拉起系统安装器）。
 * - 兜底：canInstall=false 或自动安装不可用时，通过 openUrl 打开官方下载地址供手动安装。
 */
import {
  checkForUpdate,
  downloadUpdate,
  installAndRestart,
  shellInfo,
} from 'nsh/updater'
import { openUrl } from 'nsh'
import { APP_VERSION } from './runtime.js'
import { formatBytes, progressPercent, isAbortError, describeUpdateError } from '../../domain/update-utils.js'

// 当前正在进行的下载句柄（同一时刻只允许一个下载，避免重复点击产生并发安装包写入）
let activeDownload = null

// 更新器后端：默认绑定 nsh/updater 原生实现；单元测试经 setUpdaterBackendForTests 注入可控替身
const defaultBackend = {
  checkForUpdate, downloadUpdate, installAndRestart, shellInfo, openUrl,
}
let backend = { ...defaultBackend }

export function setUpdaterBackendForTests(partial) {
  backend = { ...defaultBackend, ...(partial || {}) }
  activeDownload = null
}

export function resetUpdaterBackendForTests() {
  backend = { ...defaultBackend }
  activeDownload = null
}

function readShellInfoSafe() {
  try { return backend.shellInfo() } catch { return null }
}

function installedVersionFromShell(shell) {
  if (shell && typeof shell.version === 'string' && shell.version !== '') return shell.version
  return APP_VERSION
}

export function currentAppVersion() {
  return installedVersionFromShell(readShellInfoSafe())
}

function toProgressInfo(p) {
  const received = Math.max(0, Number(p && p.received) || 0)
  const totalRaw = p && p.total !== undefined && p.total !== null ? Number(p.total) : null
  const total = totalRaw !== null && Number.isFinite(totalRaw) && totalRaw > 0 ? totalRaw : null
  return {
    received,
    total,
    percent: progressPercent(received, total),
    receivedText: formatBytes(received),
    totalText: total !== null ? formatBytes(total) : '',
  }
}

export async function checkAppUpdate(options = {}) {
  const rawShell = readShellInfoSafe()
  const shell = await Promise.resolve(rawShell ?? {})
  const current = installedVersionFromShell(shell)
  const checkOpts = { locale: 'zh-CN' }
  if (typeof options.channel === 'string' && options.channel !== '') checkOpts.channel = options.channel
  else if (typeof options.url === 'string' && options.url !== '') checkOpts.url = options.url

  const update = await backend.checkForUpdate(checkOpts)
  const base = {
    current,
    currentBuild: shell && typeof shell.build === 'number' ? shell.build : null,
    nshRuntime: shell && typeof shell.nshVersion === 'string' ? shell.nshVersion : '',
    kind: 'none',
  }
  if (update !== null && update !== undefined) {
    return {
      ...base,
      latest: String(update.version ?? ''),
      newer: true,
      comparable: true,
      canInstall: update.canInstall === true,
      notes: typeof update.notes === 'string' ? update.notes : '',
      url: typeof update.url === 'string' ? update.url : '',
      shellOnly: update.shell === true,
    }
  }

  return { ...base, latest: null, newer: false, comparable: true, canInstall: false, notes: '', url: '', shellOnly: false }
}

export function isUpdateDownloading() {
  return activeDownload !== null
}

/** 取消当前正在进行的下载；无进行中任务时返回 false。 */
export function cancelAppUpdateDownload() {
  if (activeDownload === null) return { cancelled: false }
  activeDownload.cancelRequested = true
  try { activeDownload.controller.abort() } catch {}
  return { cancelled: true }
}

export async function downloadAppUpdate(options = {}) {
  if (activeDownload !== null) {
    return { ok: false, cancelled: false, error: '已有一个更新下载正在进行中，请先完成或取消当前下载。' }
  }
  const controller = new AbortController()
  const job = { controller, cancelRequested: false }
  activeDownload = job

  const onExternalAbort = () => {
    job.cancelRequested = true
    try { controller.abort() } catch {}
  }
  if (options.signal) {
    if (options.signal.aborted) onExternalAbort()
    else options.signal.addEventListener('abort', onExternalAbort, { once: true })
  }

  const onProgress = (p) => {
    if (job.cancelRequested) return
    if (typeof options.onProgress === 'function') {
      try { options.onProgress(toProgressInfo(p)) } catch {}
    }
  }

  try {
    await backend.downloadUpdate(onProgress, { signal: controller.signal })
    if (job.cancelRequested) return { ok: false, cancelled: true }
    return { ok: true, cancelled: false }
  } catch (err) {
    if (job.cancelRequested || controller.signal.aborted || isAbortError(err)) {
      return { ok: false, cancelled: true }
    }
    return { ok: false, cancelled: false, error: describeUpdateError(err, 'download'), code: err && err.code ? String(err.code) : '' }
  } finally {
    if (options.signal) {
      try { options.signal.removeEventListener('abort', onExternalAbort) } catch {}
    }
    if (activeDownload === job) activeDownload = null
  }
}

// 只保留整包重启安装一条轨道：即使调用方仍传 mode='quit' 或 kind='package' 也统一走 installAndRestart
export async function applyDownloadedAppUpdate(options = {}) {
  try {
    await backend.installAndRestart()
    // 桌面端成功安装会重启进程（Promise 不返回）；在 Android 打开系统安装器或测试替身 resolve 时会走到这里
    return { ok: true, mode: 'restart', readyOnQuit: false, installerOpened: true }
  } catch (err) {
    return {
      ok: false,
      cancelled: isAbortError(err),
      error: describeUpdateError(err, 'install'),
      code: err && err.code ? String(err.code) : '',
    }
  }
}

/** 兼容一次性入口：先下载（除非 skipDownload）再整包重启安装。 */
export async function installAppUpdate(options = {}) {
  if (options.skipDownload !== true) {
    const d = await downloadAppUpdate({ signal: options.signal, onProgress: options.onProgress })
    if (!d.ok) return d
  }
  return applyDownloadedAppUpdate({ mode: 'restart' })
}

/** 用系统默认浏览器打开官方下载页（canInstall=false 或自动安装失败时的手动兜底）。 */
export async function openAppUpdatePage(url) {
  const u = String(url ?? '').trim()
  if (u === '' || !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(u)) {
    return { ok: false, error: '更新源没有提供有效的下载链接。' }
  }
  try {
    const res = await backend.openUrl(u)
    if (res && res.opened === false) return { ok: false, error: '系统没有找到可打开该链接的应用，请手动复制链接访问。' }
    return { ok: true, url: u }
  } catch (err) {
    return { ok: false, error: describeUpdateError(err, 'open'), code: err && err.code ? String(err.code) : '' }
  }
}
