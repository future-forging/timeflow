import React, { useEffect, useState, useCallback, useRef } from 'react'
import { Card, Row, Col, Statistic, Tooltip, message, Spin } from 'antd'
import {
  CheckCircleOutlined,
  CalendarOutlined,
  ThunderboltOutlined
} from '@ant-design/icons'
import { ActivityCalendar } from 'react-activity-calendar'
import type { ActivitySummary } from '@shared/types'

interface ActivityPageProps {
  refreshKey: number
}

export const ActivityPage: React.FC<ActivityPageProps> = ({ refreshKey }) => {
  const [summary, setSummary] = useState<ActivitySummary | null>(null)
  const [loading, setLoading] = useState(false)
  const [blockSize, setBlockSize] = useState(11)
  const [blockMargin, setBlockMargin] = useState(2)
  const containerRef = useRef<HTMLDivElement>(null)

  const loadSummary = useCallback(async () => {
    try {
      setLoading(true)
      const res = await window.api.getActivitySummary()
      setSummary(res)
    } catch (err: unknown) {
      message.error((err as Error).message || '获取足迹统计失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSummary()
  }, [loadSummary, refreshKey])

  useEffect(() => {
    if (!containerRef.current) return
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = entry.contentRect.width
        if (width > 0) {
          const margin = width > 900 ? 3 : 2
          const calculatedSize = Math.floor((width - 70) / 53) - margin
          const clampedSize = Math.max(8, Math.min(16, calculatedSize))
          setBlockSize(clampedSize)
          setBlockMargin(margin)
        }
      }
    })
    observer.observe(containerRef.current)
    return () => observer.disconnect()
  }, [])

  if (loading && !summary) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60%' }}>
        <Spin size="large" />
      </div>
    )
  }

  const greenTheme = {
    light: ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'],
    dark: ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39']
  }

  return (
    <div className="page-container">
      {/* Header */}
      <div className="page-header" style={{ marginBottom: 24 }}>
        <div>
          <h1 className="page-title">工作足迹</h1>
          <div className="page-subtitle">记录真实的每一次行动与收获</div>
        </div>
      </div>

      {/* 3 Metric Cards */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={8}>
          <Card bordered={false} style={{ backgroundColor: '#fafbfc', borderRadius: 8 }}>
            <Statistic
              title="累计完成任务"
              value={summary?.totalCompleted ?? 0}
              suffix="项"
              prefix={<CheckCircleOutlined style={{ color: '#1677ff' }} />}
              valueStyle={{ fontWeight: 600, color: '#1f2328' }}
            />
          </Card>
        </Col>

        <Col span={8}>
          <Card bordered={false} style={{ backgroundColor: '#fafbfc', borderRadius: 8 }}>
            <Statistic
              title="活跃天数"
              value={summary?.activeDays ?? 0}
              suffix="天"
              prefix={<CalendarOutlined style={{ color: '#52c41a' }} />}
              valueStyle={{ fontWeight: 600, color: '#1f2328' }}
            />
          </Card>
        </Col>

        <Col span={8}>
          <Card bordered={false} style={{ backgroundColor: '#fafbfc', borderRadius: 8 }}>
            <Statistic
              title="本周完成任务"
              value={summary?.thisWeekCompleted ?? 0}
              suffix="项"
              prefix={<ThunderboltOutlined style={{ color: '#fa8c16' }} />}
              valueStyle={{ fontWeight: 600, color: '#1f2328' }}
            />
          </Card>
        </Col>
      </Row>

      {/* Heatmap Card */}
      <Card
        title="近一年任务完成热力图"
        bordered={false}
        style={{
          borderRadius: 8,
          backgroundColor: '#fafbfc',
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
        }}
      >
        <div
          ref={containerRef}
          style={{
            padding: '16px 8px',
            overflow: 'hidden',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            width: '100%',
            transition: 'all 0.2s ease'
          }}
        >
          {summary && summary.calendarData.length > 0 ? (
            <ActivityCalendar
              data={summary.calendarData}
              theme={greenTheme}
              colorScheme="light"
              blockRadius={2}
              labels={{
                months: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
                weekdays: ['日', '一', '二', '三', '四', '五', '六'],
                totalCount: '近一年累计完成 {{count}} 项任务',
                legend: {
                  less: '较少',
                  more: '较多'
                }
              }}
              blockSize={blockSize}
              blockMargin={blockMargin}
              fontSize={blockSize >= 12 ? 11 : 10}
              renderBlock={(block, activity) => (
                <Tooltip title={`${activity.date}：完成 ${activity.count} 项任务`}>
                  {block}
                </Tooltip>
              )}
            />
          ) : (
            <div style={{ color: '#8c959f', padding: 24 }}>暂无完成记录</div>
          )}
        </div>
      </Card>
    </div>
  )
}
