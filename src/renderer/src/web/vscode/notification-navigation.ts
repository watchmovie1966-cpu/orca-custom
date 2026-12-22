import { z } from 'zod'
import { appStoreActions } from '@/store/actions'
import { useAppStore } from '@/store'
import { activateAndRevealWorkspaceWithOutcome } from '@/lib/workspace/activation/worktree-activation'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import { VSCODE_NAVIGATION_REQUESTED } from './workspace-navigation-state'
import { activateWebRuntimeSessionTab } from '@/runtime/web-session-tabs-sync/actions/web-runtime-session-tab-lifecycle'
import { toRuntimeExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { listAllRuntimeDetectedWorktrees } from '../preload-api/workspaces/web-runtime-worktree-catalog'
import {
  readWebRuntimeStatusSnapshots,
  subscribeWebRuntimeStatus
} from '../runtime/client/web-runtime-session'

const text = z.string().min(1).max(2048)
const targetSchema = z.object({
  surface: z.enum(['terminal', 'agent-session']),
  worktreeId: text,
  tabId: text,
  leafId: text.optional()
})

export function installVSCodeNotificationNavigation(
  api: { postMessage: (message: unknown) => void },
  channel: string,
  environmentId: string
): void {
  let pending: { target: z.infer<typeof targetSchema>; id?: number } | undefined
  let working = false
  let ready = readWebRuntimeStatusSnapshots().some((snapshot) => snapshot.transport === 'ready')
  const drain = async () => {
    if (!ready || !pending || working) {
      return
    }
    const state = useAppStore.getState()
    if (!state.workspaceSessionReady || !state.hydrationSucceeded) {
      return
    }
    const { target, id } = pending
    working = true
    pending = undefined
    try {
      const executionHostId = toRuntimeExecutionHostId(environmentId)
      if (!useAppStore.getState().getKnownWorktreeById(target.worktreeId, executionHostId)) {
        const worktrees = await listAllRuntimeDetectedWorktrees(
          undefined,
          undefined,
          false,
          environmentId
        )
        const worktree = worktrees.find((entry) => entry.id === target.worktreeId)
        if (worktree) {
          await appStoreActions.fetchWorktrees(worktree.repoId, { executionHostId })
        }
      }
      const outcome = activateAndRevealWorkspaceWithOutcome(target.worktreeId, {
        executionHostId,
        providesInitialSurface: true
      })
      if ('refused' in outcome) {
        throw new Error('会话所属工作区暂时无法打开，请从项目列表中重试。')
      }
      const activated = await activateWebRuntimeSessionTab({
        worktreeId: target.worktreeId,
        tabId: target.tabId,
        leafId: target.surface === 'terminal' ? target.leafId : undefined,
        environmentId
      })
      if (!activated) {
        throw new Error('会话暂时无法打开，请检查连接或会话是否已关闭。')
      }
      api.postMessage({ type: 'orca.notificationResult', channel, id })
    } catch (error) {
      api.postMessage({
        type: 'orca.notificationResult',
        channel,
        id,
        error: error instanceof Error ? error.message : '无法打开会话。'
      })
    } finally {
      working = false
      void drain()
    }
  }
  const dispose = subscribeWebRuntimeStatus((snapshot) => {
    ready = snapshot.transport === 'ready'
    void drain()
  })
  const unsubscribeStore = subscribeAppStoreKeys(
    ['workspaceSessionReady', 'hydrationSucceeded'],
    () => void drain()
  )
  window.addEventListener(
    'pagehide',
    () => {
      dispose()
      unsubscribeStore()
    },
    { once: true }
  )
  window.addEventListener('message', (event: MessageEvent<unknown>) => {
    const message = event.data
    if (
      !message ||
      typeof message !== 'object' ||
      !('channel' in message) ||
      message.channel !== channel ||
      !('type' in message) ||
      message.type !== 'orca.openNotification' ||
      !('target' in message)
    ) {
      return
    }
    const parsed = targetSchema.safeParse(message.target)
    if (parsed.success) {
      window.dispatchEvent(new Event(VSCODE_NAVIGATION_REQUESTED))
      pending = {
        target: parsed.data,
        id: 'id' in message && typeof message.id === 'number' ? message.id : undefined
      }
      void drain()
    }
  })
}
