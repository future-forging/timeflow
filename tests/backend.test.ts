import assert from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import { initDatabase, closeDatabase, getDatabase } from '../src/main/database'
import {
  createTask,
  updateTask,
  deleteTask,
  completeTask,
  undoCompleteTask,
  getTaskInstances,
  getTodayTasks,
  getTagTasks,
  isInstanceOverdue
} from '../src/main/taskService'
import { listTags, createTag, updateTag, deleteTag } from '../src/main/tagService'
import { getActivitySummary } from '../src/main/activityService'
import { getOccurrencesForTask } from '../src/main/recurrenceService'
import type { TaskRecord } from '../src/shared/types'

const testDbPath = path.join(__dirname, 'test_timeflow.sqlite')

function cleanupDb() {
  closeDatabase()
  if (fs.existsSync(testDbPath)) {
    fs.unlinkSync(testDbPath)
  }
}

async function runTests() {
  console.log('=== Starting TimeFlow Backend Test Suite ===\n')
  cleanupDb()

  try {
    // 1. Database Init and Migrations
    console.log('[Test 1] Initializing database and running migrations...')
    initDatabase(testDbPath)
    assert(fs.existsSync(testDbPath), 'Database file should be created on disk')

    const db = getDatabase()
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all() as Array<{ name: string }>
    const tableNames = tables.map((t) => t.name)
    assert(tableNames.includes('tasks'), 'tasks table should exist')
    assert(tableNames.includes('tags'), 'tags table should exist')
    assert(tableNames.includes('task_tags'), 'task_tags table should exist')
    assert(tableNames.includes('task_occurrences'), 'task_occurrences table should exist')
    assert(tableNames.includes('schema_migrations'), 'schema_migrations table should exist')
    console.log('✓ Database initialized successfully with all tables.\n')

    // 2. Tag Management
    console.log('[Test 2] Tag creation, unique constraint, update, deletion...')
    const workTag = createTag('工作', '#1677ff')
    const lifeTag = createTag('生活', '#52c41a')
    assert.strictEqual(workTag.name, '工作')
    assert.strictEqual(workTag.color, '#1677ff')

    const duplicateWork = createTag('  工作  ', '#ff4d4f')
    assert.strictEqual(duplicateWork.id, workTag.id, 'Duplicate tag name should return existing tag')

    const updatedWork = updateTag(workTag.id, '核心工作', '#722ed1')
    assert.strictEqual(updatedWork.name, '核心工作')
    assert.strictEqual(updatedWork.color, '#722ed1')

    const allTags = listTags()
    assert.strictEqual(allTags.length, 2, 'Should have 2 tags')
    console.log('✓ Tag management verified.\n')

    // 3. Single Task CRUD and Tag Association
    console.log('[Test 3] Single Task CRUD and multi-tag association...')
    const singleTask = createTask({
      title: '完成系统设计文档',
      description: '包括架构和流程图',
      priority: 'high',
      planned_date: '2026-10-12',
      deadline_date: '2026-10-12',
      deadline_time: '18:00',
      repeat_type: 'none',
      tag_ids: [workTag.id, lifeTag.id]
    })
    assert(singleTask.id, 'Task should have an ID')
    assert.strictEqual(singleTask.title, '完成系统设计文档')
    assert.strictEqual(singleTask.priority, 'high')

    // Check tags association
    const instancesSingle = getTaskInstances('2026-10-12', '2026-10-12')
    assert.strictEqual(instancesSingle.length, 1)
    assert.deepStrictEqual(instancesSingle[0].tagIds.sort(), [workTag.id, lifeTag.id].sort())

    // Update single task
    const updatedSingle = updateTask(singleTask.id, {
      title: '完成系统设计文档 (已修改)',
      priority: 'medium'
    })
    assert.strictEqual(updatedSingle.title, '完成系统设计文档 (已修改)')
    assert.strictEqual(updatedSingle.priority, 'medium')
    console.log('✓ Single task CRUD and tags association verified.\n')

    // 4. Daily repeat 7 times (Count = 7)
    console.log('[Test 4] Daily recurring task with count = 7...')
    const countTask = createTask({
      title: '每日背单词',
      priority: 'medium',
      planned_date: '2026-10-12',
      repeat_type: 'daily',
      repeat_interval: 1,
      repeat_end_type: 'count',
      repeat_count: 7
    })

    const countInstances = getTaskInstances('2026-10-01', '2026-10-31')
    const countTaskOccs = countInstances.filter((i) => i.taskId === countTask.id)
    assert.strictEqual(countTaskOccs.length, 7, 'Should generate exactly 7 instances')
    assert.strictEqual(countTaskOccs[0].occurrenceDate, '2026-10-12')
    assert.strictEqual(countTaskOccs[6].occurrenceDate, '2026-10-18')
    console.log('✓ Daily count = 7 correctly generated exactly 7 instances.\n')

    // 5. Daily repeat never ends, future month query, no pre-generated infinite DB rows
    console.log('[Test 5] Daily recurring task never ending, future month query...')
    const infiniteTask = createTask({
      title: '每日工作复盘',
      priority: 'medium',
      planned_date: '2026-10-12',
      repeat_type: 'daily',
      repeat_interval: 1,
      repeat_end_type: 'never',
      deadline_time: '19:00'
    })

    // Check raw DB count for task_occurrences: should be 0 (no pre-generated rows)
    const rawOccCount = (
      db.prepare('SELECT COUNT(*) as count FROM task_occurrences WHERE task_id = ?').get(infiniteTask.id) as {
        count: number
      }
    ).count
    assert.strictEqual(rawOccCount, 0, 'No rows should be pre-inserted for infinite task')

    // Query 2026-11 (November has 30 days)
    const novInstances = getTaskInstances('2026-11-01', '2026-11-30')
    const novOccs = novInstances.filter((i) => i.taskId === infiniteTask.id)
    assert.strictEqual(novOccs.length, 30, 'Should generate all 30 days for November 2026')
    assert.strictEqual(novOccs[0].occurrenceDate, '2026-11-01')
    assert.strictEqual(novOccs[29].occurrenceDate, '2026-11-30')
    console.log('✓ Infinite daily task displays correctly in future months with zero pre-generated rows.\n')

    // 6. Weekdays repeat (Monday - Friday)
    console.log('[Test 6] Weekdays repeat (excluding Sat/Sun)...')
    const weekdayTask = createTask({
      title: '工作日站会',
      priority: 'high',
      planned_date: '2026-10-10', // Saturday
      repeat_type: 'weekdays'
    })
    // 2026-10-10 (Sat) to 2026-10-18 (Sun): Mon 12, Tue 13, Wed 14, Thu 15, Fri 16 = 5 days
    const wdInstances = getTaskInstances('2026-10-10', '2026-10-18').filter((i) => i.taskId === weekdayTask.id)
    assert.strictEqual(wdInstances.length, 5)
    assert.strictEqual(wdInstances[0].occurrenceDate, '2026-10-12')
    assert.strictEqual(wdInstances[4].occurrenceDate, '2026-10-16')
    console.log('✓ Weekdays repeat correctly skips weekends.\n')

    // 7. Weekly multi-day repeat (e.g. MO, WE, FR)
    console.log('[Test 7] Weekly multi-day repeat (MO, WE, FR)...')
    const weeklyTask = createTask({
      title: '健身房训练',
      priority: 'medium',
      planned_date: '2026-10-11', // Sunday
      repeat_type: 'weekly',
      repeat_weekdays: ['MO', 'WE', 'FR'],
      repeat_end_type: 'never'
    })
    const weeklyInstances = getTaskInstances('2026-10-11', '2026-10-25').filter(
      (i) => i.taskId === weeklyTask.id
    )
    const expectedWeeklyDates = ['2026-10-12', '2026-10-14', '2026-10-16', '2026-10-19', '2026-10-21', '2026-10-23']
    assert.deepStrictEqual(
      weeklyInstances.map((i) => i.occurrenceDate),
      expectedWeeklyDates
    )
    console.log('✓ Weekly multi-day repeat matches expected schedule.\n')

    // 8. Monthly 31st rule: skips February
    console.log('[Test 8] Monthly 31st rule (skips Feb)...')
    const monthlyTask = createTask({
      title: '月底财务盘点',
      priority: 'high',
      planned_date: '2026-01-31',
      repeat_type: 'monthly',
      repeat_end_type: 'never'
    })
    const monthOccs = getOccurrencesForTask(monthlyTask, '2026-01-01', '2026-04-30')
    assert.deepStrictEqual(monthOccs, ['2026-01-31', '2026-03-31'], 'Must skip February 31')
    console.log('✓ Monthly 31st correctly skips February.\n')

    // 9. Specified End Date (Until)
    console.log('[Test 9] Repeat end type "until"...')
    const untilTask = createTask({
      title: '短期集训',
      priority: 'low',
      planned_date: '2026-10-12',
      repeat_type: 'daily',
      repeat_end_type: 'until',
      repeat_end_date: '2026-10-15'
    })
    const untilOccs = getTaskInstances('2026-10-10', '2026-10-20').filter((i) => i.taskId === untilTask.id)
    assert.strictEqual(untilOccs.length, 4, 'Oct 12, 13, 14, 15')
    assert.strictEqual(untilOccs[3].occurrenceDate, '2026-10-15')
    console.log('✓ "until" end condition correctly bounded.\n')

    // 10. Complete recurring task on a specific day & idempotency
    console.log('[Test 10] Complete recurring task instance & idempotency...')
    completeTask(infiniteTask.id, '2026-10-12')
    let occRow = db
      .prepare('SELECT * FROM task_occurrences WHERE task_id = ? AND occurrence_date = ?')
      .get(infiniteTask.id, '2026-10-12') as { status: string; completed_at_utc: string }
    assert.strictEqual(occRow.status, 'completed')
    const firstCompletedAt = occRow.completed_at_utc

    // Re-completing must be idempotent and not change completed_at_utc
    completeTask(infiniteTask.id, '2026-10-12')
    occRow = db
      .prepare('SELECT * FROM task_occurrences WHERE task_id = ? AND occurrence_date = ?')
      .get(infiniteTask.id, '2026-10-12') as { status: string; completed_at_utc: string }
    assert.strictEqual(occRow.completed_at_utc, firstCompletedAt, 'Must be idempotent')

    // Other dates must remain pending
    const otherOccRow = db
      .prepare('SELECT * FROM task_occurrences WHERE task_id = ? AND occurrence_date = ?')
      .get(infiniteTask.id, '2026-10-13')
    assert(!otherOccRow, 'Other dates must have no occurrence row (remain dynamically pending)')
    console.log('✓ Completion is idempotent and does not affect other dates.\n')

    // 11. Undo completion
    console.log('[Test 11] Undo complete...')
    undoCompleteTask(infiniteTask.id, '2026-10-12')
    occRow = db
      .prepare('SELECT * FROM task_occurrences WHERE task_id = ? AND occurrence_date = ?')
      .get(infiniteTask.id, '2026-10-12') as { status: string; completed_at_utc: string }
    assert.strictEqual(occRow.status, 'pending')
    assert.strictEqual(occRow.completed_at_utc, null)
    console.log('✓ Undo complete successfully reverts status to pending.\n')

    // Re-complete for subsequent activity stats test
    completeTask(infiniteTask.id, '2026-10-12')

    // 12. Footprint / Activity statistics
    console.log('[Test 12] Activity statistics calculation...')
    const activity1 = getActivitySummary()
    assert.strictEqual(activity1.totalCompleted, 1)
    assert.strictEqual(activity1.activeDays, 1)
    assert(activity1.calendarData.length === 365, 'Must contain 365 days')

    // Complete another instance on the same day: activeDays should stay 1, totalCompleted becomes 2
    completeTask(singleTask.id, '2026-10-12')
    const activity2 = getActivitySummary()
    assert.strictEqual(activity2.totalCompleted, 2)
    assert.strictEqual(activity2.activeDays, 1)

    // Undo one: totalCompleted should revert to 1
    undoCompleteTask(singleTask.id, '2026-10-12')
    const activity3 = getActivitySummary()
    assert.strictEqual(activity3.totalCompleted, 1)
    console.log('✓ Footprint / Activity statistics calculate accurately.\n')

    // 13. Modifying recurring task with execution history: split series
    console.log('[Test 13] Modifying recurring task with execution history splits series...')
    // infiniteTask has completed occurrence on 2026-10-12. Modify its interval or repeat_type:
    const newSeriesTask = updateTask(infiniteTask.id, {
      repeat_type: 'weekly',
      repeat_weekdays: ['MO', 'FR']
    })
    assert.notStrictEqual(newSeriesTask.id, infiniteTask.id, 'Must create a new task series')

    // Old task should have effective_until_date
    const oldTaskAfter = db.prepare('SELECT * FROM tasks WHERE id = ?').get(infiniteTask.id) as TaskRecord
    assert(oldTaskAfter.effective_until_date, 'Old task series must have effective_until_date')

    // Historical completed record on old task must be intact
    const oldOcc = db
      .prepare('SELECT * FROM task_occurrences WHERE task_id = ? AND occurrence_date = ?')
      .get(infiniteTask.id, '2026-10-12') as { status: string }
    assert.strictEqual(oldOcc.status, 'completed', 'Historical completed occurrence preserved')
    console.log('✓ Modifying recurring series preserves history and splits safely.\n')

    // 14. Soft delete preserves completed records for stats and calendar
    console.log('[Test 14] Soft delete preserves completed records...')
    deleteTask(infiniteTask.id)
    const deletedTask = db.prepare('SELECT * FROM tasks WHERE id = ?').get(infiniteTask.id) as TaskRecord
    assert(deletedTask.deleted_at_utc, 'Task should have deleted_at_utc')

    // Stats should STILL count the completed instance!
    const activityAfterDelete = getActivitySummary()
    assert.strictEqual(activityAfterDelete.totalCompleted, 1, 'Completed count remains valid after soft delete')
    console.log('✓ Soft delete preserves stats and completed occurrences.\n')

    // 15. Tag deletion does not delete tasks
    console.log('[Test 15] Deleting tag removes association without deleting tasks...')
    deleteTag(workTag.id)
    const taskStillExists = db.prepare('SELECT * FROM tasks WHERE id = ?').get(singleTask.id)
    assert(taskStillExists, 'Task must not be deleted when tag is deleted')
    console.log('✓ Deleting tag does not delete task.\n')

    // 16. Overdue check logic
    console.log('[Test 16] Overdue detection logic...')
    assert.strictEqual(isInstanceOverdue('completed', '2026-10-01', '12:00', '2026-10-12', '12:00'), false)
    assert.strictEqual(isInstanceOverdue('pending', '2026-10-11', '12:00', '2026-10-12', '12:00'), true)
    assert.strictEqual(isInstanceOverdue('pending', '2026-10-12', '10:00', '2026-10-12', '11:00'), true)
    assert.strictEqual(isInstanceOverdue('pending', '2026-10-12', '14:00', '2026-10-12', '11:00'), false)
    assert.strictEqual(isInstanceOverdue('pending', null, null, '2026-10-12', '11:00'), false)
    console.log('✓ Overdue detection logic verified.\n')

    // 17. Today tasks categorization
    console.log('[Test 17] Today tasks categorization (pending, completed, overdue)...')
    const todayResult = getTodayTasks()
    assert(Array.isArray(todayResult.pending), 'pending should be array')
    assert(Array.isArray(todayResult.completed), 'completed should be array')
    assert(Array.isArray(todayResult.overdue), 'overdue should be array')
    console.log('✓ Today tasks query verified.\n')

    // 18. Database persistence across close and reopen
    console.log('[Test 18] Persistence across database restart...')
    closeDatabase()
    initDatabase(testDbPath)
    const reloadedActivity = getActivitySummary()
    assert.strictEqual(reloadedActivity.totalCompleted, 1, 'Data must persist across database restart')
    console.log('✓ Persistence verified across restart.\n')

    // 19. Reminder sound persistence & updates
    console.log('[Test 19] Reminder sound persistence & updates...')
    const soundTask = createTask({
      title: 'Sound Test Task',
      priority: 'high',
      planned_date: '2026-10-15',
      deadline_date: '2026-10-15',
      deadline_time: '18:00',
      repeat_type: 'none',
      reminder_enabled: true,
      remind_before_minutes: 10,
      reminder_sound: 'bell'
    })
    assert.strictEqual(soundTask.reminder_sound, 'bell', 'Reminder sound must be saved as bell')

    const updatedSoundTask = updateTask(soundTask.id, {
      reminder_sound: 'drop'
    })
    assert.strictEqual(updatedSoundTask.reminder_sound, 'drop', 'Reminder sound must be updated to drop')
    console.log('✓ Reminder sound verified.\n')

    // 20. getTagTasks returns pending, completed, overdue
    console.log('[Test 20] getTagTasks segregation...')
    const tagSpecial = createTag('Special', '#ff4d4f')
    const nowDate = new Date()
    const formatLocalYmd = (d: Date): string => {
      const y = d.getFullYear()
      const m = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      return `${y}-${m}-${day}`
    }
    const futureDate = new Date(nowDate.getTime() + 7 * 86400000)
    const pastDate = new Date(nowDate.getTime() - 10 * 86400000)
    const tPending = createTask({
      title: 'Tag Pending Task',
      priority: 'medium',
      planned_date: formatLocalYmd(futureDate),
      repeat_type: 'none',
      tag_ids: [tagSpecial.id]
    })
    const tOverdue = createTask({
      title: 'Tag Overdue Task',
      priority: 'high',
      planned_date: formatLocalYmd(pastDate),
      deadline_date: formatLocalYmd(pastDate),
      deadline_time: '09:00',
      repeat_type: 'none',
      tag_ids: [tagSpecial.id]
    })
    const tCompleted = createTask({
      title: 'Tag Completed Task',
      priority: 'low',
      planned_date: formatLocalYmd(nowDate),
      repeat_type: 'none',
      tag_ids: [tagSpecial.id]
    })
    completeTask(tCompleted.id, formatLocalYmd(nowDate))

    const tagTasksResult = getTagTasks(tagSpecial.id)
    assert(tagTasksResult.pending.some((t) => t.taskId === tPending.id), 'tPending should be in pending')
    assert(tagTasksResult.overdue.some((t) => t.taskId === tOverdue.id), 'tOverdue should be in overdue')
    assert(tagTasksResult.completed.some((t) => t.taskId === tCompleted.id), 'tCompleted should be in completed')
    console.log('✓ getTagTasks segregation verified.\n')

    // 21. Recurring Task single-instance description override
    console.log('[Test 21] Recurring Task single-instance description override...')
    const recurringTask = createTask({
      title: '每日站会复盘',
      description: '通用模板说明：汇总今天遇到的阻碍',
      priority: 'medium',
      planned_date: '2026-10-10',
      repeat_type: 'daily'
    })

    // Day 1: complete with original template
    completeTask(recurringTask.id, '2026-10-10')

    // Day 2 (2026-10-11): user modifies today's specific note with scope: 'this_instance'
    updateTask(recurringTask.id, {
      description: '今日具体产出：完成了支付模块对账接口',
      scope: 'this_instance',
      occurrence_date: '2026-10-11'
    })

    // Verify day 1 instance (2026-10-10) still has original template description
    const instancesDay1 = getTaskInstances('2026-10-10', '2026-10-10')
    const instDay1 = instancesDay1.find((i) => i.taskId === recurringTask.id)!
    assert(instDay1, 'Day 1 instance should exist')
    assert.strictEqual(
      instDay1.description,
      '通用模板说明：汇总今天遇到的阻碍',
      'Historical instance must NOT be modified'
    )

    // Verify day 2 instance (2026-10-11) has the overridden description
    const instancesDay2 = getTaskInstances('2026-10-11', '2026-10-11')
    const instDay2 = instancesDay2.find((i) => i.taskId === recurringTask.id)!
    assert(instDay2, 'Day 2 instance should exist')
    assert.strictEqual(
      instDay2.description,
      '今日具体产出：完成了支付模块对账接口',
      'Target instance must have override description'
    )

    // Verify day 3 instance (2026-10-12) still has original template description
    const instancesDay3 = getTaskInstances('2026-10-12', '2026-10-12')
    const instDay3 = instancesDay3.find((i) => i.taskId === recurringTask.id)!
    assert(instDay3, 'Day 3 instance should exist')
    assert.strictEqual(
      instDay3.description,
      '通用模板说明：汇总今天遇到的阻碍',
      'Future instance must NOT be modified'
    )
    console.log('✓ Recurring Task single-instance description override verified.\n')

    console.log('============================================')
    console.log('🎉 ALL BACKEND TESTS PASSED SUCCESSFULLY! 🎉')
    console.log('============================================\n')
  } finally {
    cleanupDb()
  }
}

runTests().catch((err) => {
  console.error('Test execution failed:', err)
  process.exit(1)
})
