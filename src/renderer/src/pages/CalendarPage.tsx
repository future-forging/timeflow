import React, { useEffect, useState, useCallback, useMemo } from 'react'
import {
  Calendar,
  Button,
  Select,
  Space,
  message,
  Spin,
  Tooltip,
  Modal
} from 'antd'
import {
  LeftOutlined,
  RightOutlined,
  PlusOutlined
} from '@ant-design/icons'
import dayjs, { Dayjs } from 'dayjs'
import { TaskList } from '../components/TaskList'
import type { TaskInstance, Tag } from '@shared/types'

interface CalendarPageProps {
  tags: Tag[]
  onOpenCreate: (prefillDate?: string) => void
  onOpenEdit: (task: TaskInstance) => void
  refreshKey: number
  onTaskChanged: () => void
}

export const CalendarPage: React.FC<CalendarPageProps> = ({
  tags,
  onOpenCreate,
  onOpenEdit,
  refreshKey,
  onTaskChanged
}) => {
  const [currentDate, setCurrentDate] = useState<Dayjs>(dayjs())
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([])
  const [instances, setInstances] = useState<TaskInstance[]>([])
  const [loading, setLoading] = useState(false)
  const [selectedDayModal, setSelectedDayModal] = useState<{ date: string; tasks: TaskInstance[] } | null>(null)

  // Calculate query range based on current month with margin days
  const { startDateStr, endDateStr } = useMemo(() => {
    const startOfMonth = currentDate.startOf('month')
    const endOfMonth = currentDate.endOf('month')
    return {
      startDateStr: startOfMonth.subtract(7, 'day').format('YYYY-MM-DD'),
      endDateStr: endOfMonth.add(7, 'day').format('YYYY-MM-DD')
    }
  }, [currentDate])

  const loadInstances = useCallback(async () => {
    try {
      setLoading(true)
      const res = await window.api.getTaskInstances(
        startDateStr,
        endDateStr,
        selectedTagIds.length > 0 ? selectedTagIds : undefined
      )
      setInstances(res)
    } catch (err: unknown) {
      message.error((err as Error).message || '获取日历任务失败')
    } finally {
      setLoading(false)
    }
  }, [startDateStr, endDateStr, selectedTagIds])

  useEffect(() => {
    loadInstances()
  }, [loadInstances, refreshKey])

  // Group instances by occurrence date
  const instancesByDate = useMemo(() => {
    const map = new Map<string, TaskInstance[]>()
    for (const inst of instances) {
      const list = map.get(inst.occurrenceDate) || []
      list.push(inst)
      map.set(inst.occurrenceDate, list)
    }
    return map
  }, [instances])

  const handleToggleComplete = async (task: TaskInstance) => {
    try {
      if (task.status === 'completed') {
        await window.api.undoCompleteTask(task.taskId, task.occurrenceDate)
        message.info('已撤销完成')
      } else {
        await window.api.completeTask(task.taskId, task.occurrenceDate)
        message.success('已完成任务')
      }
      onTaskChanged()
    } catch (err: unknown) {
      message.error((err as Error).message || '操作失败')
    }
  }

  const handleDeleteTask = async (taskId: string) => {
    try {
      await window.api.deleteTask(taskId)
      message.success('任务已删除')
      onTaskChanged()
    } catch (err: unknown) {
      message.error((err as Error).message || '删除失败')
    }
  }

  // Navigation handlers
  const handlePrev = () => {
    setCurrentDate((d) => d.subtract(1, 'month'))
  }

  const handleNext = () => {
    setCurrentDate((d) => d.add(1, 'month'))
  }

  const handleToday = () => {
    setCurrentDate(dayjs())
  }

  // Header Title
  const navTitle = useMemo(() => {
    return currentDate.format('YYYY年 M月')
  }, [currentDate])

  // Month cell renderer
  const dateCellRender = (value: Dayjs) => {
    const dStr = value.format('YYYY-MM-DD')
    const dayTasks = instancesByDate.get(dStr) || []

    const maxItems = 3
    const hasMore = dayTasks.length > maxItems
    const displayTasks = hasMore ? dayTasks.slice(0, 2) : dayTasks
    const extraCount = dayTasks.length - 2

    return (
      <div
        className="calendar-cell-content"
        style={{ minHeight: 65, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}
        onClick={() => {
          if (dayTasks.length > 0) {
            setSelectedDayModal({ date: dStr, tasks: dayTasks })
          }
        }}
        onDoubleClick={(e) => {
          e.stopPropagation()
          onOpenCreate(dStr)
        }}
      >
        <div className="calendar-cell-tasks" style={{ flex: 1, overflow: 'hidden' }}>
          {displayTasks.map((t) => {
            const isCompleted = t.status === 'completed'
            const priorityColor =
              t.priority === 'high' ? '#ff4d4f' : t.priority === 'medium' ? '#fa8c16' : '#52c41a'

            return (
              <Tooltip
                key={t.occurrenceKey}
                title={
                  <div style={{ maxWidth: 220, fontSize: 12 }}>
                    <div style={{ fontWeight: 600, marginBottom: 2 }}>{t.title}</div>
                    {t.deadlineTime && (
                      <div style={{ color: '#bae0ff', marginBottom: 2 }}>
                        时间：{t.deadlineTime}
                      </div>
                    )}
                    {t.description && (
                      <div style={{ color: '#d9d9d9', whiteSpace: 'pre-wrap', maxHeight: 80, overflowY: 'auto' }}>
                        {t.description}
                      </div>
                    )}
                    <div style={{ fontSize: 10, color: '#8c8c8c', marginTop: 4 }}>点击编辑任务</div>
                  </div>
                }
                mouseEnterDelay={0.2}
              >
                <div
                  className={`calendar-task-pill ${isCompleted ? 'completed' : ''} ${
                    t.isOverdue ? 'overdue' : ''
                  }`}
                  style={{
                    borderLeft: `3px solid ${priorityColor}`,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4
                  }}
                  onClick={(e) => {
                    e.stopPropagation()
                    onOpenEdit(t)
                  }}
                >
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      flex: 1
                    }}
                  >
                    {t.title}
                  </span>
                </div>
              </Tooltip>
            )
          })}
          {hasMore && (
            <div
              className="calendar-more-pill"
              style={{
                fontSize: 11,
                color: '#1677ff',
                backgroundColor: '#f0f7ff',
                borderRadius: 4,
                padding: '1px 6px',
                cursor: 'pointer',
                textAlign: 'center',
                fontWeight: 500,
                marginTop: 2
              }}
              onClick={(e) => {
                e.stopPropagation()
                setSelectedDayModal({ date: dStr, tasks: dayTasks })
              }}
            >
              +{extraCount} 项更多...
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="page-container" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Top Header & Controls */}
      <div className="page-header" style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Space size={8}>
            <Button size="small" icon={<LeftOutlined />} onClick={handlePrev} />
            <Button size="small" onClick={handleToday}>
              今天
            </Button>
            <Button size="small" icon={<RightOutlined />} onClick={handleNext} />
          </Space>
          <span style={{ fontSize: 16, fontWeight: 600, color: '#1f2328' }}>{navTitle}</span>
        </div>

        <Space size={12}>
          <Select
            mode="multiple"
            allowClear
            placeholder="筛选标签"
            style={{ minWidth: 160, maxWidth: 260 }}
            value={selectedTagIds}
            onChange={(val) => setSelectedTagIds(val)}
            options={tags.map((t) => ({
              label: (
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      backgroundColor: t.color,
                      display: 'inline-block'
                    }}
                  />
                  {t.name}
                </span>
              ),
              value: t.id
            }))}
          />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => onOpenCreate(currentDate.format('YYYY-MM-DD'))}
          >
            新建任务
          </Button>
        </Space>
      </div>

      {/* Main View Area: Month Calendar (Full Width) */}
      <Spin spinning={loading} style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div
          style={{
            flex: 1,
            backgroundColor: '#ffffff',
            borderRadius: 8,
            border: '1px solid #edf0f2',
            padding: '8px 12px',
            overflowY: 'auto'
          }}
        >
          <Calendar
            value={currentDate}
            onSelect={(date, info) => {
              if (info.source === 'year' || info.source === 'month') {
                setCurrentDate(date)
              }
            }}
            cellRender={(current, info) => {
              if (info.type === 'date') return dateCellRender(current)
              return info.originNode
            }}
            headerRender={() => null}
          />
        </div>
      </Spin>

      {/* Day Tasks Detail Modal */}
      <Modal
        open={!!selectedDayModal}
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>{selectedDayModal?.date} 任务清单</span>
            <span style={{ fontSize: 13, color: '#8c959f', fontWeight: 400 }}>
              (共 {selectedDayModal ? (instancesByDate.get(selectedDayModal.date) || []).length : 0} 项)
            </span>
          </div>
        }
        footer={[
          <Button
            key="create"
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              const d = selectedDayModal?.date
              setSelectedDayModal(null)
              onOpenCreate(d)
            }}
          >
            新建此日任务
          </Button>,
          <Button key="close" onClick={() => setSelectedDayModal(null)}>
            关闭
          </Button>
        ]}
        onCancel={() => setSelectedDayModal(null)}
        width={560}
        destroyOnClose
      >
        <div style={{ maxHeight: 420, overflowY: 'auto', paddingRight: 4, marginTop: 12 }}>
          <TaskList
            tasks={selectedDayModal ? (instancesByDate.get(selectedDayModal.date) || []) : []}
            tags={tags}
            onToggleComplete={handleToggleComplete}
            onEdit={(t) => {
              setSelectedDayModal(null)
              onOpenEdit(t)
            }}
            onDelete={handleDeleteTask}
            emptyText="当日无任务"
          />
        </div>
      </Modal>
    </div>
  )
}
