import React, { useEffect, useState, useCallback, useMemo } from 'react'
import { Tabs, Button, Space, message, Spin, Badge } from 'antd'
import { PlusOutlined, EditOutlined } from '@ant-design/icons'
import { TaskList } from '../components/TaskList'
import { TagEditModal } from '../components/TagEditModal'
import type { TaskInstance, Tag, TagTasksResult } from '@shared/types'

interface TagPageProps {
  tag: Tag
  allTags: Tag[]
  refreshKey: number
  onOpenCreate: (prefillTagId?: string) => void
  onOpenEdit: (task: TaskInstance) => void
  onTaskChanged: () => void
  onTagUpdated: (updatedTag: Tag) => void
  onTagDeleted: (deletedTagId: string) => void
}

export const TagPage: React.FC<TagPageProps> = ({
  tag,
  allTags,
  refreshKey,
  onOpenCreate,
  onOpenEdit,
  onTaskChanged,
  onTagUpdated,
  onTagDeleted
}) => {
  const [data, setData] = useState<TagTasksResult>({
    pending: [],
    completed: [],
    overdue: []
  })
  const [loading, setLoading] = useState(false)
  const [activeTabKey, setActiveTabKey] = useState<'pending' | 'completed' | 'overdue'>('pending')
  const [editModalOpen, setEditModalOpen] = useState(false)

  const loadTagTasks = useCallback(async () => {
    try {
      setLoading(true)
      const res = await window.api.getTagTasks(tag.id)
      setData(res)
    } catch (err: unknown) {
      message.error((err as Error).message || '获取标签任务失败')
    } finally {
      setLoading(false)
    }
  }, [tag.id])

  useEffect(() => {
    loadTagTasks()
  }, [loadTagTasks, refreshKey])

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

  const totalTasks = useMemo(() => {
    return data.pending.length + data.completed.length + data.overdue.length
  }, [data])

  const tabItems = [
    {
      key: 'pending',
      label: (
        <span>
          待完成{' '}
          <Badge
            count={data.pending.length}
            overflowCount={99}
            style={{
              backgroundColor: '#1677ff',
              marginLeft: 4,
              fontSize: 11
            }}
          />
        </span>
      ),
      children: (
        <TaskList
          tasks={data.pending}
          tags={allTags}
          onToggleComplete={handleToggleComplete}
          onEdit={onOpenEdit}
          onDelete={handleDeleteTask}
          emptyText="暂无待完成任务"
        />
      )
    },
    {
      key: 'overdue',
      label: (
        <span>
          已逾期{' '}
          <Badge
            count={data.overdue.length}
            overflowCount={99}
            style={{
              backgroundColor: data.overdue.length > 0 ? '#ff4d4f' : '#d9d9d9',
              marginLeft: 4,
              fontSize: 11
            }}
          />
        </span>
      ),
      children: (
        <TaskList
          tasks={data.overdue}
          tags={allTags}
          onToggleComplete={handleToggleComplete}
          onEdit={onOpenEdit}
          onDelete={handleDeleteTask}
          emptyText="无逾期任务，太棒了！"
        />
      )
    },
    {
      key: 'completed',
      label: (
        <span>
          已完成{' '}
          <Badge
            count={data.completed.length}
            overflowCount={99}
            style={{
              backgroundColor: '#52c41a',
              marginLeft: 4,
              fontSize: 11
            }}
          />
        </span>
      ),
      children: (
        <TaskList
          tasks={data.completed}
          tags={allTags}
          onToggleComplete={handleToggleComplete}
          onEdit={onOpenEdit}
          onDelete={handleDeleteTask}
          emptyText="暂无已完成任务"
        />
      )
    }
  ]

  return (
    <div className="page-container">
      {/* Header */}
      <div className="page-header" style={{ marginBottom: 16 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              style={{
                width: 14,
                height: 14,
                borderRadius: '50%',
                backgroundColor: tag.color || '#1677ff',
                display: 'inline-block'
              }}
            />
            <h1 className="page-title" style={{ margin: 0 }}>
              {tag.name}
            </h1>
          </div>
          <div className="page-subtitle" style={{ marginTop: 4 }}>
            共 {totalTasks} 项任务 · 已完成 {data.completed.length} 项
          </div>
        </div>

        <Space>
          <Button
            icon={<EditOutlined />}
            onClick={() => setEditModalOpen(true)}
          >
            编辑标签
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => onOpenCreate(tag.id)}
          >
            新建任务
          </Button>
        </Space>
      </div>

      {/* Tabs */}
      <Spin spinning={loading}>
        <Tabs
          activeKey={activeTabKey}
          onChange={(key) => setActiveTabKey(key as 'pending' | 'completed' | 'overdue')}
          items={tabItems}
          destroyInactiveTabPane
        />
      </Spin>

      {/* Tag Edit Modal */}
      <TagEditModal
        open={editModalOpen}
        tag={tag}
        onClose={() => setEditModalOpen(false)}
        onSaved={onTagUpdated}
        onDeleted={onTagDeleted}
      />
    </div>
  )
}
