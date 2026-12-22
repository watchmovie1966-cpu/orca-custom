import { isVSCodeClient } from '@/app-shell/platform/vscode-client'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import { retainOriginalWebChatSetting } from '../preload-api/preferences/web-preference-normalization'
import { SETTINGS_STORAGE_KEY, writeJson } from '../preload-api/web-storage'

export function seedVSCodeChatDefaults(
  settings: Partial<GlobalSettings>,
  stored: Partial<GlobalSettings>
): void {
  if (!isVSCodeClient() || window.localStorage.getItem('orca.vscode.chatDefaults.v1') === 'done') {
    return
  }
  settings.agentDefaultSurface = 'chat'
  settings.nativeChatProviders = {}
  try {
    writeJson(SETTINGS_STORAGE_KEY, retainOriginalWebChatSetting(settings, stored))
    window.localStorage.setItem('orca.vscode.chatDefaults.v1', 'done')
  } catch {
    // Retry after storage becomes available; this view still gets the defaults in memory.
  }
}
