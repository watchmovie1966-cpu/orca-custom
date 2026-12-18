import type { PluginsApi } from '../../../../../preload/api/plugins/plugin-host-api'
import { isVSCodeClient } from '@/app-shell/platform/vscode-client'
import { createVSCodePluginsApi } from '../../vscode/plugins'

/** Desktop-only: plugins run in the desktop app. Explicit because the fallback's `undefined`
 *  crashes callers expecting lists and records. */
export function createWebPluginsApi(): Partial<PluginsApi> {
  if (isVSCodeClient()) {
    return createVSCodePluginsApi()
  }
  return {
    getAutoUpdateState: () => Promise.resolve({ updated: {}, needsReview: {} }),
    // Why empty: taking marks the host's notices told, which would hide them from its desktop app.
    takeUpdateReviewNotices: () => Promise.resolve([]),
    getInstallCounts: () => Promise.resolve({})
  }
}
