import { Notification, BrowserWindow } from 'electron'
import dayjs from 'dayjs'
import { getDatabase } from './database'
import { getTaskInstances } from './taskService'
import type { TaskOccurrenceRecord } from '../shared/types'

let reminderTimer: NodeJS.Timeout | null = null

export function checkReminders(): void {
  try {
    const db = getDatabase()
    const now = dayjs()
    const today = now.format('YYYY-MM-DD')

    // Check today's instances
    const instances = getTaskInstances(today, today)

    // Query reminded status
    const taskIds = instances.map((i) => i.taskId)
    const remindedMap = new Map<string, boolean>()

    if (taskIds.length > 0) {
      const placeholders = taskIds.map(() => '?').join(',')
      const rows = db
        .prepare(`SELECT task_id, occurrence_date, reminded_at_utc, status FROM task_occurrences WHERE occurrence_date = ? AND task_id IN (${placeholders})`)
        .all(today, ...taskIds) as unknown as TaskOccurrenceRecord[]
      for (const r of rows) {
        if (r.reminded_at_utc || r.status === 'completed' || r.status === 'skipped') {
          remindedMap.set(`${r.task_id}_${r.occurrence_date}`, true)
        }
      }
    }

    for (const inst of instances) {
      if (!inst.reminderEnabled || !inst.deadlineTime) {
        continue
      }

      const occKey = `${inst.taskId}_${inst.occurrenceDate}`
      if (remindedMap.get(occKey)) {
        continue
      }

      // Calculate target trigger time
      const advance = inst.remindBeforeMinutes || 0
      const targetDate = inst.deadlineDate || inst.occurrenceDate
      const deadlineDateTime = dayjs(`${targetDate} ${inst.deadlineTime}`)
      const triggerTime = deadlineDateTime.subtract(advance, 'minute')

      // Check if it's time to remind: triggered within the past 60 minutes
      if (now.isAfter(triggerTime) && now.diff(triggerTime, 'minute') <= 60) {
        // Send system notification
        sendNotification(inst.title, inst.deadline || inst.deadlineTime, inst.reminderSound)

        // Mark reminded in SQLite
        const nowUtc = new Date().toISOString()
        const stmt = db.prepare(`
          INSERT INTO task_occurrences (
            task_id, occurrence_date, status, reminded_at_utc, updated_at_utc
          ) VALUES (?, ?, 'pending', ?, ?)
          ON CONFLICT(task_id, occurrence_date) DO UPDATE SET
            reminded_at_utc = excluded.reminded_at_utc,
            updated_at_utc = excluded.updated_at_utc
        `)
        stmt.run(inst.taskId, inst.occurrenceDate, nowUtc, nowUtc)
        remindedMap.set(occKey, true)
      }
    }
  } catch (error) {
    console.error('Failed to check reminders:', error)
  }
}

export function sendNotification(title: string, deadline: string, sound?: string | null): void {
  const bodyText = `任务截止时间: ${deadline}`

  // 1. Try native Electron Notification
  try {
    if (Notification.isSupported()) {
      const notif = new Notification({
        title: `时序: ${title}`,
        body: bodyText,
        silent: sound === 'silent'
      })
      notif.show()
    }
  } catch (err) {
    console.warn('Native notification failed:', err)
  }

  // 2. Fallback to in-app notification via webContents IPC
  try {
    const windows = BrowserWindow.getAllWindows()
    for (const win of windows) {
      win.webContents.send('in-app-notification', { title, deadline, sound })
    }
  } catch (err) {
    console.warn('In-app notification send failed:', err)
  }
}

export function startReminderScheduler(intervalMs = 10000): void {
  if (reminderTimer) {
    clearInterval(reminderTimer)
  }
  // Run an immediate check on startup
  checkReminders()
  reminderTimer = setInterval(checkReminders, intervalMs)
}

export function stopReminderScheduler(): void {
  if (reminderTimer) {
    clearInterval(reminderTimer)
    reminderTimer = null
  }
}
