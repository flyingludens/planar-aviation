/**
 * Check and install updates through Native Shell's own updater.
 *
 * The old Electron/DSH host checked the plugin's npm beta tag and handed installation to its
 * updater. A native app has no npm plugin to ask: `checkForUpdate` reads the feed declared in
 * `nsh.json`, and `downloadUpdate` + `installAndRestart` install a signed build.
 */
import { checkForUpdate, downloadUpdate, installAndRestart, shellInfo } from 'nsh/updater'
import { APP_VERSION } from './runtime.js'

function installedVersion() {
  try {
    const shell = shellInfo()
    return typeof shell?.version === 'string' && shell.version !== '' ? shell.version : APP_VERSION
  } catch {
    return APP_VERSION
  }
}

export async function checkAppUpdate() {
  const current = installedVersion()
  const update = await checkForUpdate()
  if (update === null) {
    return { current, latest: null, newer: false, comparable: true, canInstall: false, notes: '' }
  }
  return {
    current,
    latest: update.version,
    newer: true,
    comparable: true,
    canInstall: update.canInstall === true,
    notes: typeof update.notes === 'string' ? update.notes : '',
  }
}

export async function installAppUpdate() {
  await downloadUpdate()
  await installAndRestart()
  return { ok: true }
}
