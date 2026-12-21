import { app, shell, BrowserWindow, nativeImage, Menu } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { initDatabase, closeDatabase } from './database'
import { registerIpcHandlers } from './ipc'
import { startReminderScheduler, stopReminderScheduler } from './reminderService'
import {
  checkForUpdates,
  initAutoUpdater,
  requestOpenUpdateModal,
  stopAutoUpdater
} from './updaterService'

// Set app name globally before ready
app.name = '时序'

function setupApplicationMenu(): void {
  const isMac = process.platform === 'darwin'
  const appSubmenu: Electron.MenuItemConstructorOptions[] = [
    { role: 'about', label: '关于 时序' },
    {
      label: '检查更新...',
      click: () => {
        requestOpenUpdateModal()
        void checkForUpdates(false)
      }
    },
    { type: 'separator' },
    { role: 'services', label: '服务' },
    { type: 'separator' },
    { role: 'hide', label: '隐藏 时序' },
    { role: 'hideOthers', label: '隐藏其他' },
    { role: 'unhide', label: '显示全部' },
    { type: 'separator' },
    { role: 'quit', label: '退出 时序' }
  ]

  const editSubmenu: Electron.MenuItemConstructorOptions[] = [
    { role: 'undo', label: '撤销' },
    { role: 'redo', label: '重做' },
    { type: 'separator' },
    { role: 'cut', label: '剪切' },
    { role: 'copy', label: '复制' },
    { role: 'paste', label: '粘贴' },
    { role: 'selectAll', label: '全选' }
  ]

  const viewSubmenu: Electron.MenuItemConstructorOptions[] = [
    { role: 'reload', label: '重新加载' },
    { role: 'forceReload', label: '强制重新加载' },
    { role: 'toggleDevTools', label: '切换开发者工具' },
    { type: 'separator' },
    { role: 'resetZoom', label: '实际大小' },
    { role: 'zoomIn', label: '放大' },
    { role: 'zoomOut', label: '缩小' },
    { type: 'separator' },
    { role: 'togglefullscreen', label: '全屏' }
  ]

  const windowSubmenu: Electron.MenuItemConstructorOptions[] = [
    { role: 'minimize', label: '最小化' },
    { role: 'zoom', label: '缩放' },
    ...(isMac
      ? [
          { type: 'separator' as const },
          { role: 'front' as const, label: '前置全部窗口' },
          { type: 'separator' as const },
          { role: 'window' as const, label: '窗口' }
        ]
      : [{ role: 'close' as const, label: '关闭' }])
  ]

  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac ? [{ label: '时序', submenu: appSubmenu }] : []),
    { label: '编辑', submenu: editSubmenu },
    { label: '视图', submenu: viewSubmenu },
    { label: '窗口', submenu: windowSubmenu }
  ]

  const menu = Menu.buildFromTemplate(template)
  Menu.setApplicationMenu(menu)
}

function createWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    title: '时序',
    width: 1100,
    height: 780,
    minWidth: 900,
    minHeight: 620,
    show: false,
    autoHideMenuBar: true,
    titleBarStyle: 'hiddenInset', // clean macOS window style
    trafficLightPosition: { x: 16, y: 16 },
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer based on electron-vite cli
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}

app.whenReady().then(() => {
  app.setName('时序')
  electronApp.setAppUserModelId('com.timeflow.app')

  // Set up macOS and system menu
  setupApplicationMenu()

  // Set macOS Dock icon in development or runtime
  if (process.platform === 'darwin') {
    app.setAboutPanelOptions({
      applicationName: '时序',
      applicationVersion: app.getVersion(),
      copyright: 'Copyright © 2026 大连未来筑造科技有限公司'
    })

    if (app.dock) {
      try {
        const dockIcon = nativeImage.createFromPath(icon)
        if (!dockIcon.isEmpty()) {
          app.dock.setIcon(dockIcon)
        } else {
          app.dock.setIcon(icon)
        }
      } catch (err) {
        console.warn('Failed to set dock icon:', err)
      }
    }
  }

  // Initialize SQLite database
  initDatabase()

  // Register all IPC handlers
  registerIpcHandlers()

  // Start reminder scheduler
  startReminderScheduler()

  // Initialize auto-updater
  initAutoUpdater()

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  createWindow()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  stopAutoUpdater()
  stopReminderScheduler()
  closeDatabase()
})
