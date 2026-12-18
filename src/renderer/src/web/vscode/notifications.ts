import type { NotificationsApi } from '../../../../preload/api/desktop-permissions/os-permission-api'
import { requestVSCodeHost } from './host-bridge'
import { parsePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'
import { chatPaneKeySessionId } from '../../../../shared/agent-session/view/chat-pane-address'
import { structuredAgentSessionHostTabId } from '../../../../shared/agent-session/view/structured-agent-session-host-tab-id'

export function createVSCodeNotificationsApi(): NotificationsApi {
  const delivered = new Map<string, number>()
  return {
    getDesktopAwayState: async () => document.visibilityState !== 'visible' || !document.hasFocus(),
    dispatch: async (args) => {
      const { useAppStore } = await import('@/store')
      const settings = useAppStore.getState().settings?.notifications
      if (!settings?.enabled) {
        return { delivered: false, reason: 'disabled' }
      }
      if (args.source === 'terminal-bell' && !settings.terminalBell) {
        return { delivered: false, reason: 'source-disabled' }
      }
      const needsInput = Boolean(args.agentPendingPrompt)
      if (
        args.source === 'agent-task-complete' &&
        !(needsInput ? settings.agentNeedsInput : settings.agentTaskComplete)
      ) {
        return { delivered: false, reason: 'source-disabled' }
      }
      if (
        args.source !== 'test' &&
        settings.suppressWhenFocused &&
        document.hasFocus() &&
        document.visibilityState === 'visible'
      ) {
        return { delivered: false, reason: 'suppressed-focus' }
      }
      const key = args.notificationId ?? args.attentionKey
      if (key && Date.now() - (delivered.get(key) ?? 0) < 300_000) {
        return { delivered: false, reason: 'cooldown' }
      }
      const title =
        [args.repoLabel, args.worktreeLabel].filter(Boolean).join(' · ').slice(0, 63) || 'Orca'
      const body = (
        args.agentPendingPrompt && 'question' in args.agentPendingPrompt
          ? args.agentPendingPrompt.question
          : args.agentLastAssistantMessage ||
            args.terminalTitle ||
            (needsInput ? 'Orca 需要你的确认' : 'Orca 任务已完成')
      ).slice(0, 4000)
      const pane = args.paneKey ? parsePaneKey(args.paneKey) : null
      const sessionId = args.structuredOrigin?.sessionId ?? chatPaneKeySessionId(args.paneKey ?? '')
      const target =
        args.worktreeId && (pane || sessionId)
          ? {
              surface: args.surface ?? (sessionId ? 'agent-session' : 'terminal'),
              worktreeId: args.worktreeId,
              tabId: sessionId ? structuredAgentSessionHostTabId(sessionId) : pane!.tabId,
              leafId: pane?.leafId,
              paneKey: args.paneKey,
              sessionId: sessionId ?? undefined
            }
          : null
      const result = await requestVSCodeHost<Awaited<ReturnType<NotificationsApi['dispatch']>>>(
        'notify',
        { title, body, target }
      )
      if (key && result.delivered) {
        delivered.set(key, Date.now())
        for (const [id, at] of delivered) {
          if (Date.now() - at > 300_000) {
            delivered.delete(id)
          }
        }
      }
      return result
    },
    dismiss: async (ids) => {
      for (const id of ids) {
        delivered.delete(id)
      }
      return requestVSCodeHost('dismissNotifications')
    },
    acknowledgeAttention: () => requestVSCodeHost('dismissNotifications'),
    settleStructuredPrompts: async () => {
      await requestVSCodeHost('dismissNotifications')
    },
    structuredChatClosed: async () => {
      await requestVSCodeHost('dismissNotifications')
    },
    openSystemSettings: () => requestVSCodeHost('openNotificationSettings'),
    getPermissionStatus: () => requestVSCodeHost('notificationStatus'),
    probeDelivery: async () => ({ state: 'unsupported', authoritative: false }),
    playSound: async () => {
      const { useAppStore } = await import('@/store')
      const settings = useAppStore.getState().settings?.notifications
      if (!settings?.enabled || settings.customSoundId === 'none') {
        return { played: false, reason: 'missing-path' }
      }
      return requestVSCodeHost('playNotificationSound')
    },
    onPlayRequested: () => () => {}
  }
}
