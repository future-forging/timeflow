import React, { useEffect, useState, useCallback } from 'react'
import { Button, Tabs, Progress, Space, message, Spin } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'
import { TaskList } from '../components/TaskList'
import type { TaskInstance, Tag, TodayTasksResult } from '@shared/types'

dayjs.locale('zh-cn')

interface TodayPageProps {
  tags: Tag[]
  onOpenCreate: () => void
  onOpenEdit: (task: TaskInstance) => void
  refreshKey: number
  onTaskChanged: () => void
}

export const TodayPage: React.FC<TodayPageProps> = ({
  tags,
  onOpenCreate,
  onOpenEdit,
  refreshKey,
  onTaskChanged
}) => {
  const [data, setData] = useState<TodayTasksResult>({
    pending: [],
    completed: [],
    overdue: [],
    totalToday: 0,
    completedTodayCount: 0
  })
  const [loading, setLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<'pending' | 'completed' | 'overdue'>('pending')

  const loadTodayTasks = useCallback(async () => {
    try {
      setLoading(true)
      const res = await window.api.getTodayTasks()
      setData(res)
    } catch (err: unknown) {
      message.error((err as Error).message || '获取今日任务失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadTodayTasks()
  }, [loadTodayTasks, refreshKey])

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

  const todayStr = dayjs().format('YYYY年M月D日 dddd')
  const completionPercent =
    data.totalToday > 0 ? Math.round((data.completedTodayCount / data.totalToday) * 100) : 0

  return (
    <div className="page-container">
      {/* Top Header */}
      <div className="page-header" style={{ marginBottom: 16 }}>
        <div>
          <h1 className="page-title">今日待办</h1>
          <div className="page-subtitle">{todayStr}</div>
        </div>
        <Space size={16} align="center">
          {data.totalToday > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 180 }}>
              <div style={{ fontSize: 13, color: '#656d76', whiteSpace: 'nowrap' }}>
                已完成 {data.completedTodayCount}/{data.totalToday} ({completionPercent}%)
              </div>
              <Progress
                percent={completionPercent}
                size="small"
                showInfo={false}
                strokeColor="#1677ff"
                style={{ width: 80, margin: 0 }}
              />
            </div>
          )}
          <Button type="primary" icon={<PlusOutlined />} onClick={onOpenCreate}>
            新建任务
          </Button>
        </Space>
      </div>

      {/* Tabs */}
      <Spin spinning={loading}>
        <Tabs
          activeKey={activeTab}
          onChange={(k) => setActiveTab(k as 'pending' | 'completed' | 'overdue')}
          items={[
            {
              key: 'pending',
              label: `待完成 (${data.pending.length})`,
              children: (
                <TaskList
                  tasks={data.pending}
                  tags={tags}
                  onToggleComplete={handleToggleComplete}
                  onEdit={onOpenEdit}
                  onDelete={handleDeleteTask}
                  emptyText="今日无待完成任务，真棒！"
                />
              )
            },
            {
              key: 'overdue',
              label: (
                <span style={{ color: data.overdue.length > 0 ? '#ff4d4f' : undefined }}>
                  已逾期 ({data.overdue.length})
                </span>
              ),
              children: (
                <TaskList
                  tasks={data.overdue}
                  tags={tags}
                  onToggleComplete={handleToggleComplete}
                  onEdit={onOpenEdit}
                  onDelete={handleDeleteTask}
                  emptyText="暂无逾期任务"
                />
              )
            },
            {
              key: 'completed',
              label: `已完成 (${data.completed.length})`,
              children: (
                <TaskList
                  tasks={data.completed}
                  tags={tags}
                  onToggleComplete={handleToggleComplete}
                  onEdit={onOpenEdit}
                  onDelete={handleDeleteTask}
                  emptyText="今日尚未完成任务"
                />
              )
            }
          ]}
        />
      </Spin>
    </div>
  )
}
