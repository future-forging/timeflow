import React, { useState, useEffect, useCallback } from 'react'
import { ConfigProvider, notification } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'

import { Sidebar, NavTab } from './components/Sidebar'
import { TodayPage } from './pages/TodayPage'
import { CalendarPage } from './pages/CalendarPage'
import { ActivityPage } from './pages/ActivityPage'
import { TagPage } from './pages/TagPage'
import { TaskDrawer } from './components/TaskDrawer'
import { TagEditModal } from './components/TagEditModal'
import { UpdateModal } from './components/UpdateModal'
import { playReminderSound } from './utils/sound'
import type { TaskInstance, Tag, UpdateState } from '@shared/types'

dayjs.locale('zh-cn')

export function App(): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<NavTab>('today')
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null)
  const [tags, setTags] = useState<Tag[]>([])
  const [refreshKey, setRefreshKey] = useState(0)

  // Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<TaskInstance | null>(null)
  const [prefillDate, setPrefillDate] = useState<string | null>(null)
  const [prefillTagId, setPrefillTagId] = useState<string | null>(null)

  // Tag Edit Modal state
  const [tagModalOpen, setTagModalOpen] = useState(false)
  const [editingTag, setEditingTag] = useState<Tag | null>(null)

  // Auto-updater state
  const [updateModalOpen, setUpdateModalOpen] = useState(false)
  const [updateState, setUpdateState] = useState<UpdateState>({
    phase: 'idle',
    currentVersion: '',
    canAutoUpdate: false
  })

  const [notificationApi, contextHolder] = notification.useNotification()

  const loadTags = useCallback(async () => {
    try {
      const list = await window.api.listTags()
      setTags(list)
    } catch (err) {
      console.error('Failed to load tags:', err)
    }
  }, [])

  useEffect(() => {
    loadTags()
  }, [loadTags])

  // Subscribe to updater state and menu trigger
  useEffect(() => {
    if (!window.api?.getUpdateState) return undefined

    window.api
      .getUpdateState()
      .then((initial) => setUpdateState(initial))
      .catch((err) => console.error('Failed to get update state:', err))

    const unsubStatus = window.api.onUpdateStatusChange((next) => {
      setUpdateState(next)
    })

    const unsubOpen = window.api.onOpenUpdateModal(() => {
      setUpdateModalOpen(true)
    })

    return () => {
      unsubStatus()
      unsubOpen()
    }
  }, [])

  const handleOpenUpdateModal = (): void => {
    setUpdateModalOpen(true)
    if (
      window.api?.checkForUpdates &&
      (updateState.phase === 'idle' || updateState.phase === 'not-available')
    ) {
      void window.api.checkForUpdates()
    }
  }

  const handleCheckForUpdates = (): void => {
    if (window.api?.checkForUpdates) {
      void window.api.checkForUpdates()
    }
  }

  const handleDownloadUpdate = (): void => {
    if (window.api?.downloadUpdate) {
      void window.api.downloadUpdate()
    }
  }

  const handleInstallUpdate = (): void => {
    if (window.api?.quitAndInstallUpdate) {
      void window.api.quitAndInstallUpdate()
    }
  }

  const handleOpenReleasesPage = (): void => {
    if (window.api?.openReleasesPage) {
      void window.api.openReleasesPage()
    }
  }

  // In-app notification listener fallback
  useEffect(() => {
    if (window.api?.onInAppNotification) {
      const unsubscribe = window.api.onInAppNotification((data) => {
        playReminderSound(data.sound || 'chime')
        notificationApi.info({
          message: `任务到期提醒：${data.title}`,
          description: `截止时间：${data.deadline}`,
          placement: 'topRight',
          duration: 0
        })
      })
      return () => {
        unsubscribe()
      }
    }
    return undefined
  }, [notificationApi])

  const handleTriggerRefresh = () => {
    setRefreshKey((k) => k + 1)
  }

  const handleOpenCreate = (date?: string, tagId?: string) => {
    setEditingTask(null)
    setPrefillDate(date || null)
    setPrefillTagId(tagId || null)
    setDrawerOpen(true)
  }

  const handleOpenEdit = (task: TaskInstance) => {
    setEditingTask(task)
    setPrefillDate(null)
    setPrefillTagId(null)
    setDrawerOpen(true)
  }

  const handleDrawerClose = () => {
    setDrawerOpen(false)
    setEditingTask(null)
    setPrefillDate(null)
    setPrefillTagId(null)
  }

  // Tag modal handlers
  const handleOpenCreateTag = () => {
    setEditingTag(null)
    setTagModalOpen(true)
  }

  const handleOpenEditTag = (t: Tag) => {
    setEditingTag(t)
    setTagModalOpen(true)
  }

  const handleTagSaved = (_savedTag: Tag) => {
    loadTags()
    handleTriggerRefresh()
  }

  const handleTagDeleted = (deletedId: string) => {
    loadTags()
    handleTriggerRefresh()
    if (selectedTagId === deletedId) {
      setSelectedTagId(null)
      setActiveTab('today')
    }
  }

  const currentTag = selectedTagId ? tags.find((t) => t.id === selectedTagId) : null

  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: '#1677ff',
          borderRadius: 6,
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", "Segoe UI", Arial, sans-serif'
        }
      }}
    >
      {contextHolder}
      <div className="app-container">
        {/* macOS draggable title bar region */}
        <div className="window-drag-region" />

        {/* Sidebar */}
        <Sidebar
          activeTab={activeTab}
          selectedTagId={selectedTagId}
          tags={tags}
          updateState={updateState}
          onChangeTab={(tab) => {
            setActiveTab(tab)
            setSelectedTagId(null)
          }}
          onSelectTag={(tagId) => {
            setSelectedTagId(tagId)
            setActiveTab('tag')
          }}
          onOpenCreateTag={handleOpenCreateTag}
          onOpenEditTag={handleOpenEditTag}
          onOpenUpdateModal={handleOpenUpdateModal}
        />

        {/* Main Content Area */}
        <main className="app-content no-drag">
          {activeTab === 'today' && (
            <TodayPage
              tags={tags}
              onOpenCreate={() => handleOpenCreate()}
              onOpenEdit={handleOpenEdit}
              refreshKey={refreshKey}
              onTaskChanged={handleTriggerRefresh}
            />
          )}

          {activeTab === 'calendar' && (
            <CalendarPage
              tags={tags}
              onOpenCreate={(date) => handleOpenCreate(date)}
              onOpenEdit={handleOpenEdit}
              refreshKey={refreshKey}
              onTaskChanged={handleTriggerRefresh}
            />
          )}

          {activeTab === 'activity' && <ActivityPage refreshKey={refreshKey} />}

          {activeTab === 'tag' && currentTag && (
            <TagPage
              tag={currentTag}
              allTags={tags}
              refreshKey={refreshKey}
              onOpenCreate={(tagId) => handleOpenCreate(undefined, tagId)}
              onOpenEdit={handleOpenEdit}
              onTaskChanged={handleTriggerRefresh}
              onTagUpdated={handleTagSaved}
              onTagDeleted={handleTagDeleted}
            />
          )}
        </main>

        {/* Global Task Create/Edit Drawer */}
        <TaskDrawer
          open={drawerOpen}
          onClose={handleDrawerClose}
          onSaved={handleTriggerRefresh}
          task={editingTask}
          initialDate={prefillDate}
          initialTagId={prefillTagId}
          tags={tags}
          onRefreshTags={loadTags}
          onDelete={handleTriggerRefresh}
        />

        {/* Global Tag Create/Edit Modal */}
        <TagEditModal
          open={tagModalOpen}
          tag={editingTag}
          onClose={() => setTagModalOpen(false)}
          onSaved={handleTagSaved}
          onDeleted={handleTagDeleted}
        />

        {/* Software Update Modal */}
        <UpdateModal
          open={updateModalOpen}
          state={updateState}
          onClose={() => setUpdateModalOpen(false)}
          onCheck={handleCheckForUpdates}
          onDownload={handleDownloadUpdate}
          onInstall={handleInstallUpdate}
          onOpenReleases={handleOpenReleasesPage}
        />
      </div>
    </ConfigProvider>
  )
}

export default App
