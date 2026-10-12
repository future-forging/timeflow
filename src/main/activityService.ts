import dayjs from 'dayjs'
import { getDatabase } from './database'
import type { ActivitySummary } from '../shared/types'

export function getActivitySummary(): ActivitySummary {
  const db = getDatabase()
  const today = dayjs().format('YYYY-MM-DD')

  // 1. Total completed count
  const totalStmt = db.prepare(
    "SELECT COUNT(*) as count FROM task_occurrences WHERE status = 'completed'"
  )
  const totalCompleted = (totalStmt.get() as { count: number }).count

  // 2. Active days (distinct completed_local_date)
  const activeStmt = db.prepare(`
    SELECT COUNT(DISTINCT completed_local_date) as count
    FROM task_occurrences
    WHERE status = 'completed' AND completed_local_date IS NOT NULL
  `)
  const activeDays = (activeStmt.get() as { count: number }).count

  // 3. This week completed (Monday to Sunday)
  const dayOfWeek = dayjs().day() // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1
  const mondayStr = dayjs().subtract(diffToMon, 'day').format('YYYY-MM-DD')
  const sundayStr = dayjs(mondayStr).add(6, 'day').format('YYYY-MM-DD')

  const weekStmt = db.prepare(`
    SELECT COUNT(*) as count
    FROM task_occurrences
    WHERE status = 'completed'
      AND completed_local_date BETWEEN ? AND ?
  `)
  const thisWeekCompleted = (weekStmt.get(mondayStr, sundayStr) as { count: number }).count

  // 4. Heatmap data for the past 365 days
  const startDateStr = dayjs().subtract(364, 'days').format('YYYY-MM-DD')

  const mapStmt = db.prepare(`
    SELECT completed_local_date as date, COUNT(*) as count
    FROM task_occurrences
    WHERE status = 'completed'
      AND completed_local_date BETWEEN ? AND ?
    GROUP BY completed_local_date
  `)
  const rows = mapStmt.all(startDateStr, today) as Array<{ date: string; count: number }>
  const countByDate = new Map<string, number>()
  for (const r of rows) {
    countByDate.set(r.date, r.count)
  }

  const calendarData: ActivitySummary['calendarData'] = []
  let curr = dayjs(startDateStr)
  const end = dayjs(today)

  while (curr.isBefore(end) || curr.isSame(end, 'day')) {
    const dStr = curr.format('YYYY-MM-DD')
    const count = countByDate.get(dStr) || 0

    let level: 0 | 1 | 2 | 3 | 4 = 0
    if (count === 1) {
      level = 1
    } else if (count >= 2 && count <= 3) {
      level = 2
    } else if (count >= 4 && count <= 5) {
      level = 3
    } else if (count >= 6) {
      level = 4
    }

    calendarData.push({
      date: dStr,
      count,
      level
    })

    curr = curr.add(1, 'day')
  }

  return {
    totalCompleted,
    activeDays,
    thisWeekCompleted,
    calendarData
  }
}
