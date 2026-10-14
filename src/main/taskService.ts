import crypto from 'node:crypto'
import dayjs from 'dayjs'
import { getDatabase } from './database'
import { getOccurrencesForTask } from './recurrenceService'
import type {
  CreateTaskInput,
  Priority,
  RepeatEndType,
  RepeatType,
  TaskInstance,
  TaskOccurrenceRecord,
  TaskRecord,
  TodayTasksResult,
  TagTasksResult,
  UpdateTaskInput,
  WeekdayCode
} from '../shared/types'

function getNowUtc(): string {
  return new Date().toISOString()
}

function getTodayLocalDate(): string {
  return dayjs().format('YYYY-MM-DD')
}

function getCurrentLocalTime(): string {
  return dayjs().format('HH:mm')
}

// Helper to check if an instance is overdue
export function isInstanceOverdue(
  status: string,
  deadlineDate: string | null,
  deadlineTime: string | null,
  currentDate: string = getTodayLocalDate(),
  currentTime: string = getCurrentLocalTime()
): boolean {
  if (status === 'completed' || status === 'skipped') {
    return false
  }
  if (!deadlineDate) {
    return false
  }
  if (deadlineDate < currentDate) {
    return true
  }
  if (deadlineDate === currentDate) {
    if (deadlineTime && currentTime > deadlineTime) {
      return true
    }
  }
  return false
}

export function createTask(input: CreateTaskInput): TaskRecord {
  const db = getDatabase()
  const id = crypto.randomUUID()
  const nowUtc = getNowUtc()

  const title = input.title.trim()
  if (!title) {
    throw new Error('Task title cannot be empty')
  }

  const plannedDate = input.planned_date || getTodayLocalDate()
  const priority = input.priority || 'medium'
  const repeatType = input.repeat_type || 'none'
  const repeatInterval = input.repeat_interval || 1
  const repeatWeekdays = input.repeat_weekdays ? JSON.stringify(input.repeat_weekdays) : null
  const repeatEndType = input.repeat_end_type || 'never'
  const repeatEndDate = input.repeat_end_date || null
  const repeatCount = input.repeat_count || null
  const deadlineDate = input.deadline_date || null
  const deadlineTime = input.deadline_time || null
  const timeZone = input.time_zone || Intl.DateTimeFormat().resolvedOptions().timeZone
  const reminderEnabled = input.reminder_enabled ? 1 : 0
  const remindBeforeMinutes = input.remind_before_minutes ?? null

  if (reminderEnabled === 1 && !deadlineTime) {
    throw new Error('Reminder cannot be enabled without a deadline time')
  }

  const stmt = db.prepare(`
    INSERT INTO tasks (
      id, title, description, priority, planned_date,
      deadline_date, deadline_time, time_zone,
      repeat_type, repeat_interval, repeat_weekdays,
      repeat_end_type, repeat_end_date, repeat_count,
      effective_until_date, reminder_enabled, remind_before_minutes,
      reminder_sound,
      created_at_utc, updated_at_utc, deleted_at_utc
    ) VALUES (
      ?, ?, ?, ?, ?,
      ?, ?, ?,
      ?, ?, ?,
      ?, ?, ?,
      ?, ?, ?,
      ?,
      ?, ?, ?
    )
  `)

  stmt.run(
    id,
    title,
    input.description || null,
    priority,
    plannedDate,
    deadlineDate,
    deadlineTime,
    timeZone,
    repeatType,
    repeatInterval,
    repeatWeekdays,
    repeatEndType,
    repeatEndDate,
    repeatCount,
    null, // effective_until_date
    reminderEnabled,
    remindBeforeMinutes,
    input.reminder_sound || null,
    nowUtc,
    nowUtc,
    null
  )

  // Associate tags
  if (input.tag_ids && input.tag_ids.length > 0) {
    const insertTag = db.prepare('INSERT OR IGNORE INTO task_tags (task_id, tag_id) VALUES (?, ?)')
    for (const tagId of input.tag_ids) {
      insertTag.run(id, tagId)
    }
  }

  return getTaskById(id)!
}

export function getTaskById(id: string): TaskRecord | null {
  const db = getDatabase()
  const stmt = db.prepare('SELECT * FROM tasks WHERE id = ?')
  const task = stmt.get(id) as unknown as TaskRecord | undefined
  return task || null
}

export function updateTask(taskId: string, input: UpdateTaskInput): TaskRecord {
  const db = getDatabase()
  const existing = getTaskById(taskId)
  if (!existing || existing.deleted_at_utc) {
    throw new Error('Task not found or deleted')
  }

  const nowUtc = getNowUtc()
  const today = getTodayLocalDate()

  // Check if recurrence rules are modified
  const repeatTypeChanged = input.repeat_type !== undefined && input.repeat_type !== existing.repeat_type
  const intervalChanged = input.repeat_interval !== undefined && input.repeat_interval !== existing.repeat_interval
  const weekdaysChanged =
    input.repeat_weekdays !== undefined &&
    JSON.stringify(input.repeat_weekdays) !== (existing.repeat_weekdays || 'null')
  const endTypeChanged = input.repeat_end_type !== undefined && input.repeat_end_type !== existing.repeat_end_type
  const endDateChanged = input.repeat_end_date !== undefined && input.repeat_end_date !== existing.repeat_end_date
  const countChanged = input.repeat_count !== undefined && input.repeat_count !== existing.repeat_count
  const plannedDateChanged = input.planned_date !== undefined && input.planned_date !== existing.planned_date

  const ruleChanged =
    repeatTypeChanged ||
    intervalChanged ||
    weekdaysChanged ||
    endTypeChanged ||
    endDateChanged ||
    countChanged ||
    plannedDateChanged

  // Check if existing task has completed occurrences
  const countStmt = db.prepare(
    "SELECT COUNT(*) as count FROM task_occurrences WHERE task_id = ? AND status = 'completed'"
  )
  const completedCount = (countStmt.get(taskId) as { count: number }).count

  // 1. Single occurrence override for recurring tasks (scope: 'this_instance')
  if (input.scope === 'this_instance' && input.occurrence_date) {
    const titleOverride =
      input.title !== undefined && input.title.trim() !== existing.title ? input.title.trim() : null
    const descOverride =
      input.description !== undefined ? input.description : null

    const occStmt = db.prepare(`
      INSERT INTO task_occurrences (
        task_id, occurrence_date, status, description_override, title_override, updated_at_utc
      ) VALUES (?, ?, 'pending', ?, ?, ?)
      ON CONFLICT(task_id, occurrence_date) DO UPDATE SET
        description_override = excluded.description_override,
        title_override = excluded.title_override,
        updated_at_utc = excluded.updated_at_utc
    `)
    occStmt.run(taskId, input.occurrence_date, descOverride, titleOverride, nowUtc)

    // Reset reminder timestamp for this occurrence if reminder/deadline changed
    if (input.deadline_time !== undefined || input.reminder_enabled !== undefined) {
      db.prepare(`
        UPDATE task_occurrences SET reminded_at_utc = NULL, updated_at_utc = ?
        WHERE task_id = ? AND occurrence_date = ?
      `).run(nowUtc, taskId, input.occurrence_date)
    }

    return getTaskById(taskId)!
  }

  const isRecurring = existing.repeat_type !== 'none'
  const isThisAndFollowing = input.scope === 'this_and_following' && isRecurring && !!input.occurrence_date

  // If rule changed and has history on a recurring task, OR user explicitly requested this_and_following:
  if (((ruleChanged && completedCount > 0) || isThisAndFollowing) && isRecurring) {
    // Check if occurrence date has a completed instance
    const splitDate = input.occurrence_date || today
    const oldEffectiveUntil = dayjs(splitDate).subtract(1, 'day').format('YYYY-MM-DD')

    // Close old series effective until date
    const closeStmt = db.prepare(
      'UPDATE tasks SET effective_until_date = ?, updated_at_utc = ? WHERE id = ?'
    )
    closeStmt.run(oldEffectiveUntil, nowUtc, taskId)

    // Collect tags of old task
    const oldTagsStmt = db.prepare('SELECT tag_id FROM task_tags WHERE task_id = ?')
    const oldTags = (oldTagsStmt.all(taskId) as Array<{ tag_id: string }>).map((t) => t.tag_id)
    const newTagIds = input.tag_ids !== undefined ? input.tag_ids : oldTags

    // Create new task series
    const newPlannedDate = input.planned_date && input.planned_date >= splitDate ? input.planned_date : splitDate

    return createTask({
      title: input.title !== undefined ? input.title : existing.title,
      description: input.description !== undefined ? input.description : existing.description,
      priority: input.priority !== undefined ? input.priority : existing.priority,
      planned_date: newPlannedDate,
      deadline_date: input.deadline_date !== undefined ? input.deadline_date : existing.deadline_date,
      deadline_time: input.deadline_time !== undefined ? input.deadline_time : existing.deadline_time,
      time_zone: input.time_zone !== undefined ? input.time_zone : existing.time_zone,
      repeat_type: (input.repeat_type !== undefined ? input.repeat_type : existing.repeat_type) as RepeatType,
      repeat_interval: input.repeat_interval !== undefined ? input.repeat_interval : existing.repeat_interval,
      repeat_weekdays:
        input.repeat_weekdays !== undefined
          ? input.repeat_weekdays
          : existing.repeat_weekdays
            ? (JSON.parse(existing.repeat_weekdays) as WeekdayCode[])
            : null,
      repeat_end_type: (input.repeat_end_type !== undefined
        ? input.repeat_end_type
        : existing.repeat_end_type) as RepeatEndType,
      repeat_end_date: input.repeat_end_date !== undefined ? input.repeat_end_date : existing.repeat_end_date,
      repeat_count: input.repeat_count !== undefined ? input.repeat_count : existing.repeat_count,
      reminder_enabled:
        input.reminder_enabled !== undefined ? input.reminder_enabled : existing.reminder_enabled === 1,
      remind_before_minutes:
        input.remind_before_minutes !== undefined ? input.remind_before_minutes : existing.remind_before_minutes,
      reminder_sound:
        input.reminder_sound !== undefined ? input.reminder_sound : existing.reminder_sound,
      tag_ids: newTagIds
    })
  }

  // Otherwise, update in place
  const updatedTitle = input.title !== undefined ? input.title.trim() : existing.title
  if (!updatedTitle) {
    throw new Error('Task title cannot be empty')
  }

  const updatedPriority = input.priority !== undefined ? input.priority : existing.priority
  const updatedPlannedDate = input.planned_date !== undefined ? input.planned_date : existing.planned_date
  const updatedDeadlineDate = input.deadline_date !== undefined ? input.deadline_date : existing.deadline_date
  const updatedDeadlineTime = input.deadline_time !== undefined ? input.deadline_time : existing.deadline_time
  const updatedRepeatType = input.repeat_type !== undefined ? input.repeat_type : existing.repeat_type
  const updatedRepeatInterval = input.repeat_interval !== undefined ? input.repeat_interval : existing.repeat_interval
  const updatedRepeatWeekdays =
    input.repeat_weekdays !== undefined
      ? input.repeat_weekdays
        ? JSON.stringify(input.repeat_weekdays)
        : null
      : existing.repeat_weekdays
  const updatedRepeatEndType = input.repeat_end_type !== undefined ? input.repeat_end_type : existing.repeat_end_type
  const updatedRepeatEndDate = input.repeat_end_date !== undefined ? input.repeat_end_date : existing.repeat_end_date
  const updatedRepeatCount = input.repeat_count !== undefined ? input.repeat_count : existing.repeat_count
  const updatedReminderEnabled =
    input.reminder_enabled !== undefined ? (input.reminder_enabled ? 1 : 0) : existing.reminder_enabled
  const updatedRemindBefore =
    input.remind_before_minutes !== undefined ? input.remind_before_minutes : existing.remind_before_minutes
  const updatedReminderSound =
    (input.reminder_sound !== undefined ? input.reminder_sound : existing.reminder_sound) || null
  const updatedDescription = input.description !== undefined ? input.description : existing.description

  if (updatedReminderEnabled === 1 && !updatedDeadlineTime) {
    throw new Error('Reminder cannot be enabled without a deadline time')
  }

  const updateStmt = db.prepare(`
    UPDATE tasks SET
      title = ?,
      description = ?,
      priority = ?,
      planned_date = ?,
      deadline_date = ?,
      deadline_time = ?,
      repeat_type = ?,
      repeat_interval = ?,
      repeat_weekdays = ?,
      repeat_end_type = ?,
      repeat_end_date = ?,
      repeat_count = ?,
      reminder_enabled = ?,
      remind_before_minutes = ?,
      reminder_sound = ?,
      updated_at_utc = ?
    WHERE id = ?
  `)

  updateStmt.run(
    updatedTitle,
    updatedDescription,
    updatedPriority,
    updatedPlannedDate,
    updatedDeadlineDate,
    updatedDeadlineTime,
    updatedRepeatType,
    updatedRepeatInterval,
    updatedRepeatWeekdays,
    updatedRepeatEndType,
    updatedRepeatEndDate,
    updatedRepeatCount,
    updatedReminderEnabled,
    updatedRemindBefore,
    updatedReminderSound,
    nowUtc,
    taskId
  )

  // Update tags if provided
  if (input.tag_ids !== undefined) {
    db.prepare('DELETE FROM task_tags WHERE task_id = ?').run(taskId)
    const insertTag = db.prepare('INSERT OR IGNORE INTO task_tags (task_id, tag_id) VALUES (?, ?)')
    for (const tagId of input.tag_ids) {
      insertTag.run(taskId, tagId)
    }
  }

  // Reset today's reminder status if deadline or reminder settings were modified
  if (
    input.deadline_time !== undefined ||
    input.reminder_enabled !== undefined ||
    input.remind_before_minutes !== undefined
  ) {
    db.prepare(`
      UPDATE task_occurrences SET reminded_at_utc = NULL, updated_at_utc = ?
      WHERE task_id = ? AND occurrence_date = ?
    `).run(nowUtc, taskId, today)
  }

  return getTaskById(taskId)!
}

export function completeTask(taskId: string, occurrenceDate: string): boolean {
  const db = getDatabase()
  const nowUtc = getNowUtc()
  const todayLocal = getTodayLocalDate()

  const stmt = db.prepare(`
    INSERT INTO task_occurrences (
      task_id, occurrence_date, status, completed_at_utc, completed_local_date, updated_at_utc
    ) VALUES (?, ?, 'completed', ?, ?, ?)
    ON CONFLICT(task_id, occurrence_date) DO UPDATE SET
      status = 'completed',
      completed_at_utc = COALESCE(task_occurrences.completed_at_utc, excluded.completed_at_utc),
      completed_local_date = COALESCE(task_occurrences.completed_local_date, excluded.completed_local_date),
      updated_at_utc = excluded.updated_at_utc
  `)

  stmt.run(taskId, occurrenceDate, nowUtc, todayLocal, nowUtc)
  return true
}

export function undoCompleteTask(taskId: string, occurrenceDate: string): boolean {
  const db = getDatabase()
  const nowUtc = getNowUtc()

  const stmt = db.prepare(`
    INSERT INTO task_occurrences (
      task_id, occurrence_date, status, completed_at_utc, completed_local_date, updated_at_utc
    ) VALUES (?, ?, 'pending', NULL, NULL, ?)
    ON CONFLICT(task_id, occurrence_date) DO UPDATE SET
      status = 'pending',
      completed_at_utc = NULL,
      completed_local_date = NULL,
      updated_at_utc = excluded.updated_at_utc
  `)

  stmt.run(taskId, occurrenceDate, nowUtc)
  return true
}

export function deleteTask(taskId: string): boolean {
  const db = getDatabase()
  const nowUtc = getNowUtc()

  // Soft delete task
  const stmt = db.prepare('UPDATE tasks SET deleted_at_utc = ? WHERE id = ?')
  stmt.run(nowUtc, taskId)
  return true
}

export function getTaskTagsMap(taskIds: string[]): Map<string, string[]> {
  const map = new Map<string, string[]>()
  if (taskIds.length === 0) return map

  const db = getDatabase()
  const placeholders = taskIds.map(() => '?').join(',')
  const stmt = db.prepare(`SELECT task_id, tag_id FROM task_tags WHERE task_id IN (${placeholders})`)
  const rows = stmt.all(...taskIds) as Array<{ task_id: string; tag_id: string }>

  for (const row of rows) {
    const list = map.get(row.task_id) || []
    list.push(row.tag_id)
    map.set(row.task_id, list)
  }
  return map
}

export function getTaskInstances(
  startDate: string,
  endDate: string,
  filterTagIds?: string[]
): TaskInstance[] {
  const db = getDatabase()

  // 1. Fetch tasks that are active, or soft-deleted tasks with completed occurrences in this window
  const tasksStmt = db.prepare(`
    SELECT DISTINCT t.* FROM tasks t
    WHERE t.deleted_at_utc IS NULL
       OR t.id IN (
         SELECT task_id FROM task_occurrences
         WHERE occurrence_date BETWEEN ? AND ? AND status = 'completed'
       )
  `)
  const tasks = tasksStmt.all(startDate, endDate) as unknown as TaskRecord[]

  if (tasks.length === 0) {
    return []
  }

  const taskIds = tasks.map((t) => t.id)
  const tagsMap = getTaskTagsMap(taskIds)

  // 2. Fetch existing occurrences in this range
  const occStmt = db.prepare(`
    SELECT * FROM task_occurrences
    WHERE occurrence_date BETWEEN ? AND ?
  `)
  const occRows = occStmt.all(startDate, endDate) as unknown as TaskOccurrenceRecord[]
  const occMap = new Map<string, TaskOccurrenceRecord>()
  for (const occ of occRows) {
    occMap.set(`${occ.task_id}_${occ.occurrence_date}`, occ)
  }

  const currentDate = getTodayLocalDate()
  const currentTime = getCurrentLocalTime()
  const instances: TaskInstance[] = []

  // 3. Generate occurrences for each task
  for (const task of tasks) {
    const taskTagIds = tagsMap.get(task.id) || []

    // If tag filter is provided and does not match, skip
    if (filterTagIds && filterTagIds.length > 0) {
      const hasMatch = filterTagIds.some((id) => taskTagIds.includes(id))
      if (!hasMatch) {
        continue
      }
    }

    if (task.deleted_at_utc) {
      // Deleted tasks: only show completed occurrences
      for (const occ of occRows) {
        if (occ.task_id === task.id && occ.status === 'completed') {
          const occKey = `${task.id}_${occ.occurrence_date}`
          const deadlineDate = task.repeat_type === 'none' ? task.deadline_date || task.planned_date : occ.occurrence_date
          const deadlineTime = task.deadline_time
          const deadline = deadlineTime ? `${deadlineDate} ${deadlineTime}` : deadlineDate

          const occTitle = occ.title_override || task.title
          const occDesc =
            occ.description_override !== undefined && occ.description_override !== null
              ? occ.description_override
              : task.description

          instances.push({
            taskId: task.id,
            occurrenceDate: occ.occurrence_date,
            occurrenceKey: occKey,
            title: occTitle,
            description: occDesc,
            titleOverride: occ.title_override ?? null,
            descriptionOverride: occ.description_override ?? null,
            priority: task.priority as Priority,
            plannedDate: task.planned_date,
            deadlineDate,
            deadlineTime,
            deadline,
            tagIds: taskTagIds,
            isRecurring: task.repeat_type !== 'none',
            repeatType: task.repeat_type,
            status: occ.status,
            completedAt: occ.completed_at_utc,
            completedLocalDate: occ.completed_local_date,
            isOverdue: false,
            reminderEnabled: task.reminder_enabled === 1,
            remindBeforeMinutes: task.remind_before_minutes,
            reminderSound: task.reminder_sound || null
          })
        }
      }
      continue
    }

    // Active tasks: dynamically generate dates in range
    const dates = getOccurrencesForTask(task, startDate, endDate)

    for (const d of dates) {
      const occKey = `${task.id}_${d}`
      const occ = occMap.get(occKey)

      const status = occ ? occ.status : 'pending'
      const completedAt = occ ? occ.completed_at_utc : null
      const completedLocalDate = occ ? occ.completed_local_date : null

      const deadlineDate = task.repeat_type === 'none' ? task.deadline_date || task.planned_date : d
      const deadlineTime = task.deadline_time
      const deadline = deadlineTime ? `${deadlineDate} ${deadlineTime}` : deadlineDate
      const isOverdue = isInstanceOverdue(status, deadlineDate, deadlineTime, currentDate, currentTime)

      const occTitle = occ && occ.title_override ? occ.title_override : task.title
      const occDesc =
        occ && occ.description_override !== undefined && occ.description_override !== null
          ? occ.description_override
          : task.description

      instances.push({
        taskId: task.id,
        occurrenceDate: d,
        occurrenceKey: occKey,
        title: occTitle,
        description: occDesc,
        titleOverride: occ?.title_override ?? null,
        descriptionOverride: occ?.description_override ?? null,
        priority: task.priority as Priority,
        plannedDate: task.planned_date,
        deadlineDate,
        deadlineTime,
        deadline,
        tagIds: taskTagIds,
        isRecurring: task.repeat_type !== 'none',
        repeatType: task.repeat_type,
        status,
        completedAt,
        completedLocalDate,
        isOverdue,
        reminderEnabled: task.reminder_enabled === 1,
        remindBeforeMinutes: task.remind_before_minutes,
        reminderSound: task.reminder_sound || null
      })
    }
  }

  // Sort: occurrenceDate ASC, priority (high > medium > low), deadline ASC
  const priorityOrder: Record<Priority, number> = { high: 1, medium: 2, low: 3 }
  instances.sort((a, b) => {
    if (a.occurrenceDate !== b.occurrenceDate) {
      return a.occurrenceDate.localeCompare(b.occurrenceDate)
    }
    const pDiff = (priorityOrder[a.priority] || 2) - (priorityOrder[b.priority] || 2)
    if (pDiff !== 0) return pDiff
    if (a.deadlineTime && b.deadlineTime) {
      return a.deadlineTime.localeCompare(b.deadlineTime)
    }
    return 0
  })

  return instances
}

export function getTodayTasks(filterTagIds?: string[]): TodayTasksResult {
  const db = getDatabase()
  const today = getTodayLocalDate()
  const currentTime = getCurrentLocalTime()

  // 1. Get today's instances
  const todayInstances = getTaskInstances(today, today, filterTagIds)

  // 2. Query legacy uncompleted single tasks (planned_date < today)
  const legacyStmt = db.prepare(`
    SELECT * FROM tasks
    WHERE repeat_type = 'none'
      AND deleted_at_utc IS NULL
      AND planned_date < ?
  `)
  const legacyTasks = legacyStmt.all(today) as unknown as TaskRecord[]
  const legacyTaskIds = legacyTasks.map((t) => t.id)
  const tagsMap = getTaskTagsMap(legacyTaskIds)

  // Query occurrences for legacy tasks
  const legacyOccMap = new Map<string, TaskOccurrenceRecord>()
  if (legacyTaskIds.length > 0) {
    const placeholders = legacyTaskIds.map(() => '?').join(',')
    const occRows = db
      .prepare(`SELECT * FROM task_occurrences WHERE task_id IN (${placeholders})`)
      .all(...legacyTaskIds) as unknown as TaskOccurrenceRecord[]
    for (const occ of occRows) {
      legacyOccMap.set(`${occ.task_id}_${occ.occurrence_date}`, occ)
    }
  }

  const legacyInstances: TaskInstance[] = []
  for (const task of legacyTasks) {
    const taskTagIds = tagsMap.get(task.id) || []
    if (filterTagIds && filterTagIds.length > 0) {
      if (!filterTagIds.some((id) => taskTagIds.includes(id))) {
        continue
      }
    }

    const occKey = `${task.id}_${task.planned_date}`
    const occ = legacyOccMap.get(occKey)

    // If completed or skipped, do not include in today's pending/overdue
    if (occ && (occ.status === 'completed' || occ.status === 'skipped')) {
      // However, if it was completed TODAY, it should appear in today's completed!
      if (occ.completed_local_date === today) {
        legacyInstances.push({
          taskId: task.id,
          occurrenceDate: task.planned_date,
          occurrenceKey: occKey,
          title: task.title,
          description: task.description,
          priority: task.priority as Priority,
          plannedDate: task.planned_date,
          deadlineDate: task.deadline_date || task.planned_date,
          deadlineTime: task.deadline_time,
          deadline: task.deadline_time
            ? `${task.deadline_date || task.planned_date} ${task.deadline_time}`
            : task.deadline_date || task.planned_date,
          tagIds: taskTagIds,
          isRecurring: false,
          repeatType: 'none',
          status: 'completed',
          completedAt: occ.completed_at_utc,
          completedLocalDate: occ.completed_local_date,
          isOverdue: false,
          reminderEnabled: task.reminder_enabled === 1,
          remindBeforeMinutes: task.remind_before_minutes,
          reminderSound: task.reminder_sound || null
        })
      }
      continue
    }

    // Pending legacy task
    const deadlineDate = task.deadline_date
    const deadlineTime = task.deadline_time
    const deadline = deadlineDate
      ? deadlineTime
        ? `${deadlineDate} ${deadlineTime}`
        : deadlineDate
      : null

    const isOverdue = deadlineDate ? isInstanceOverdue('pending', deadlineDate, deadlineTime, today, currentTime) : false

    legacyInstances.push({
      taskId: task.id,
      occurrenceDate: task.planned_date,
      occurrenceKey: occKey,
      title: task.title,
      description: task.description,
      priority: task.priority as Priority,
      plannedDate: task.planned_date,
      deadlineDate,
      deadlineTime,
      deadline,
      tagIds: taskTagIds,
      isRecurring: false,
      repeatType: 'none',
      status: 'pending',
      completedAt: null,
      completedLocalDate: null,
      isOverdue,
      reminderEnabled: task.reminder_enabled === 1,
      remindBeforeMinutes: task.remind_before_minutes,
      reminderSound: task.reminder_sound || null
    })
  }

  // Combine and categorize
  const allCandidates = [...todayInstances, ...legacyInstances]

  // Deduplicate by occurrenceKey
  const candidateMap = new Map<string, TaskInstance>()
  for (const inst of allCandidates) {
    candidateMap.set(inst.occurrenceKey, inst)
  }

  const pending: TaskInstance[] = []
  const completed: TaskInstance[] = []
  const overdue: TaskInstance[] = []

  for (const inst of candidateMap.values()) {
    if (inst.status === 'completed' && inst.completedLocalDate === today) {
      completed.push(inst)
    } else if (inst.status === 'pending') {
      if (inst.isOverdue) {
        overdue.push(inst)
      } else {
        pending.push(inst)
      }
    }
  }

  const priorityOrder: Record<Priority, number> = { high: 1, medium: 2, low: 3 }
  const sorter = (a: TaskInstance, b: TaskInstance): number => {
    const pDiff = (priorityOrder[a.priority] || 2) - (priorityOrder[b.priority] || 2)
    if (pDiff !== 0) return pDiff
    if (a.deadlineTime && b.deadlineTime) {
      return a.deadlineTime.localeCompare(b.deadlineTime)
    }
    return a.title.localeCompare(b.title)
  }

  pending.sort(sorter)
  completed.sort(sorter)
  overdue.sort(sorter)

  return {
    pending,
    completed,
    overdue,
    totalToday: pending.length + completed.length + overdue.length,
    completedTodayCount: completed.length
  }
}

export function getTagTasks(tagId: string): TagTasksResult {
  const db = getDatabase()
  const today = getTodayLocalDate()
  const currentTime = getCurrentLocalTime()

  // 1. Find all task IDs associated with this tag
  const rows = db.prepare('SELECT task_id FROM task_tags WHERE tag_id = ?').all(tagId) as unknown as Array<{ task_id: string }>
  const taskIds = rows.map((r) => r.task_id)
  if (taskIds.length === 0) {
    return { pending: [], completed: [], overdue: [] }
  }

  // 2. Fetch all non-deleted tasks
  const placeholders = taskIds.map(() => '?').join(',')
  const tasks = db.prepare(`SELECT * FROM tasks WHERE id IN (${placeholders}) AND deleted_at_utc IS NULL`).all(...taskIds) as unknown as TaskRecord[]
  if (tasks.length === 0) {
    return { pending: [], completed: [], overdue: [] }
  }

  const tagsMap = getTaskTagsMap(tasks.map((t) => t.id))

  // 3. Fetch occurrences for these tasks
  const occRows = db
    .prepare(`SELECT * FROM task_occurrences WHERE task_id IN (${placeholders})`)
    .all(...taskIds) as unknown as TaskOccurrenceRecord[]
  const occMap = new Map<string, TaskOccurrenceRecord>()
  for (const occ of occRows) {
    occMap.set(`${occ.task_id}_${occ.occurrence_date}`, occ)
  }

  const pending: TaskInstance[] = []
  const completed: TaskInstance[] = []
  const overdue: TaskInstance[] = []

  // 4. Completed occurrences
  for (const occ of occRows) {
    if (occ.status === 'completed') {
      const parentTask = tasks.find((t) => t.id === occ.task_id)
      if (parentTask) {
        const taskTagIds = tagsMap.get(parentTask.id) || []
        const deadlineDate = parentTask.repeat_type === 'none' ? parentTask.deadline_date || parentTask.planned_date : occ.occurrence_date
        const deadlineTime = parentTask.deadline_time
        const deadline = deadlineTime ? `${deadlineDate} ${deadlineTime}` : deadlineDate

        const occTitle = occ.title_override || parentTask.title
        const occDesc =
          occ.description_override !== undefined && occ.description_override !== null
            ? occ.description_override
            : parentTask.description

        completed.push({
          taskId: parentTask.id,
          occurrenceDate: occ.occurrence_date,
          occurrenceKey: `${parentTask.id}_${occ.occurrence_date}`,
          title: occTitle,
          description: occDesc,
          titleOverride: occ.title_override ?? null,
          descriptionOverride: occ.description_override ?? null,
          priority: parentTask.priority as Priority,
          plannedDate: parentTask.planned_date,
          deadlineDate,
          deadlineTime,
          deadline,
          tagIds: taskTagIds,
          isRecurring: parentTask.repeat_type !== 'none',
          repeatType: parentTask.repeat_type,
          status: 'completed',
          completedAt: occ.completed_at_utc,
          completedLocalDate: occ.completed_local_date,
          isOverdue: false,
          reminderEnabled: parentTask.reminder_enabled === 1,
          remindBeforeMinutes: parentTask.remind_before_minutes,
          reminderSound: parentTask.reminder_sound || null
        })
      }
    }
  }

  // 5. Pending & Overdue instances
  for (const task of tasks) {
    const taskTagIds = tagsMap.get(task.id) || []

    if (task.repeat_type === 'none') {
      const occKey = `${task.id}_${task.planned_date}`
      const occ = occMap.get(occKey)
      if (occ && (occ.status === 'completed' || occ.status === 'skipped')) {
        continue
      }

      const deadlineDate = task.deadline_date || task.planned_date
      const deadlineTime = task.deadline_time
      const deadline = deadlineDate ? (deadlineTime ? `${deadlineDate} ${deadlineTime}` : deadlineDate) : null
      const isOverdue = deadlineDate ? isInstanceOverdue('pending', deadlineDate, deadlineTime, today, currentTime) : false

      const inst: TaskInstance = {
        taskId: task.id,
        occurrenceDate: task.planned_date,
        occurrenceKey: occKey,
        title: task.title,
        description: task.description,
        priority: task.priority as Priority,
        plannedDate: task.planned_date,
        deadlineDate,
        deadlineTime,
        deadline,
        tagIds: taskTagIds,
        isRecurring: false,
        repeatType: 'none',
        status: 'pending',
        completedAt: null,
        completedLocalDate: null,
        isOverdue,
        reminderEnabled: task.reminder_enabled === 1,
        remindBeforeMinutes: task.remind_before_minutes,
        reminderSound: task.reminder_sound || null
      }

      if (isOverdue) {
        overdue.push(inst)
      } else {
        pending.push(inst)
      }
    } else {
      // For recurring tasks, generate today's instance and next 14 days
      const dates = getOccurrencesForTask(task, today, dayjs(today).add(14, 'day').format('YYYY-MM-DD'))
      for (const d of dates) {
        const occKey = `${task.id}_${d}`
        const occ = occMap.get(occKey)
        if (occ && (occ.status === 'completed' || occ.status === 'skipped')) {
          continue
        }

        const deadlineDate = d
        const deadlineTime = task.deadline_time
        const deadline = deadlineTime ? `${deadlineDate} ${deadlineTime}` : deadlineDate
        const isOverdue = isInstanceOverdue('pending', deadlineDate, deadlineTime, today, currentTime)

        const occTitle = occ && occ.title_override ? occ.title_override : task.title
        const occDesc =
          occ && occ.description_override !== undefined && occ.description_override !== null
            ? occ.description_override
            : task.description

        const inst: TaskInstance = {
          taskId: task.id,
          occurrenceDate: d,
          occurrenceKey: occKey,
          title: occTitle,
          description: occDesc,
          titleOverride: occ?.title_override ?? null,
          descriptionOverride: occ?.description_override ?? null,
          priority: task.priority as Priority,
          plannedDate: task.planned_date,
          deadlineDate,
          deadlineTime,
          deadline,
          tagIds: taskTagIds,
          isRecurring: true,
          repeatType: task.repeat_type,
          status: 'pending',
          completedAt: null,
          completedLocalDate: null,
          isOverdue,
          reminderEnabled: task.reminder_enabled === 1,
          remindBeforeMinutes: task.remind_before_minutes,
          reminderSound: task.reminder_sound || null
        }

        if (isOverdue) {
          overdue.push(inst)
        } else {
          pending.push(inst)
        }
      }
    }
  }

  const priorityOrder: Record<Priority, number> = { high: 1, medium: 2, low: 3 }
  const sorter = (a: TaskInstance, b: TaskInstance): number => {
    const pDiff = (priorityOrder[a.priority] || 2) - (priorityOrder[b.priority] || 2)
    if (pDiff !== 0) return pDiff
    if (a.deadline && b.deadline) {
      return a.deadline.localeCompare(b.deadline)
    }
    return a.title.localeCompare(b.title)
  }

  pending.sort(sorter)
  overdue.sort(sorter)
  completed.sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''))

  return { pending, completed, overdue }
}
