import React, { useEffect, useState } from 'react'
import { Modal, Form, Input, ColorPicker, Button, Space, Popconfirm, message } from 'antd'
import { DeleteOutlined } from '@ant-design/icons'
import type { Tag } from '@shared/types'

interface TagEditModalProps {
  open: boolean
  tag: Tag | null
  onClose: () => void
  onSaved: (tag: Tag) => void
  onDeleted?: (tagId: string) => void
}

export const PRESET_TAG_COLORS = [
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

export const TagEditModal: React.FC<TagEditModalProps> = ({
  open,
  tag,
  onClose,
  onSaved,
  onDeleted
}) => {
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)
  const [selectedColor, setSelectedColor] = useState(PRESET_TAG_COLORS[0])

  useEffect(() => {
    if (open) {
      if (tag) {
        form.setFieldsValue({
          name: tag.name,
          color: tag.color
        })
        setSelectedColor(tag.color)
      } else {
        form.setFieldsValue({
          name: '',
          color: PRESET_TAG_COLORS[0]
        })
        setSelectedColor(PRESET_TAG_COLORS[0])
      }
    }
  }, [open, tag, form])

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      setSubmitting(true)

      const name = values.name.trim()
      const color = selectedColor

      if (tag) {
        // Edit tag
        const updated = await window.api.updateTag(tag.id, name, color)
        message.success('标签更新成功')
        onSaved(updated)
      } else {
        // Create tag
        const created = await window.api.createTag(name, color)
        message.success('标签创建成功')
        onSaved(created)
      }
      onClose()
    } catch (err: unknown) {
      if ((err as { errorFields?: unknown }).errorFields) {
        return
      }
      message.error((err as Error).message || '保存标签失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!tag) return
    try {
      setSubmitting(true)
      await window.api.deleteTag(tag.id)
      message.success('标签已删除')
      onDeleted?.(tag.id)
      onClose()
    } catch (err: unknown) {
      message.error((err as Error).message || '删除标签失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={tag ? '编辑标签' : '新建标签'}
      onCancel={onClose}
      destroyOnClose
      width={440}
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {tag && onDeleted ? (
            <Popconfirm
              title="确定删除此标签吗？"
              description="删除后仅解除与任务的关联，现有任务不会被删除。"
              onConfirm={handleDelete}
              okText="确定删除"
              cancelText="取消"
              okButtonProps={{ danger: true }}
            >
              <Button danger type="text" icon={<DeleteOutlined />}>
                删除标签
              </Button>
            </Popconfirm>
          ) : (
            <div />
          )}

          <Space>
            <Button onClick={onClose}>取消</Button>
            <Button type="primary" loading={submitting} onClick={handleSubmit}>
              保存
            </Button>
          </Space>
        </div>
      }
    >
      <Form form={form} layout="vertical" requiredMark={false} style={{ marginTop: 16 }}>
        <Form.Item
          name="name"
          label="标签名称"
          rules={[{ required: true, message: '请输入标签名称' }]}
        >
          <Input placeholder="输入标签名称，如：工作、学习、健身..." maxLength={20} showCount />
        </Form.Item>

        <Form.Item label="选择颜色">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* Curated color palette */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {PRESET_TAG_COLORS.map((c) => {
                const isSelected = selectedColor.toLowerCase() === c.toLowerCase()
                return (
                  <div
                    key={c}
                    onClick={() => {
                      setSelectedColor(c)
                      form.setFieldValue('color', c)
                    }}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: '50%',
                      backgroundColor: c,
                      cursor: 'pointer',
                      border: isSelected ? '2px solid #1f2328' : '2px solid transparent',
                      transform: isSelected ? 'scale(1.15)' : 'scale(1)',
                      transition: 'all 0.15s ease'
                    }}
                  />
                )
              })}
            </div>

            {/* Custom color picker */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
              <span style={{ fontSize: 13, color: '#8c959f' }}>自定义颜色：</span>
              <ColorPicker
                value={selectedColor}
                onChange={(c) => {
                  const hex = c.toHexString()
                  setSelectedColor(hex)
                  form.setFieldValue('color', hex)
                }}
              />
              <span style={{ fontSize: 13, color: '#1f2328', fontWeight: 500 }}>
                {selectedColor.toUpperCase()}
              </span>
            </div>
          </div>
        </Form.Item>
      </Form>
    </Modal>
  )
}
