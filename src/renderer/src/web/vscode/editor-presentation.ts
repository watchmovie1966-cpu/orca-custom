import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import { findKnownWorktreeById } from '@/store/slices/worktrees/listing/detected-worktree-meta'
import {
  getRepoExecutionHostId,
  toRuntimeExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { projectGroupIdFromRepoId } from '../../../../shared/folder-workspaces/folder-workspace-worktree'
import type { VSCodeSessionEditor } from './session-editor-state'

type WorkspaceCatalog = Pick<
  AppState,
  | 'worktreesByRepo'
  | 'detectedWorktreesByRepo'
  | 'folderWorkspaces'
  | 'repos'
  | 'projectGroups'
  | 'floatingWorkspacePath'
>
type Presentation = { title: string; projectName?: string; workspaceName?: string }

export function getVSCodeWorkspaceLabels(
  state: WorkspaceCatalog,
  worktreeId: string,
  environmentId: string
): Pick<Presentation, 'projectName' | 'workspaceName'> {
  const hostId = toRuntimeExecutionHostId(environmentId)
  const worktree = findKnownWorktreeById(state, worktreeId, hostId)
  if (!worktree) {
    return {}
  }
  const owner = worktree.hostId ?? hostId
  const repo = state.repos.find(
    (entry) => entry.id === worktree.repoId && getRepoExecutionHostId(entry) === owner
  )
  const groupId = projectGroupIdFromRepoId(worktree.repoId)
  const group = groupId
    ? state.projectGroups.find(
        (entry) => entry.id === groupId && getRepoExecutionHostId(entry) === owner
      )
    : undefined
  const projectName = repo?.displayName || group?.name || worktree.displayName
  return {
    projectName,
    workspaceName: worktree.displayName === projectName ? '' : worktree.displayName
  }
}

export function installVSCodeEditorPresentation(
  environmentId: string,
  editor: VSCodeSessionEditor | null,
  publish: (value: Presentation) => void
): void {
  if (!editor && window.__ORCA_VSCODE_VIEW__ !== 'editor') {
    return
  }
  let last = ''
  const update = (): void => {
    const state = useAppStore.getState()
    if (!state.persistedUIReady) {
      return
    }
    const worktreeId = editor?.session.worktreeId ?? state.activeWorktreeId
    const tab = worktreeId
      ? (state.unifiedTabsByWorktree[worktreeId] ?? []).find((entry) =>
          editor ? entry.id === editor.session.tabId : entry.id === state.activeTabId
        )
      : undefined
    const labels = worktreeId ? getVSCodeWorkspaceLabels(state, worktreeId, environmentId) : {}
    const value: Presentation = {
      projectName: editor?.session.projectName,
      workspaceName: editor?.session.workspaceName,
      ...labels,
      title: tab?.customLabel || tab?.label || editor?.session.title || ''
    }
    const serialized = JSON.stringify(value)
    if (serialized !== last) {
      last = serialized
      publish(value)
    }
  }
  const stop = subscribeAppStoreKeys(
    [
      'persistedUIReady',
      'activeWorktreeId',
      'activeTabId',
      'worktreesByRepo',
      'detectedWorktreesByRepo',
      'folderWorkspaces',
      'repos',
      'projectGroups',
      'floatingWorkspacePath',
      'unifiedTabsByWorktree'
    ],
    update
  )
  window.addEventListener('pagehide', stop, { once: true })
  update()
}
