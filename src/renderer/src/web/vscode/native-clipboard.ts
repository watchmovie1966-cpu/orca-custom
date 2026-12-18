import type { PreloadApi } from '../../../../preload/api-types'
import { isVSCodeClient } from '@/app-shell/platform/vscode-client'
import { getBrowserPlatform } from '../preload-api/web-storage'
import { requestVSCodeHost } from './host-bridge'

export const writeVSCodeClipboardFile: PreloadApi['ui']['writeClipboardFile'] = (args) => {
  if (!isVSCodeClient() || getBrowserPlatform() !== 'win32') {
    return Promise.resolve({ ok: false, reason: 'unsupported-platform' })
  }
  if (typeof args !== 'string' && args.connectionId) {
    return Promise.resolve({ ok: false, reason: 'remote-runtime-unsupported' })
  }
  return requestVSCodeHost('writeClipboardFile', typeof args === 'string' ? args : args.filePath)
}
