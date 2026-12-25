import { toast } from 'sonner'
import { isVSCodeProjectNavigator } from '@/app-shell/platform/vscode-client'
import { useAppStore } from '@/store'
import { runtimeEnvironmentIdOrLocalUnlessTwin } from '@/lib/workspace/ownership/worktree-runtime-owner'
import { resolveHostSessionTabIdForWebSessionTab } from '@/runtime/web-session-tabs-sync/identity/tracking-mappings'
import { toHostSessionTabId } from '../../../../shared/workspace-layout/terminal-surface-id'
import { toRuntimeExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { requestVSCodeHost } from './host-bridge'

export function openVSCodeProjectTerminal(
  worktreeId: string,
  tabId: string,
  leafId: string | null,
  executionHostId?: ExecutionHostId
): boolean {
  if (!isVSCodeProjectNavigator()) {
    return false
  }
  const environmentId = window.__ORCA_VSCODE_ENVIRONMENT_ID__
  if (
    !environmentId ||
    (executionHostId
      ? executionHostId !== toRuntimeExecutionHostId(environmentId)
      : runtimeEnvironmentIdOrLocalUnlessTwin(useAppStore.getState(), worktreeId) !== environmentId)
  ) {
    return false
  }
  const hostTabId =
    resolveHostSessionTabIdForWebSessionTab({ environmentId, worktreeId, tabId }) ??
    toHostSessionTabId(tabId)
  void requestVSCodeHost('openProjectTerminal', {
    environmentId,
    surface: 'terminal',
    worktreeId,
    tabId: hostTabId,
    ...(leafId ? { leafId } : {})
  }).catch((error) => toast.error(error instanceof Error ? error.message : String(error)))
  return true
}
