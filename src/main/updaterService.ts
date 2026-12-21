import { app, BrowserWindow, shell } from 'electron'
import { autoUpdater, type ProgressInfo, type UpdateInfo } from 'electron-updater'
import type { UpdateState } from '../shared/types'

const RELEASES_URL = 'https://github.com/future-forging/timeflow/releases/latest'

let initialized = false
let isSilentCheck = false
let startupTimer: NodeJS.Timeout | null = null

let currentState: UpdateState = {
  phase: 'idle',
  currentVersion: app.getVersion(),
  canAutoUpdate: app.isPackaged
}

function normalizeReleaseNotes(releaseNotes: UpdateInfo['releaseNotes']): string | undefined {
  if (!releaseNotes) return undefined
  let raw = ''
  if (typeof releaseNotes === 'string') {
    raw = releaseNotes
  } else if (Array.isArray(releaseNotes)) {
    raw = releaseNotes
      .map((item) => item?.note || '')
      .filter(Boolean)
      .join('\n\n')
  }

  const cleaned = raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  return cleaned || undefined
}

function broadcastState(): void {
  const snapshot = { ...currentState }
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send('updater:status-changed', snapshot)
    }
  }
}

function setState(patch: Partial<UpdateState>): UpdateState {
  currentState = {
    ...currentState,
    currentVersion: app.getVersion(),
    canAutoUpdate: app.isPackaged,
    ...patch
  }
  broadcastState()
  return { ...currentState }
}

function isMacSignatureValidationError(message: string): boolean {
  const lower = message.toLowerCase()
  return (
    lower.includes('code signature') ||
    lower.includes('did not pass validation') ||
    lower.includes('err_updater_invalid_signature') ||
    lower.includes('codesign')
  )
}

export function initAutoUpdater(): void {
  if (initialized) return
  initialized = true

  currentState = {
    phase: 'idle',
    currentVersion: app.getVersion(),
    canAutoUpdate: app.isPackaged
  }

  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.allowPrerelease = false

  autoUpdater.on('checking-for-update', () => {
    if (!isSilentCheck) {
      setState({
        phase: 'checking',
        errorMessage: undefined,
        isSignatureError: false
      })
    }
  })

  autoUpdater.on('update-available', (info: UpdateInfo) => {
    isSilentCheck = false
    setState({
      phase: 'available',
      latestVersion: info.version,
      releaseNotes: normalizeReleaseNotes(info.releaseNotes),
      releaseDate: info.releaseDate,
      progress: undefined,
      bytesPerSecond: undefined,
      transferred: undefined,
      total: undefined,
      errorMessage: undefined,
      isSignatureError: false
    })
  })

  autoUpdater.on('update-not-available', (info: UpdateInfo) => {
    const wasSilent = isSilentCheck
    isSilentCheck = false
    if (wasSilent) {
      setState({
        phase: 'idle',
        latestVersion: info?.version || app.getVersion(),
        errorMessage: undefined
      })
    } else {
      setState({
        phase: 'not-available',
        latestVersion: info?.version || app.getVersion(),
        errorMessage: undefined
      })
    }
  })

  autoUpdater.on('download-progress', (progress: ProgressInfo) => {
    setState({
      phase: 'downloading',
      progress: Math.min(100, Math.max(0, Math.round(progress.percent))),
      bytesPerSecond: progress.bytesPerSecond,
      transferred: progress.transferred,
      total: progress.total,
      errorMessage: undefined
    })
  })

  autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
    setState({
      phase: 'downloaded',
      latestVersion: info.version,
      releaseNotes: normalizeReleaseNotes(info.releaseNotes) || currentState.releaseNotes,
      releaseDate: info.releaseDate || currentState.releaseDate,
      progress: 100,
      errorMessage: undefined
    })
  })

  autoUpdater.on('error', (err: Error) => {
    const wasSilent = isSilentCheck
    isSilentCheck = false
    const rawMsg = err?.message || '检查更新失败，请稍后重试'

    if (wasSilent) {
      console.warn('[Updater] Silent update check failed:', rawMsg)
      setState({ phase: 'idle', errorMessage: undefined })
      return
    }

    const signatureError = process.platform === 'darwin' && isMacSignatureValidationError(rawMsg)
    setState({
      phase: 'error',
      isSignatureError: signatureError,
      errorMessage: signatureError
        ? '当前版本尚未启用 macOS 代码签名，无法在应用内直接覆盖安装，请前往发布页下载最新安装包。'
        : rawMsg
    })
  })

  // Delay silent background check on startup so app launch stays instant
  if (app.isPackaged) {
    startupTimer = setTimeout(() => {
      void checkForUpdates(true)
    }, 6000)
  }
}

export function stopAutoUpdater(): void {
  if (startupTimer) {
    clearTimeout(startupTimer)
    startupTimer = null
  }
}

export function getUpdateState(): UpdateState {
  return {
    ...currentState,
    currentVersion: app.getVersion(),
    canAutoUpdate: app.isPackaged
  }
}

export async function checkForUpdates(silent = false): Promise<UpdateState> {
  if (!app.isPackaged) {
    if (silent) return getUpdateState()
    return setState({
      phase: 'not-available',
      latestVersion: app.getVersion(),
      errorMessage: undefined
    })
  }

  if (currentState.phase === 'downloading' || currentState.phase === 'downloaded') {
    return getUpdateState()
  }

  isSilentCheck = silent
  if (!silent) {
    setState({
      phase: 'checking',
      errorMessage: undefined,
      isSignatureError: false
    })
  }

  try {
    await autoUpdater.checkForUpdates()
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err)
    if (silent) {
      isSilentCheck = false
      console.warn('[Updater] Silent check exception:', rawMsg)
      setState({ phase: 'idle', errorMessage: undefined })
    } else {
      isSilentCheck = false
      const signatureError = process.platform === 'darwin' && isMacSignatureValidationError(rawMsg)
      setState({
        phase: 'error',
        isSignatureError: signatureError,
        errorMessage: signatureError
          ? '当前版本尚未启用 macOS 代码签名，无法在应用内直接覆盖安装，请前往发布页下载最新安装包。'
          : rawMsg
      })
    }
  }

  return getUpdateState()
}

export async function downloadUpdate(): Promise<boolean> {
  if (!app.isPackaged) return false
  if (currentState.phase !== 'available' && currentState.phase !== 'error') {
    return false
  }

  setState({
    phase: 'downloading',
    progress: 0,
    errorMessage: undefined,
    isSignatureError: false
  })

  try {
    await autoUpdater.downloadUpdate()
    return true
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err)
    const signatureError = process.platform === 'darwin' && isMacSignatureValidationError(rawMsg)
    setState({
      phase: 'error',
      isSignatureError: signatureError,
      errorMessage: signatureError
        ? '当前版本尚未启用 macOS 代码签名，无法在应用内直接覆盖安装，请前往发布页下载最新安装包。'
        : rawMsg
    })
    return false
  }
}

export function quitAndInstallUpdate(): void {
  if (!app.isPackaged) return
  autoUpdater.quitAndInstall(false, true)
}

export async function openReleasesPage(): Promise<void> {
  await shell.openExternal(RELEASES_URL)
}

export function requestOpenUpdateModal(): void {
  const windows = BrowserWindow.getAllWindows()
  for (const win of windows) {
    if (!win.isDestroyed()) {
      if (win.isMinimized()) win.restore()
      win.focus()
      win.webContents.send('updater:open-modal')
    }
  }
}
