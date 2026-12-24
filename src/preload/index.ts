import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  CreateTaskInput,
  ElectronApi,
  UpdateState,
  UpdateTaskInput
} from '../shared/types'

// Custom APIs for renderer
const api: ElectronApi = {
  getTaskInstances: (startDate: string, endDate: string, tagIds?: string[]) =>
    ipcRenderer.invoke('task:listRange', startDate, endDate, tagIds),

  getTodayTasks: (tagIds?: string[]) =>
    ipcRenderer.invoke('task:getTodayTasks', tagIds),

  getTagTasks: (tagId: string) =>
    ipcRenderer.invoke('task:getTagTasks', tagId),

  createTask: (input: CreateTaskInput) =>
    ipcRenderer.invoke('task:create', input),

  updateTask: (taskId: string, input: UpdateTaskInput) =>
    ipcRenderer.invoke('task:update', taskId, input),

  completeTask: (taskId: string, occurrenceDate: string) =>
    ipcRenderer.invoke('task:complete', taskId, occurrenceDate),

  undoCompleteTask: (taskId: string, occurrenceDate: string) =>
    ipcRenderer.invoke('task:undoComplete', taskId, occurrenceDate),

  deleteTask: (taskId: string) =>
    ipcRenderer.invoke('task:delete', taskId),

  listTags: () =>
    ipcRenderer.invoke('tag:list'),

  createTag: (name: string, color: string) =>
    ipcRenderer.invoke('tag:create', name, color),

  updateTag: (id: string, name: string, color: string) =>
    ipcRenderer.invoke('tag:update', id, name, color),

  deleteTag: (id: string) =>
    ipcRenderer.invoke('tag:delete', id),

  getActivitySummary: () =>
    ipcRenderer.invoke('activity:getSummary'),

  onInAppNotification: (callback: (payload: { title: string; deadline: string; sound?: string | null }) => void) => {
    const handler = (_: Electron.IpcRendererEvent, data: { title: string; deadline: string; sound?: string | null }): void => {
      callback(data)
    }
    ipcRenderer.on('in-app-notification', handler)
    return () => {
      ipcRenderer.removeListener('in-app-notification', handler)
    }
  },

  getAppVersion: () => ipcRenderer.invoke('app:getVersion'),

  getUpdateState: () => ipcRenderer.invoke('updater:getState'),

  checkForUpdates: () => ipcRenderer.invoke('updater:check'),

  downloadUpdate: () => ipcRenderer.invoke('updater:download'),

  quitAndInstallUpdate: () => ipcRenderer.invoke('updater:install'),

  openReleasesPage: () => ipcRenderer.invoke('updater:openReleases'),

  openExternalUrl: (url: string) => ipcRenderer.invoke('app:openExternal', url),

  onUpdateStatusChange: (callback: (state: UpdateState) => void) => {
    const handler = (_: Electron.IpcRendererEvent, state: UpdateState): void => {
      callback(state)
    }
    ipcRenderer.on('updater:status-changed', handler)
    return () => {
      ipcRenderer.removeListener('updater:status-changed', handler)
    }
  },

  onOpenUpdateModal: (callback: () => void) => {
    const handler = (): void => {
      callback()
    }
    ipcRenderer.on('updater:open-modal', handler)
    return () => {
      ipcRenderer.removeListener('updater:open-modal', handler)
    }
  }
}

// Use `contextBridge` APIs to expose Electron APIs to renderer
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
