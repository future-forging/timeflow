import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  CreateTaskInput,
  ElectronApi,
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
