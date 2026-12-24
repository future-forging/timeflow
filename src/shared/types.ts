export type Priority = 'low' | 'medium' | 'high'

export type RepeatType = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly'

export type RepeatEndType = 'never' | 'until' | 'count'

export type OccurrenceStatus = 'pending' | 'completed' | 'skipped'

export type WeekdayCode = 'MO' | 'TU' | 'WE' | 'TH' | 'FR' | 'SA' | 'SU'

export interface Tag {
  id: string
  name: string
  color: string
  created_at_utc: string
}

export interface TaskRecord {
  id: string
  title: string
  description: string | null
  priority: Priority
  planned_date: string // YYYY-MM-DD
  deadline_date: string | null // YYYY-MM-DD
  deadline_time: string | null // HH:mm
  time_zone: string
  repeat_type: RepeatType
  repeat_interval: number
  repeat_weekdays: string | null // JSON string of WeekdayCode[]
  repeat_end_type: RepeatEndType
  repeat_end_date: string | null // YYYY-MM-DD
  repeat_count: number | null
  effective_until_date: string | null // YYYY-MM-DD
  reminder_enabled: number // 0 or 1
  remind_before_minutes: number | null
  reminder_sound?: string | null
  created_at_utc: string
  updated_at_utc: string
  deleted_at_utc: string | null
}

export type RecurringUpdateScope = 'this_instance' | 'this_and_following' | 'all'

export interface TaskOccurrenceRecord {
  task_id: string
  occurrence_date: string // YYYY-MM-DD
  status: OccurrenceStatus
  completed_at_utc: string | null
  completed_local_date: string | null // YYYY-MM-DD
  reminded_at_utc: string | null
  description_override?: string | null
  title_override?: string | null
  updated_at_utc: string
}

export interface TaskInstance {
  taskId: string
  occurrenceDate: string // YYYY-MM-DD
  occurrenceKey: string // `${taskId}_${occurrenceDate}`
  title: string
  description: string | null
  descriptionOverride?: string | null
  titleOverride?: string | null
  priority: Priority
  plannedDate: string
  deadlineDate: string | null
  deadlineTime: string | null
  deadline: string | null
  tagIds: string[]
  isRecurring: boolean
  repeatType: RepeatType
  status: OccurrenceStatus
  completedAt: string | null
  completedLocalDate: string | null
  isOverdue: boolean
  reminderEnabled: boolean
  remindBeforeMinutes: number | null
  reminderSound?: string | null
}

export interface CreateTaskInput {
  title: string
  description?: string | null
  priority: Priority
  planned_date: string
  deadline_date?: string | null
  deadline_time?: string | null
  time_zone?: string
  repeat_type: RepeatType
  repeat_interval?: number
  repeat_weekdays?: WeekdayCode[] | null
  repeat_end_type?: RepeatEndType
  repeat_end_date?: string | null
  repeat_count?: number | null
  reminder_enabled?: boolean
  remind_before_minutes?: number | null
  reminder_sound?: string | null
  tag_ids?: string[]
}

export interface UpdateTaskInput {
  title?: string
  description?: string | null
  priority?: Priority
  planned_date?: string
  deadline_date?: string | null
  deadline_time?: string | null
  time_zone?: string
  repeat_type?: RepeatType
  repeat_interval?: number
  repeat_weekdays?: WeekdayCode[] | null
  repeat_end_type?: RepeatEndType
  repeat_end_date?: string | null
  repeat_count?: number | null
  reminder_enabled?: boolean
  remind_before_minutes?: number | null
  reminder_sound?: string | null
  tag_ids?: string[]
  scope?: RecurringUpdateScope
  occurrence_date?: string
}

export interface ActivitySummary {
  totalCompleted: number
  activeDays: number
  thisWeekCompleted: number
  calendarData: Array<{
    date: string
    count: number
    level: 0 | 1 | 2 | 3 | 4
  }>
}

export interface TodayTasksResult {
  pending: TaskInstance[]
  completed: TaskInstance[]
  overdue: TaskInstance[]
  totalToday: number
  completedTodayCount: number
}

export interface TagTasksResult {
  pending: TaskInstance[]
  completed: TaskInstance[]
  overdue: TaskInstance[]
}

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'

export interface UpdateState {
  phase: UpdatePhase
  currentVersion: string
  latestVersion?: string
  releaseNotes?: string
  releaseDate?: string
  progress?: number
  bytesPerSecond?: number
  transferred?: number
  total?: number
  errorMessage?: string
  canAutoUpdate: boolean
  isSignatureError?: boolean
}

export interface ElectronApi {
  getTaskInstances: (startDate: string, endDate: string, tagIds?: string[]) => Promise<TaskInstance[]>
  getTodayTasks: (tagIds?: string[]) => Promise<TodayTasksResult>
  getTagTasks: (tagId: string) => Promise<TagTasksResult>
  createTask: (input: CreateTaskInput) => Promise<TaskRecord>
  updateTask: (taskId: string, input: UpdateTaskInput) => Promise<TaskRecord>
  completeTask: (taskId: string, occurrenceDate: string) => Promise<boolean>
  undoCompleteTask: (taskId: string, occurrenceDate: string) => Promise<boolean>
  deleteTask: (taskId: string) => Promise<boolean>
  listTags: () => Promise<Tag[]>
  createTag: (name: string, color: string) => Promise<Tag>
  updateTag: (id: string, name: string, color: string) => Promise<Tag>
  deleteTag: (id: string) => Promise<boolean>
  getActivitySummary: () => Promise<ActivitySummary>
  onInAppNotification: (callback: (payload: { title: string; deadline: string; sound?: string | null }) => void) => () => void
  getAppVersion: () => Promise<string>
  getUpdateState: () => Promise<UpdateState>
  checkForUpdates: () => Promise<UpdateState>
  downloadUpdate: () => Promise<boolean>
  quitAndInstallUpdate: () => Promise<void>
  openReleasesPage: () => Promise<void>
  openExternalUrl: (url: string) => Promise<void>
  onUpdateStatusChange: (callback: (state: UpdateState) => void) => () => void
  onOpenUpdateModal: (callback: () => void) => () => void
}
