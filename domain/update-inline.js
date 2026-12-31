/**
 * 侧栏行内更新子按钮模型（纯函数，不依赖框架）：
 * 点击「检查更新」查到新版本后在按钮同一行出现的子按钮文案与状态映射。
 */
export function inlineUpdateRowModel(input) {
  const st = String(input?.status ?? 'idle')
  const info = input?.info ?? null
  const pct = input?.percent
  const ver = String(info?.latest ?? '').replace(/^v/i, '')
  if (st === 'available' && info) {
    // 单轨整包更新：不可自动安装时一律手动下载，不再按代码包豁免
    const manual = info.canInstall !== true
    return {
      visible: true,
      label: manual ? 'v' + ver + ' 下载' : 'v' + ver + ' 安装',
      accessibilityLabel: manual ? '发现新版本 v' + ver + '，前往下载页手动安装' : '发现新版本 v' + ver + '，点击安装并显示进度',
      progressPercent: null,
      mode: manual ? 'manual' : 'install',
    }
  }
  if (st === 'downloading') {
    const hasPct = typeof pct === 'number' && Number.isFinite(pct)
    const p = hasPct ? Math.max(0, Math.min(100, Math.round(pct))) : null
    return {
      visible: true,
      label: p !== null ? '安装 ' + p + '%' : '安装中…',
      accessibilityLabel: p !== null ? '正在下载安装更新，当前 ' + p + '%' : '正在下载安装更新',
      progressPercent: p,
      mode: 'progress',
    }
  }
  if (st === 'ready') {
    return {
      visible: true,
      label: 'v' + ver + ' 重启',
      accessibilityLabel: '更新 v' + ver + ' 已下载，点击重启完成安装',
      progressPercent: null,
      mode: 'ready',
    }
  }
  if (st === 'installing') {
    return { visible: true, label: '正在安装…', accessibilityLabel: '正在安装并重启应用', progressPercent: null, mode: 'installing' }
  }
  return { visible: false, label: '', accessibilityLabel: '', progressPercent: null, mode: 'hidden' }
}
