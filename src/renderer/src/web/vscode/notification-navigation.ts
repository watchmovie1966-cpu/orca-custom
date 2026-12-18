import { z } from 'zod'
import { appStoreActions } from '@/store/actions'
import { useAppStore } from '@/store'
import { activateAndRevealWorktreeWithOutcome } from '@/lib/workspace/activation/worktree-activation'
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
  let pending: z.infer<typeof targetSchema> | undefined
  let working = false
  let ready = readWebRuntimeStatusSnapshots().some((snapshot) => snapshot.transport === 'ready')
  const drain = async () => {
    if (!ready || !pending || working) {
      return
    }
    const target = pending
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
      const outcome = activateAndRevealWorktreeWithOutcome(target.worktreeId, {
        executionHostId,
        runtimeEnvironmentId: environmentId
      })
      if ('refused' in outcome) {
        throw new Error('通知所属工作区暂时无法打开，请从 Orca 会话列表中打开。')
      }
      const activated = await activateWebRuntimeSessionTab({
        worktreeId: target.worktreeId,
        tabId: target.tabId,
        leafId: target.surface === 'terminal' ? target.leafId : undefined,
        environmentId
      })
      if (!activated) {
        throw new Error('通知所属会话暂时无法打开，请检查连接或会话是否已关闭。')
      }
      api.postMessage({ type: 'orca.notificationResult', channel })
    } catch (error) {
      api.postMessage({
        type: 'orca.notificationResult',
        channel,
        error: error instanceof Error ? error.message : '无法打开通知会话。'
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
  window.addEventListener('pagehide', dispose, { once: true })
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
      pending = parsed.data
      void drain()
    }
  })
}
