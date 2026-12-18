import { useAppStore } from '@/store/index'
import { appStoreActions } from '@/store/actions'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import {
  getRepoExecutionHostId,
  toRuntimeExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { readStoredWebRuntimeEnvironment } from '../pairing/web-runtime-environment'
import { subscribeWebRuntimeStatus } from '../runtime/client/web-runtime-session'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'

function normalizedPath(value: string): string {
  const result = value.replace(/\\/g, '/').replace(/\/$/, '')
  return /^[a-z]:/i.test(result) ? result.toLowerCase() : result
}

export function installVSCodeWorkspaceBridge(vscode: {
  postMessage: (message: unknown) => void
}): void {
  let pendingPath: string | null = null
  let lastSelection: string | null = null
  let applying = false
  const applySelection = (): void => {
    if (!pendingPath || applying) {
      return
    }
    const environment = readStoredWebRuntimeEnvironment()
    if (!environment) {
      return
    }
    const hostId = toRuntimeExecutionHostId(environment.id)
    const targetPath = normalizedPath(pendingPath)
    const worktree = appStoreActions
      .allWorktrees()
      .find((row) => normalizedPath(row.path) === targetPath && row.hostId === hostId)
    const folder = selectFolderWorkspaces(useAppStore.getState()).find(
      (row) =>
        normalizedPath(row.folderPath) === targetPath && getRepoExecutionHostId(row) === hostId
    )
    if (!worktree && !folder) {
      return
    }
    applying = true
    const selected = folder
      ? appStoreActions.setActiveFolderWorkspace(folder.id, hostId)
      : worktree && appStoreActions.setActiveWorktree(worktree.id, hostId)
    if (selected) {
      vscode.postMessage({ type: 'orca.workspaceSelected', path: pendingPath })
      pendingPath = null
      appStoreActions.setActiveView('terminal')
    }
    applying = false
  }
  window.addEventListener('message', (event: MessageEvent<unknown>) => {
    const message = event.data
    if (
      message &&
      typeof message === 'object' &&
      'type' in message &&
      'path' in message &&
      message.type === 'orca.selectWorkspace' &&
      typeof message.path === 'string' &&
      message.path.length < 32768
    ) {
      pendingPath = message.path
      applySelection()
    }
  })
  subscribeAppStoreKeys(['worktreesByRepo', 'folderWorkspaces'], applySelection)
  subscribeAppStoreKeys(['activeWorktreeId', 'activeWorkspaceExecutionHostId'], () => {
    const state = useAppStore.getState()
    if (!state.activeWorktreeId) {
      return
    }
    const row = appStoreActions.getKnownWorktreeById(
      state.activeWorktreeId,
      state.activeWorkspaceExecutionHostId ?? undefined
    )
    if (row?.path && row.path !== lastSelection) {
      lastSelection = row.path
      vscode.postMessage({ type: 'orca.workspaceSelected', path: row.path })
    }
  })
  subscribeWebRuntimeStatus((snapshot) => {
    vscode.postMessage({
      type: 'orca.runtimeStatus',
      phase: snapshot.transport,
      verification: snapshot.verification
    })
  })
  vscode.postMessage({ type: 'orca.bridgeReady' })
}
