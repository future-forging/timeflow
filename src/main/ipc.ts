import { app, ipcMain, shell } from 'electron'
import {
  createTask,
  updateTask,
  completeTask,
  undoCompleteTask,
  deleteTask,
  getTaskInstances,
  getTodayTasks,
  getTagTasks
} from './taskService'
import { listTags, createTag, updateTag, deleteTag } from './tagService'
import { getActivitySummary } from './activityService'
import { checkReminders } from './reminderService'
import {
  checkForUpdates,
  downloadUpdate,
  getUpdateState,
  openReleasesPage,
  quitAndInstallUpdate
} from './updaterService'
import type { CreateTaskInput, UpdateTaskInput } from '../shared/types'

export function registerIpcHandlers(): void {
  // Tasks
  ipcMain.handle('task:listRange', async (_, startDate: string, endDate: string, tagIds?: string[]) => {
    return getTaskInstances(startDate, endDate, tagIds)
  })

  ipcMain.handle('task:getTodayTasks', async (_, tagIds?: string[]) => {
    return getTodayTasks(tagIds)
  })

  ipcMain.handle('task:getTagTasks', async (_, tagId: string) => {
    return getTagTasks(tagId)
  })

  ipcMain.handle('task:create', async (_, input: CreateTaskInput) => {
    const res = createTask(input)
    checkReminders()
    return res
  })

  ipcMain.handle('task:update', async (_, taskId: string, input: UpdateTaskInput) => {
    const res = updateTask(taskId, input)
    checkReminders()
    return res
  })

  ipcMain.handle('task:complete', async (_, taskId: string, occurrenceDate: string) => {
    return completeTask(taskId, occurrenceDate)
  })

  ipcMain.handle('task:undoComplete', async (_, taskId: string, occurrenceDate: string) => {
    return undoCompleteTask(taskId, occurrenceDate)
  })

  ipcMain.handle('task:delete', async (_, taskId: string) => {
    return deleteTask(taskId)
  })

  // Tags
  ipcMain.handle('tag:list', async () => {
    return listTags()
  })

  ipcMain.handle('tag:create', async (_, name: string, color: string) => {
    return createTag(name, color)
  })

  ipcMain.handle('tag:update', async (_, id: string, name: string, color: string) => {
    return updateTag(id, name, color)
  })

  ipcMain.handle('tag:delete', async (_, id: string) => {
    return deleteTag(id)
  })

  // Footprint / Activity
  ipcMain.handle('activity:getSummary', async () => {
    return getActivitySummary()
  })

  // Reminder trigger
  ipcMain.handle('reminder:refresh', async () => {
    checkReminders()
    return true
  })

  // App info & Auto-updater
  ipcMain.handle('app:getVersion', async () => {
    return app.getVersion()
  })

  ipcMain.handle('updater:getState', async () => {
    return getUpdateState()
  })

  ipcMain.handle('updater:check', async () => {
    return checkForUpdates(false)
  })

  ipcMain.handle('updater:download', async () => {
    return downloadUpdate()
  })

  ipcMain.handle('updater:install', async () => {
    quitAndInstallUpdate()
  })

  ipcMain.handle('updater:openReleases', async () => {
    await openReleasesPage()
  })

  ipcMain.handle('app:openExternal', async (_, url: string) => {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:') {
      throw new Error('Only HTTPS URLs are allowed')
    }
    await shell.openExternal(parsed.toString())
  })
}
