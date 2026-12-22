import { appStoreActions } from '@/store/actions'
import { useAppStore } from '@/store'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import { isVSCodeProjectNavigator } from '@/app-shell/platform/vscode-client'
import { activateAndRevealWorkspaceWithOutcome } from '@/lib/workspace/activation/worktree-activation'
import { findFolderWorkspaceOwner } from '@/lib/workspace/ownership/folder-workspace-runtime-owner'
import { activateWebRuntimeSessionTab } from '@/runtime/web-session-tabs-sync/actions/web-runtime-session-tab-lifecycle'
import { resolveHostSessionTabIdForWebSessionTab } from '@/runtime/web-session-tabs-sync/identity/tracking-mappings'
import { toRuntimeExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { structuredAgentSessionHostTabId } from '../../../../shared/agent-session/view/structured-agent-session-host-tab-id'
import { parseWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import {
  callRuntimeDetectedWorktrees,
  listAllRuntimeDetectedWorktrees
} from '../preload-api/workspaces/web-runtime-worktree-catalog'
import {
  readWebRuntimeStatusSnapshots,
  subscribeWebRuntimeStatus
} from '../runtime/client/web-runtime-session'
import type { VSCodeWorkspaceNavigation } from './workspace-navigation-state'
import { VSCODE_NAVIGATION_REQUESTED } from './workspace-navigation-state'

export function installVSCodeWorkspaceNavigation(
  environmentId: string,
  saved: VSCodeWorkspaceNavigation | null,
  persist: (navigation: VSCodeWorkspaceNavigation) => void
): void {
  const executionHostId = toRuntimeExecutionHostId(environmentId)
  let pending = saved !== null
  let working = false
  let disposed = false
  let selectionAtHydration: string | undefined
  let interacted = false
  let lastWritten = JSON.stringify(saved)
  let savedAt = saved?.savedAt ?? 0
  const ready = (): boolean => {
    const state = useAppStore.getState()
    return state.persistedUIReady && state.workspaceSessionReady && state.hydrationSucceeded
  }
  const sameClient = (): boolean =>
    !disposed && window.__ORCA_VSCODE_ENVIRONMENT_ID__ === environmentId
  const capture = (): void => {
    if (!sameClient() || pending || working || !ready()) {
      return
    }
    const state = useAppStore.getState()
    const worktreeId = state.activeWorktreeId
    if (
      worktreeId &&
      state.activeWorkspaceExecutionHostId &&
      state.activeWorkspaceExecutionHostId !== executionHostId
    ) {
      return
    }
    const tab = worktreeId ? appStoreActions.getActiveTab(worktreeId) : null
    const hostTabId =
      worktreeId && tab
        ? (resolveHostSessionTabIdForWebSessionTab({ environmentId, worktreeId, tabId: tab.id }) ??
          (tab.contentType === 'agent-session'
            ? structuredAgentSessionHostTabId(tab.entityId)
            : null))
        : null
    const navigation: VSCodeWorkspaceNavigation = {
      environmentId,
      worktreeId,
      repoId: state.activeRepoId,
      hostTabId,
      activeView: state.activeView
    }
    const serialized = JSON.stringify(navigation)
    if (serialized !== lastWritten) {
      savedAt = Math.max(Date.now(), savedAt + 1)
      persist({ ...navigation, savedAt })
      lastWritten = serialized
    }
  }
  const restore = async (): Promise<void> => {
    if (!sameClient() || working || !pending || !saved || !ready()) {
      capture()
      return
    }
    const current = useAppStore.getState()
    const selection = JSON.stringify([
      current.activeWorktreeId,
      current.activeTabId,
      current.activeView
    ])
    selectionAtHydration ??= selection
    if (interacted && selection !== selectionAtHydration) {
      pending = false
      capture()
      return
    }
    if (!readWebRuntimeStatusSnapshots().some((snapshot) => snapshot.transport === 'ready')) {
      return
    }
    working = true
    const before = useAppStore.getState()
    const unchanged = (): boolean => {
      const state = useAppStore.getState()
      return (
        sameClient() &&
        pending &&
        (!interacted ||
          (state.activeWorktreeId === before.activeWorktreeId &&
            state.activeTabId === before.activeTabId &&
            state.activeView === before.activeView))
      )
    }
    try {
      if (saved.worktreeId) {
        const scope = parseWorkspaceKey(saved.worktreeId)
        if (scope?.type !== 'folder') {
          const worktrees = saved.repoId
            ? (await callRuntimeDetectedWorktrees(saved.repoId, environmentId)).worktrees
            : await listAllRuntimeDetectedWorktrees(undefined, undefined, true, environmentId)
          const worktree = worktrees.find((entry) => entry.id === saved.worktreeId)
          if (!worktree) {
            pending = false
            return
          }
          await appStoreActions.fetchWorktrees(worktree.repoId, { executionHostId })
        }
        if (!unchanged()) {
          pending = false
          return
        }
        const state = useAppStore.getState()
        const exists =
          scope?.type === 'folder'
            ? findFolderWorkspaceOwner(state, scope.folderWorkspaceId, executionHostId)
            : state.getKnownWorktreeById(saved.worktreeId, executionHostId)
        if (!exists) {
          pending = false
          return
        }
        if (isVSCodeProjectNavigator()) {
          appStoreActions.setActiveWorktree(saved.worktreeId, executionHostId)
        } else {
          const outcome = activateAndRevealWorkspaceWithOutcome(saved.worktreeId, {
            executionHostId,
            providesInitialSurface: true
          })
          if ('refused' in outcome) {
            pending = false
            return
          }
          if (saved.hostTabId && sameClient()) {
            await activateWebRuntimeSessionTab({
              environmentId,
              worktreeId: saved.worktreeId,
              tabId: saved.hostTabId,
              expectedCurrentLocalTabId: interacted ? useAppStore.getState().activeTabId : undefined
            })
          }
        }
      } else {
        appStoreActions.setActiveWorktree(null)
      }
      if (
        sameClient() &&
        pending &&
        useAppStore.getState().activeWorktreeId === saved.worktreeId &&
        (!interacted || unchanged())
      ) {
        appStoreActions.setActiveView(saved.activeView)
      }
      pending = false
    } catch (error) {
      // Preserve the saved route across an offline start; the next ready event retries it.
      console.warn('Could not restore VS Code workspace navigation:', error)
    } finally {
      working = false
      capture()
    }
  }
  const unsubscribeStore = subscribeAppStoreKeys(
    [
      'persistedUIReady',
      'workspaceSessionReady',
      'hydrationSucceeded',
      'activeRepoId',
      'activeWorktreeId',
      'activeWorkspaceExecutionHostId',
      'activeView',
      'activeTabId',
      'activeGroupIdByWorktree',
      'groupsByWorktree',
      'unifiedTabsByWorktree'
    ],
    () => {
      if (!working) {
        void restore()
      }
    }
  )
  const unsubscribeRuntime = subscribeWebRuntimeStatus(() => void restore())
  const onInput = (event: Event): void => {
    if (event.isTrusted) {
      interacted = true
    }
  }
  const onNavigation = (): void => {
    pending = false
  }
  window.addEventListener('pointerdown', onInput, true)
  window.addEventListener('keydown', onInput, true)
  window.addEventListener(VSCODE_NAVIGATION_REQUESTED, onNavigation)
  const stop = (): void => {
    capture()
    disposed = true
    unsubscribeStore()
    unsubscribeRuntime()
    window.removeEventListener('pointerdown', onInput, true)
    window.removeEventListener('keydown', onInput, true)
    window.removeEventListener(VSCODE_NAVIGATION_REQUESTED, onNavigation)
  }
  window.addEventListener('pagehide', stop, { once: true })
  void restore()
}
