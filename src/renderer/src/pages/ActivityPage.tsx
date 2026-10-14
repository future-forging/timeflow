import React, { useEffect, useState, useCallback, useMemo } from 'react'
import { Card, Row, Col, Statistic, Tooltip, message, Spin } from 'antd'
import {
  CheckCircleOutlined,
  CalendarOutlined,
  ThunderboltOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import type { ActivitySummary } from '@shared/types'

interface ActivityPageProps {
  refreshKey: number
}

interface ActivityDay {
  date: string
  count: number
  level: 0 | 1 | 2 | 3 | 4
}

const GREEN_PALETTE = ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39']

export const ActivityPage: React.FC<ActivityPageProps> = ({ refreshKey }) => {
  const [summary, setSummary] = useState<ActivitySummary | null>(null)
  const [loading, setLoading] = useState(false)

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

  // Process data into 53 columns of weeks and calculate aligned month labels
  const { weeks, monthLabels, totalCountInYear } = useMemo(() => {
    const calendarData = summary?.calendarData || []
    if (calendarData.length === 0) {
      return { weeks: [], monthLabels: [], totalCountInYear: 0 }
    }

    const dataMap = new Map<string, ActivityDay>()
    let totalCount = 0
    for (const d of calendarData) {
      dataMap.set(d.date, d)
      totalCount += d.count
    }

    const firstDate = dayjs(calendarData[0].date)
    const lastDate = dayjs(calendarData[calendarData.length - 1].date)

    // Aligned to week start (Sunday)
    let curr = firstDate.startOf('week')
    const calculatedWeeks: Array<Array<ActivityDay | null>> = []
    let currentWeek: Array<ActivityDay | null> = []

    while (curr.isBefore(lastDate) || curr.isSame(lastDate, 'day')) {
      const dStr = curr.format('YYYY-MM-DD')
      const item = dataMap.get(dStr)

      if (curr.isBefore(firstDate)) {
        currentWeek.push(null)
      } else {
        currentWeek.push(item || { date: dStr, count: 0, level: 0 })
      }

      if (currentWeek.length === 7) {
        calculatedWeeks.push(currentWeek)
        currentWeek = []
      }
      curr = curr.add(1, 'day')
    }

    if (currentWeek.length > 0) {
      while (currentWeek.length < 7) {
        currentWeek.push(null)
      }
      calculatedWeeks.push(currentWeek)
    }

    // Calculate month labels
    const labels: Array<{ col: number; label: string }> = []
    let lastMonth = -1

    calculatedWeeks.forEach((week, colIdx) => {
      const firstValidDay = week.find((d) => d !== null)
      if (!firstValidDay) return

      const m = dayjs(firstValidDay.date).month() + 1 // 1-12
      if (m !== lastMonth) {
        // If first column has a partial previous year's month that ends quickly, skip it to avoid e.g. "10月" on left
        if (colIdx === 0) {
          const nextMonthCol = calculatedWeeks.findIndex((w, idx) => {
            if (idx <= 0) return false
            const d = w.find((day) => day !== null)
            return d && dayjs(d.date).month() + 1 !== m
          })
          if (nextMonthCol > 0 && nextMonthCol <= 3) {
            lastMonth = m
            return
          }
        }

        labels.push({ col: colIdx, label: `${m}月` })
        lastMonth = m
      }
    })

    // Ensure the current month is explicitly labeled on the right side
    const currentMonthNum = lastDate.month() + 1
    const currentMonthStr = `${currentMonthNum}月`
    const hasCurrentMonth = labels.some((item) => item.label === currentMonthStr)

    if (!hasCurrentMonth && calculatedWeeks.length > 0) {
      // Place rightmost label at the last column
      labels.push({ col: calculatedWeeks.length - 1, label: currentMonthStr })
    }

    return {
      weeks: calculatedWeeks,
      monthLabels: labels,
      totalCountInYear: totalCount
    }
  }, [summary])

  // SVG layout metrics
  const cellSize = 11
  const cellGap = 3
  const pitch = cellSize + cellGap // 14px
  const leftPadding = 30 // for weekday labels
  const topPadding = 20 // for month labels
  const totalCols = Math.max(weeks.length, 53)
  const svgWidth = leftPadding + totalCols * pitch
  const svgHeight = topPadding + 7 * pitch // 20 + 98 = 118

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
        <Spin spinning={loading && !summary}>
          <div
            style={{
              padding: '16px 8px',
              display: 'flex',
              flexDirection: 'column',
              width: '100%'
            }}
          >
            {summary && weeks.length > 0 ? (
              <>
                {/* Responsive Vector SVG Heatmap */}
                <div style={{ width: '100%', overflowX: 'auto', overflowY: 'hidden' }}>
                  <svg
                    viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                    style={{
                      width: '100%',
                      maxWidth: '100%',
                      height: 'auto',
                      display: 'block'
                    }}
                  >
                    {/* Weekday labels on left */}
                    <text
                      x={leftPadding - 8}
                      y={topPadding + 1 * pitch + cellSize - 1}
                      textAnchor="end"
                      fill="#8c959f"
                      fontSize={10}
                      fontFamily="-apple-system, BlinkMacSystemFont, sans-serif"
                    >
                      一
                    </text>
                    <text
                      x={leftPadding - 8}
                      y={topPadding + 3 * pitch + cellSize - 1}
                      textAnchor="end"
                      fill="#8c959f"
                      fontSize={10}
                      fontFamily="-apple-system, BlinkMacSystemFont, sans-serif"
                    >
                      三
                    </text>
                    <text
                      x={leftPadding - 8}
                      y={topPadding + 5 * pitch + cellSize - 1}
                      textAnchor="end"
                      fill="#8c959f"
                      fontSize={10}
                      fontFamily="-apple-system, BlinkMacSystemFont, sans-serif"
                    >
                      五
                    </text>

                    {/* Month labels on top */}
                    {monthLabels.map(({ col, label }, idx) => {
                      const isLast = idx === monthLabels.length - 1
                      const xPos = leftPadding + col * pitch
                      return (
                        <text
                          key={`${col}_${label}`}
                          x={isLast && col >= totalCols - 3 ? leftPadding + totalCols * pitch : xPos}
                          y={13}
                          textAnchor={isLast && col >= totalCols - 3 ? 'end' : 'start'}
                          fill="#57606a"
                          fontSize={11}
                          fontWeight={500}
                          fontFamily="-apple-system, BlinkMacSystemFont, sans-serif"
                        >
                          {label}
                        </text>
                      )
                    })}

                    {/* Week Columns and Day Blocks */}
                    {weeks.map((week, colIdx) => {
                      const colX = leftPadding + colIdx * pitch
                      return (
                        <g key={colIdx}>
                          {week.map((day, rowIdx) => {
                            if (!day) return null
                            const rowY = topPadding + rowIdx * pitch
                            const color = GREEN_PALETTE[day.level] || GREEN_PALETTE[0]
                            return (
                              <Tooltip
                                key={day.date}
                                title={`${day.date}：完成 ${day.count} 项任务`}
                                mouseEnterDelay={0.05}
                              >
                                <rect
                                  x={colX}
                                  y={rowY}
                                  width={cellSize}
                                  height={cellSize}
                                  rx={2}
                                  ry={2}
                                  fill={color}
                                  style={{
                                    cursor: 'pointer',
                                    outline: 'none',
                                    transition: 'opacity 0.15s ease'
                                  }}
                                />
                              </Tooltip>
                            )
                          })}
                        </g>
                      )
                    })}
                  </svg>
                </div>

                {/* Heatmap Footer: Total count & Legend */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginTop: 14,
                    padding: '0 4px',
                    fontSize: 12,
                    color: '#656d76'
                  }}
                >
                  <div>近一年累计完成 {totalCountInYear} 项任务</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ marginRight: 4 }}>较少</span>
                    {GREEN_PALETTE.map((c, i) => (
                      <span
                        key={i}
                        style={{
                          width: 10,
                          height: 10,
                          backgroundColor: c,
                          borderRadius: 2,
                          display: 'inline-block'
                        }}
                      />
                    ))}
                    <span style={{ marginLeft: 4 }}>较多</span>
                  </div>
                </div>
              </>
            ) : (
              <div style={{ color: '#8c959f', padding: 24, textAlign: 'center' }}>
                暂无完成记录
              </div>
            )}
          </div>
        </Spin>
      </Card>
    </div>
  )
}
