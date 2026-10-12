import React from 'react'
import { Checkbox, Tag as AntTag, Button, Popconfirm, Empty, Tooltip } from 'antd'
import {
  ClockCircleOutlined,
  SyncOutlined,
  EditOutlined,
  DeleteOutlined
} from '@ant-design/icons'
import type { TaskInstance, Tag, Priority } from '@shared/types'

interface TaskListProps {
  tasks: TaskInstance[]
  tags: Tag[]
  onToggleComplete: (task: TaskInstance) => void
  onEdit: (task: TaskInstance) => void
  onDelete: (taskId: string) => void
  emptyText?: string
}

const PRIORITY_MAP: Record<Priority, { label: string; color: string }> = {
  high: { label: '高', color: '#ff4d4f' },
  medium: { label: '中', color: '#fa8c16' },
  low: { label: '低', color: '#52c41a' }
}

export const TaskList: React.FC<TaskListProps> = ({
  tasks,
  tags,
  onToggleComplete,
  onEdit,
  onDelete,
  emptyText = '暂无任务'
}) => {
  if (tasks.length === 0) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} style={{ margin: '48px 0' }} />
  }

  const tagMap = new Map<string, Tag>(tags.map((t) => [t.id, t]))

  return (
    <div className="task-list">
      {tasks.map((task) => {
        const isCompleted = task.status === 'completed'
        const priorityInfo = PRIORITY_MAP[task.priority] || PRIORITY_MAP.medium

        return (
          <div
            key={task.occurrenceKey}
            className={`task-item ${isCompleted ? 'completed' : ''} ${task.isOverdue ? 'overdue' : ''}`}
          >
            <div className="task-main">
              <Checkbox
                checked={isCompleted}
                onChange={() => onToggleComplete(task)}
                style={{ marginTop: 2 }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="task-title">{task.title}</span>

                  <AntTag color={priorityInfo.color} style={{ margin: 0, padding: '0 6px', fontSize: 11 }}>
                    {priorityInfo.label}
                  </AntTag>

                  {task.isRecurring && (
                    <Tooltip title="循环任务">
                      <AntTag
                        icon={<SyncOutlined spin={false} />}
                        color="processing"
                        style={{ margin: 0, padding: '0 6px', fontSize: 11 }}
                      >
                        循环
                      </AntTag>
                    </Tooltip>
                  )}
                </div>

                {task.description && <div className="task-desc">{task.description}</div>}

                <div className="task-meta">
                  {task.deadline && (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: 12,
                        color: task.isOverdue ? '#cf1322' : '#8c959f',
                        fontWeight: task.isOverdue ? 600 : 400
                      }}
                    >
                      <ClockCircleOutlined />
                      <span>{task.deadline}</span>
                      {task.isOverdue && <span style={{ color: '#cf1322' }}>(已逾期)</span>}
                    </span>
                  )}

                  {task.tagIds.map((tagId) => {
                    const tagObj = tagMap.get(tagId)
                    if (!tagObj) return null
                    return (
                      <AntTag
                        key={tagId}
                        color={tagObj.color}
                        style={{ margin: 0, padding: '0 6px', fontSize: 11, borderRadius: 4 }}
                      >
                        {tagObj.name}
                      </AntTag>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="task-actions no-drag">
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                onClick={() => onEdit(task)}
              />
              <Popconfirm
                title="确定要删除此任务吗？"
                description="删除后将不再显示未完成的实例，已完成的记录将被保留用于统计。"
                onConfirm={() => onDelete(task.taskId)}
                okText="删除"
                cancelText="取消"
                okButtonProps={{ danger: true }}
              >
                <Button type="text" size="small" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            </div>
          </div>
        )
      })}
    </div>
  )
}
