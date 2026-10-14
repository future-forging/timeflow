import React, { useEffect, useState } from 'react'
import {
  Drawer,
  Form,
  Input,
  Radio,
  DatePicker,
  TimePicker,
  Select,
  Switch,
  InputNumber,
  Button,
  Space,
  Checkbox,
  Divider,
  ColorPicker,
  Tooltip,
  message,
  Alert,
  Modal
} from 'antd'
import { PlusOutlined, SoundOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { SOUND_OPTIONS, playReminderSound } from '../utils/sound'
import type {
  CreateTaskInput,
  Priority,
  RecurringUpdateScope,
  RepeatEndType,
  RepeatType,
  Tag,
  TaskInstance,
  UpdateTaskInput,
  WeekdayCode
} from '@shared/types'

interface TaskDrawerProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  task?: TaskInstance | null
  initialDate?: string | null
  initialTagId?: string | null
  tags: Tag[]
  onRefreshTags: () => void
  onDelete?: (taskId: string) => void
}

const PRESET_COLORS = [
  '#1677ff',
  '#52c41a',
  '#fa8c16',
  '#722ed1',
  '#eb2f96',
  '#13c2c2',
  '#faad14',
  '#f5222d',
  '#2f54eb',
  '#a0d911',
  '#fa541c',
  '#08979c',
  '#391085',
  '#d4380d'
]

const WEEKDAY_OPTIONS: Array<{ label: string; value: WeekdayCode }> = [
  { label: '周一', value: 'MO' },
  { label: '周二', value: 'TU' },
  { label: '周三', value: 'WE' },
  { label: '周四', value: 'TH' },
  { label: '周五', value: 'FR' },
  { label: '周六', value: 'SA' },
  { label: '周日', value: 'SU' }
]

export const TaskDrawer: React.FC<TaskDrawerProps> = ({
  open,
  onClose,
  onSaved,
  task,
  initialDate,
  initialTagId,
  tags,
  onRefreshTags
}) => {
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)
  const [newTagName, setNewTagName] = useState('')
  const [newTagColor, setNewTagColor] = useState(PRESET_COLORS[0])
  const [recurringModalVisible, setRecurringModalVisible] = useState(false)
  const [recurringScope, setRecurringScope] = useState<RecurringUpdateScope>('this_instance')
  const [pendingPayload, setPendingPayload] = useState<UpdateTaskInput | null>(null)

  // Watch form fields for dynamic visibility and validations
  const repeatType = Form.useWatch('repeat_type', form)
  const repeatEndType = Form.useWatch('repeat_end_type', form)
  const deadlineTime = Form.useWatch('deadline_time', form)
  const reminderEnabled = Form.useWatch('reminder_enabled', form)

  useEffect(() => {
    if (open) {
      if (task) {
        // Edit mode
        form.setFieldsValue({
          title: task.title,
          description: task.description || '',
          priority: task.priority,
          planned_date: dayjs(task.plannedDate),
          deadline_date: task.deadlineDate ? dayjs(task.deadlineDate) : null,
          deadline_time: task.deadlineTime ? dayjs(task.deadlineTime, 'HH:mm') : null,
          tag_ids: task.tagIds || [],
          repeat_type: task.repeatType || 'none',
          repeat_weekdays: ['MO', 'WE', 'FR'],
          repeat_end_type: 'never',
          repeat_end_date: null,
          repeat_count: 7,
          reminder_enabled: task.reminderEnabled || false,
          remind_before_minutes: task.remindBeforeMinutes ?? 0,
          reminder_sound: task.reminderSound || 'chime'
        })
      } else {
        // Create mode
        const defaultDate = initialDate ? dayjs(initialDate) : dayjs()
        form.setFieldsValue({
          title: '',
          description: '',
          priority: 'medium',
          planned_date: defaultDate,
          deadline_date: null,
          deadline_time: null,
          tag_ids: initialTagId ? [initialTagId] : [],
          repeat_type: 'none',
          repeat_weekdays: ['MO', 'WE', 'FR'],
          repeat_end_type: 'never',
          repeat_end_date: null,
          repeat_count: 7,
          reminder_enabled: false,
          remind_before_minutes: 0,
          reminder_sound: 'chime'
        })
      }
    }
  }, [open, task, initialDate, initialTagId, form])

  // If deadline time is removed, turn off reminder automatically
  useEffect(() => {
    if (!deadlineTime && reminderEnabled) {
      form.setFieldValue('reminder_enabled', false)
    }
  }, [deadlineTime, reminderEnabled, form])

  const handleCreateTag = async () => {
    const trimmed = newTagName.trim()
    if (!trimmed) {
      message.warning('请输入标签名称')
      return
    }

    try {
      const created = await window.api.createTag(trimmed, newTagColor)
      onRefreshTags()
      const currentTags = form.getFieldValue('tag_ids') || []
      form.setFieldValue('tag_ids', [...currentTags, created.id])
      setNewTagName('')
      message.success(`标签「${created.name}」创建成功`)
    } catch (err: unknown) {
      message.error((err as Error).message || '创建标签失败')
    }
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      setSubmitting(true)

      const plannedDateStr = values.planned_date.format('YYYY-MM-DD')
      const deadlineDateStr = values.deadline_date ? values.deadline_date.format('YYYY-MM-DD') : null
      const deadlineTimeStr = values.deadline_time ? values.deadline_time.format('HH:mm') : null

      const repeatEndTypeVal = values.repeat_end_type as RepeatEndType
      const repeatEndDateStr =
        repeatEndTypeVal === 'until' && values.repeat_end_date
          ? values.repeat_end_date.format('YYYY-MM-DD')
          : null
      const repeatCountVal = repeatEndTypeVal === 'count' ? Number(values.repeat_count) : null

      const commonPayload = {
        title: values.title.trim(),
        description: values.description ? values.description.trim() : null,
        priority: values.priority as Priority,
        planned_date: plannedDateStr,
        deadline_date: values.repeat_type === 'none' ? deadlineDateStr : null,
        deadline_time: deadlineTimeStr,
        repeat_type: values.repeat_type as RepeatType,
        repeat_interval: 1,
        repeat_weekdays: values.repeat_type === 'weekly' ? values.repeat_weekdays : null,
        repeat_end_type: repeatEndTypeVal,
        repeat_end_date: repeatEndDateStr,
        repeat_count: repeatCountVal,
        reminder_enabled: !!values.reminder_enabled,
        remind_before_minutes: values.reminder_enabled ? Number(values.remind_before_minutes) : null,
        reminder_sound: values.reminder_enabled ? (values.reminder_sound || 'chime') : null,
        tag_ids: values.tag_ids || []
      }

      if (task) {
        if (task.isRecurring) {
          setPendingPayload(commonPayload as UpdateTaskInput)
          setRecurringScope('this_instance')
          setRecurringModalVisible(true)
          return
        }
        await window.api.updateTask(task.taskId, commonPayload as UpdateTaskInput)
        message.success('任务更新成功')
      } else {
        await window.api.createTask(commonPayload as CreateTaskInput)
        message.success('任务创建成功')
      }

      onSaved()
      onClose()
    } catch (err: unknown) {
      if ((err as { errorFields?: unknown }).errorFields) {
        return // validation error
      }
      message.error((err as Error).message || '保存任务失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleConfirmRecurringSave = async () => {
    if (!task || !pendingPayload) return
    try {
      setSubmitting(true)
      const updatePayload: UpdateTaskInput = {
        ...pendingPayload,
        scope: recurringScope,
        occurrence_date: task.occurrenceDate
      }
      await window.api.updateTask(task.taskId, updatePayload)
      setRecurringModalVisible(false)
      setPendingPayload(null)
      message.success('循环任务更新成功')
      onSaved()
      onClose()
    } catch (err: unknown) {
      message.error((err as Error).message || '保存任务失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Drawer
      title={task ? '编辑任务' : '新建任务'}
      placement="right"
      width={480}
      open={open}
      onClose={onClose}
      destroyOnClose
      extra={
        <Space>
          <Button onClick={onClose}>取消</Button>
          <Button type="primary" loading={submitting} onClick={handleSubmit}>
            保存
          </Button>
        </Space>
      }
      footer={
        task?.completedAt ? (
          <div style={{ textAlign: 'right', fontSize: 12, color: '#8c959f' }}>
            已于 {dayjs(task.completedAt).format('YYYY-MM-DD HH:mm')} 完成
          </div>
        ) : null
      }
    >
      <Form form={form} layout="vertical" requiredMark={false}>
        {/* Title */}
        <Form.Item
          name="title"
          label="任务名称"
          rules={[{ required: true, message: '请输入任务名称' }]}
        >
          <Input placeholder="输入任务名称..." maxLength={100} />
        </Form.Item>

        {/* Description */}
        <Form.Item name="description" label="任务说明">
          <Input.TextArea placeholder="补充说明、要点或备注..." rows={3} maxLength={500} />
        </Form.Item>

        {/* Priority */}
        <Form.Item name="priority" label="优先级">
          <Radio.Group buttonStyle="solid">
            <Radio.Button value="low">低</Radio.Button>
            <Radio.Button value="medium">中</Radio.Button>
            <Radio.Button value="high">高</Radio.Button>
          </Radio.Group>
        </Form.Item>

        {/* Planned Date */}
        <Form.Item
          name="planned_date"
          label={repeatType === 'none' ? '计划日期' : '首次执行/规则开始日期'}
          rules={[{ required: true, message: '请选择日期' }]}
        >
          <DatePicker style={{ width: '100%' }} />
        </Form.Item>

        {/* Deadline: for single task date + time; for recurring task time only */}
        <div style={{ display: 'flex', gap: 12 }}>
          {repeatType === 'none' && (
            <Form.Item name="deadline_date" label="截止日期" style={{ flex: 1 }}>
              <DatePicker style={{ width: '100%' }} placeholder="可选截止日期" />
            </Form.Item>
          )}

          <Form.Item
            name="deadline_time"
            label={repeatType === 'none' ? '截止时刻' : '每次执行截止时刻'}
            style={{ flex: 1 }}
          >
            <TimePicker format="HH:mm" style={{ width: '100%' }} placeholder="可选 HH:mm" />
          </Form.Item>
        </div>

        {/* Tags with inline creator and custom color picker */}
        <Form.Item name="tag_ids" label="标签">
          <Select
            mode="multiple"
            placeholder="选择或创建标签"
            style={{ width: '100%' }}
            options={tags.map((t) => ({ label: t.name, value: t.id }))}
            dropdownRender={(menu) => (
              <>
                {menu}
                <Divider style={{ margin: '8px 0' }} />
                <div style={{ padding: '4px 8px 8px 8px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Input
                      size="small"
                      placeholder="新标签名称"
                      value={newTagName}
                      onChange={(e) => setNewTagName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleCreateTag()
                        }
                      }}
                      style={{ flex: 1 }}
                    />
                    <Tooltip title="自定义颜色">
                      <ColorPicker
                        value={newTagColor}
                        onChangeComplete={(color) => setNewTagColor(color.toHexString())}
                        size="small"
                      />
                    </Tooltip>
                    <Button size="small" type="primary" icon={<PlusOutlined />} onClick={handleCreateTag}>
                      添加
                    </Button>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12, color: '#8c959f' }}>推荐色:</span>
                    {PRESET_COLORS.map((c) => (
                      <span
                        key={c}
                        onClick={() => setNewTagColor(c)}
                        style={{
                          width: 16,
                          height: 16,
                          borderRadius: '50%',
                          backgroundColor: c,
                          cursor: 'pointer',
                          boxSizing: 'border-box',
                          border:
                            newTagColor.toLowerCase() === c.toLowerCase()
                              ? '2px solid #1f2328'
                              : '1px solid rgba(0,0,0,0.1)'
                        }}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}
          />
        </Form.Item>

        <Divider style={{ margin: '16px 0' }} />

        {/* Recurrence Rule */}
        <Form.Item name="repeat_type" label="重复规则">
          <Select
            options={[
              { label: '不重复', value: 'none' },
              { label: '每天', value: 'daily' },
              { label: '工作日 (周一至周五)', value: 'weekdays' },
              { label: '每周', value: 'weekly' },
              { label: '每月', value: 'monthly' }
            ]}
          />
        </Form.Item>

        {/* Weekly weekdays selection */}
        {repeatType === 'weekly' && (
          <Form.Item
            name="repeat_weekdays"
            label="选择重复星期"
            rules={[{ required: true, message: '请至少选择一个星期' }]}
          >
            <Checkbox.Group options={WEEKDAY_OPTIONS} />
          </Form.Item>
        )}

        {/* Recurrence End Conditions */}
        {repeatType !== 'none' && (
          <>
            <Form.Item name="repeat_end_type" label="重复结束条件">
              <Radio.Group>
                <Radio value="never">永不结束</Radio>
                <Radio value="until">指定日期结束</Radio>
                <Radio value="count">执行指定次数后结束</Radio>
              </Radio.Group>
            </Form.Item>

            {repeatEndType === 'until' && (
              <Form.Item
                name="repeat_end_date"
                label="结束日期"
                rules={[{ required: true, message: '请选择结束日期' }]}
              >
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            )}

            {repeatEndType === 'count' && (
              <Form.Item
                name="repeat_count"
                label="重复次数"
                rules={[{ required: true, message: '请输入重复次数' }]}
              >
                <InputNumber min={1} max={365} style={{ width: '100%' }} />
              </Form.Item>
            )}
          </>
        )}

        <Divider style={{ margin: '16px 0' }} />

        {/* Reminder settings */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div>
            <div style={{ fontWeight: 500, fontSize: 14 }}>开启提醒</div>
            <div style={{ fontSize: 12, color: '#8c959f' }}>到达指定时间前弹出系统通知</div>
          </div>
          <Form.Item name="reminder_enabled" valuePropName="checked" noStyle>
            <Switch disabled={!deadlineTime} />
          </Form.Item>
        </div>

        {!deadlineTime && (
          <Alert
            type="info"
            showIcon
            message="设置截止时刻后方可开启提醒功能"
            style={{ marginBottom: 16 }}
          />
        )}

        {reminderEnabled && deadlineTime && (
          <>
            <Form.Item name="remind_before_minutes" label="提前多久提醒">
              <Select
                options={[
                  { label: '准点提醒', value: 0 },
                  { label: '提前 5 分钟', value: 5 },
                  { label: '提前 10 分钟', value: 10 },
                  { label: '提前 15 分钟', value: 15 },
                  { label: '提前 30 分钟', value: 30 },
                  { label: '提前 60 分钟', value: 60 }
                ]}
              />
            </Form.Item>

            <Form.Item label="提示音效">
              <Space.Compact style={{ width: '100%' }}>
                <Form.Item name="reminder_sound" noStyle>
                  <Select
                    style={{ flex: 1 }}
                    options={SOUND_OPTIONS.map((s) => ({
                      label: `${s.label} (${s.description})`,
                      value: s.value
                    }))}
                  />
                </Form.Item>
                <Button
                  icon={<SoundOutlined />}
                  onClick={() => {
                    const currentSound = form.getFieldValue('reminder_sound') || 'chime'
                    playReminderSound(currentSound)
                  }}
                >
                  试听
                </Button>
              </Space.Compact>
            </Form.Item>
          </>
        )}
      </Form>
    </Drawer>

    <Modal
      title="循环任务修改确认"
      open={recurringModalVisible}
      onCancel={() => {
        setRecurringModalVisible(false)
        setPendingPayload(null)
      }}
      onOk={handleConfirmRecurringSave}
      okText="确定保存"
      cancelText="取消"
      destroyOnClose
      confirmLoading={submitting}
    >
      <p style={{ color: '#57606a', marginBottom: 16 }}>
        您正在编辑一个循环任务。请选择本次修改的影响范围：
      </p>
      <Radio.Group
        value={recurringScope}
        onChange={(e) => setRecurringScope(e.target.value)}
        style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}
      >
        <Radio value="this_instance">
          <div>
            <span style={{ fontWeight: 600 }}>仅修改本次任务 ({task?.occurrenceDate})</span>
            <div style={{ fontSize: 12, color: '#8c959f', marginTop: 2 }}>
              只更新当前日期的具体内容/说明，历史已完成记录与未来计划不受影响（推荐）
            </div>
          </div>
        </Radio>
        <Radio value="this_and_following">
          <div>
            <span style={{ fontWeight: 600 }}>修改本次及后续所有任务</span>
            <div style={{ fontSize: 12, color: '#8c959f', marginTop: 2 }}>
              从 {task?.occurrenceDate} 开始应用新内容，之前的历史记录完整保留
            </div>
          </div>
        </Radio>
        <Radio value="all">
          <div>
            <span style={{ fontWeight: 600 }}>修改全部任务（含过去所有历史）</span>
            <div style={{ fontSize: 12, color: '#8c959f', marginTop: 2 }}>
              全局统一更新该循环任务的所有历史与未来记录
            </div>
          </div>
        </Radio>
      </Radio.Group>
    </Modal>
    </>
  )
}
