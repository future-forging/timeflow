import React from 'react'
import { Modal, Button, Progress, Tag, Space, Alert } from 'antd'
import {
  CloudDownloadOutlined,
  CheckCircleOutlined,
  SyncOutlined,
  ReloadOutlined,
  ExportOutlined,
  ExclamationCircleOutlined
} from '@ant-design/icons'
import type { UpdateState } from '@shared/types'

interface UpdateModalProps {
  open: boolean
  state: UpdateState
  onClose: () => void
  onCheck: () => void
  onDownload: () => void
  onInstall: () => void
  onOpenReleases: () => void
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let idx = 0
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024
    idx += 1
  }
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  open,
  state,
  onClose,
  onCheck,
  onDownload,
  onInstall,
  onOpenReleases
}) => {
  const {
    phase,
    currentVersion,
    latestVersion,
    releaseNotes,
    progress = 0,
    bytesPerSecond,
    transferred,
    total,
    errorMessage,
    canAutoUpdate,
    isSignatureError
  } = state

  const renderBody = (): React.ReactNode => {
    if (!canAutoUpdate) {
      return (
        <p className="update-modal-dev-tip">
          当前为开发模式（v{currentVersion}），应用内自动更新仅在正式打包版本中可用。
        </p>
      )
    }

    if (phase === 'checking') {
      return (
        <div className="update-modal-status">
          <SyncOutlined spin style={{ fontSize: 24, color: '#1677ff' }} />
          <div>
            <div className="update-modal-status-title">正在检查更新...</div>
            <div className="update-modal-status-desc">当前版本 v{currentVersion}</div>
          </div>
        </div>
      )
    }

    if (phase === 'not-available' || phase === 'idle') {
      return (
        <div className="update-modal-status">
          <CheckCircleOutlined style={{ fontSize: 24, color: '#52c41a' }} />
          <div>
            <div className="update-modal-status-title">当前已是最新版本</div>
            <div className="update-modal-status-desc">时序 v{currentVersion}</div>
          </div>
        </div>
      )
    }

    if (phase === 'available') {
      return (
        <div className="update-modal-section">
          <div className="update-version-row">
            <Tag>当前 v{currentVersion}</Tag>
            <span style={{ color: 'var(--text-muted)' }}>→</span>
            <Tag color="blue">最新 v{latestVersion}</Tag>
          </div>
          {releaseNotes && (
            <div className="update-release-notes">
              <div className="update-release-notes-title">更新内容</div>
              <pre className="update-release-notes-body">{releaseNotes}</pre>
            </div>
          )}
        </div>
      )
    }

    if (phase === 'downloading') {
      return (
        <div className="update-modal-section">
          <div className="update-version-row">
            <span style={{ fontWeight: 500 }}>正在下载 v{latestVersion}</span>
            {bytesPerSecond ? (
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {formatBytes(bytesPerSecond)}/s
              </span>
            ) : null}
          </div>
          <Progress percent={progress} status="active" strokeColor="#1677ff" />
          {total ? (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
              已下载 {formatBytes(transferred)} / {formatBytes(total)}
            </div>
          ) : null}
        </div>
      )
    }

    if (phase === 'downloaded') {
      return (
        <div className="update-modal-section">
          <div className="update-modal-status">
            <CheckCircleOutlined style={{ fontSize: 24, color: '#52c41a' }} />
            <div>
              <div className="update-modal-status-title">v{latestVersion} 已准备就绪</div>
              <div className="update-modal-status-desc">
                点击「立即重启并安装」即可完成升级，你的本地任务数据会自动保留。
              </div>
            </div>
          </div>
          {releaseNotes && (
            <div className="update-release-notes" style={{ marginTop: 12 }}>
              <div className="update-release-notes-title">更新内容</div>
              <pre className="update-release-notes-body">{releaseNotes}</pre>
            </div>
          )}
        </div>
      )
    }

    return (
      <div className="update-modal-section">
        <Alert
          type="warning"
          showIcon
          icon={<ExclamationCircleOutlined />}
          message={isSignatureError ? '需要手动安装此版本' : '更新遇到问题'}
          description={errorMessage || '检查或下载更新失败，请检查网络连接或前往发布页手动下载。'}
        />
      </div>
    )
  }

  const renderFooter = (): React.ReactNode => {
    if (!canAutoUpdate) {
      return (
        <Space>
          <Button icon={<ExportOutlined />} onClick={onOpenReleases}>
            打开发布页
          </Button>
          <Button type="primary" onClick={onClose}>
            知道了
          </Button>
        </Space>
      )
    }

    if (phase === 'checking') {
      return <Button onClick={onClose}>后台继续</Button>
    }

    if (phase === 'available') {
      return (
        <Space>
          <Button icon={<ExportOutlined />} onClick={onOpenReleases}>
            前往发布页
          </Button>
          <Button type="primary" icon={<CloudDownloadOutlined />} onClick={onDownload}>
            立即下载更新
          </Button>
        </Space>
      )
    }

    if (phase === 'downloading') {
      return <Button onClick={onClose}>后台下载</Button>
    }

    if (phase === 'downloaded') {
      return (
        <Space>
          <Button onClick={onClose}>稍后退出时安装</Button>
          <Button type="primary" icon={<ReloadOutlined />} onClick={onInstall}>
            立即重启并安装
          </Button>
        </Space>
      )
    }

    if (phase === 'error') {
      return (
        <Space>
          <Button icon={<ExportOutlined />} onClick={onOpenReleases}>
            手动下载
          </Button>
          {!isSignatureError && (
            <Button type="primary" onClick={onCheck}>
              重试
            </Button>
          )}
        </Space>
      )
    }

    return (
      <Space>
        <Button icon={<ExportOutlined />} onClick={onOpenReleases}>
          查看历史版本
        </Button>
        <Button type="primary" onClick={onCheck}>
          重新检查
        </Button>
      </Space>
    )
  }

  return (
    <Modal
      title="软件更新"
      open={open}
      onCancel={onClose}
      footer={renderFooter()}
      width={460}
      destroyOnClose={false}
    >
      {renderBody()}
    </Modal>
  )
}
