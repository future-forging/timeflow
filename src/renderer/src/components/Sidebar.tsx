import React from 'react'
import {
  CheckSquareOutlined,
  CalendarOutlined,
  LineChartOutlined,
  PlusOutlined,
  EditOutlined,
  CloudDownloadOutlined,
  SyncOutlined
} from '@ant-design/icons'
import type { Tag, UpdateState } from '@shared/types'
import appLogo from '../assets/icon.png'

export type NavTab = 'today' | 'calendar' | 'activity' | 'tag'

interface SidebarProps {
  activeTab: NavTab
  selectedTagId?: string | null
  tags: Tag[]
  updateState?: UpdateState
  onChangeTab: (tab: NavTab) => void
  onSelectTag: (tagId: string) => void
  onOpenCreateTag?: () => void
  onOpenEditTag?: (tag: Tag) => void
  onOpenUpdateModal?: () => void
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  selectedTagId,
  tags,
  updateState,
  onChangeTab,
  onSelectTag,
  onOpenCreateTag,
  onOpenEditTag,
  onOpenUpdateModal
}) => {
  const hasUpdate = updateState?.phase === 'available' || updateState?.phase === 'downloaded'
  const isDownloading = updateState?.phase === 'downloading'
  const isChecking = updateState?.phase === 'checking'

  const versionLabel = (() => {
    if (updateState?.phase === 'downloaded') return `重启升级 v${updateState.latestVersion}`
    if (updateState?.phase === 'available') return `新版本 v${updateState.latestVersion}`
    if (isDownloading) return `下载更新 ${updateState?.progress ?? 0}%`
    if (isChecking) return '检查更新中...'
    return updateState?.currentVersion ? `v${updateState.currentVersion}` : '检查更新'
  })()
  return (
    <aside className="app-sidebar">
      <div className="app-brand">
        <img src={appLogo} alt="时序" className="app-brand-logo" />
        <span className="app-brand-title">时序</span>
      </div>

      <nav className="sidebar-nav no-drag">
        <div
          className={`sidebar-item ${activeTab === 'today' ? 'active' : ''}`}
          onClick={() => onChangeTab('today')}
        >
          <CheckSquareOutlined />
          <span>今日待办</span>
        </div>

        <div
          className={`sidebar-item ${activeTab === 'calendar' ? 'active' : ''}`}
          onClick={() => onChangeTab('calendar')}
        >
          <CalendarOutlined />
          <span>日历视图</span>
        </div>

        <div
          className={`sidebar-item ${activeTab === 'activity' ? 'active' : ''}`}
          onClick={() => onChangeTab('activity')}
        >
          <LineChartOutlined />
          <span>工作足迹</span>
        </div>

        {/* Divider & Tag List */}
        <div className="sidebar-divider" />

        <div className="sidebar-section-header">
          <span>标签</span>
          {onOpenCreateTag && (
            <PlusOutlined
              style={{ fontSize: 13, cursor: 'pointer' }}
              title="新建标签"
              onClick={(e) => {
                e.stopPropagation()
                onOpenCreateTag()
              }}
            />
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {tags.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '6px 12px' }}>
              暂无标签
            </div>
          ) : (
            tags.map((tag) => {
              const isActive = activeTab === 'tag' && selectedTagId === tag.id
              return (
                <div
                  key={tag.id}
                  className={`sidebar-tag-item ${isActive ? 'active' : ''}`}
                  onClick={() => onSelectTag(tag.id)}
                >
                  <span
                    className="sidebar-tag-dot"
                    style={{ backgroundColor: tag.color || '#1677ff' }}
                  />
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      flex: 1
                    }}
                  >
                    {tag.name}
                  </span>
                  {onOpenEditTag && (
                    <EditOutlined
                      className="sidebar-tag-edit-btn"
                      style={{ fontSize: 12 }}
                      title="编辑标签"
                      onClick={(e) => {
                        e.stopPropagation()
                        onOpenEditTag(tag)
                      }}
                    />
                  )}
                </div>
              )
            })
          )}
        </div>
      </nav>

      {onOpenUpdateModal && (
        <div className="sidebar-footer no-drag">
          <button
            type="button"
            className={`sidebar-update-btn ${hasUpdate ? 'has-update' : ''}`}
            onClick={onOpenUpdateModal}
            title="点击检查更新"
          >
            <span className="sidebar-update-left">
              {isChecking || isDownloading ? <SyncOutlined spin /> : <CloudDownloadOutlined />}
              <span>{versionLabel}</span>
            </span>
            {hasUpdate && <span className="sidebar-update-dot" />}
          </button>
        </div>
      )}
    </aside>
  )
}
