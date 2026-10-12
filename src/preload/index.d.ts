import { ElectronAPI } from '@electron-toolkit/preload'
import type { ElectronApi } from '../shared/types'

declare global {
  interface Window {
    electron: ElectronAPI
    api: ElectronApi
  }
}
