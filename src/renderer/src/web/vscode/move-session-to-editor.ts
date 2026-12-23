import { useAppStore } from '@/store'
import { requireActiveEnvironment } from '../runtime/client/web-runtime-session'
import { structuredAgentSessionDraftScopeKey } from '@/components/native-chat/drafts/native-chat-draft-scope'
import { readNativeChatComposerDraft } from '@/components/native-chat/drafts/native-chat-composer-draft-store'
import { requestVSCodeHost } from './host-bridge'
import type { TabWindowWorkspace } from '@/lib/workspace/ownership/tab-window-moves'
import type { ClaimResult } from '../../../../shared/window-ownership/window-ownership-contracts'
import { setPendingSessionEditor } from './session-editor-state'
import { getVSCodeWorkspaceLabels } from './editor-presentation'

export async function moveSessionToVSCodeEditor(
  workspace: TabWindowWorkspace,
  tabId: string
): Promise<ClaimResult> {
  const state = useAppStore.getState()
  const tab = state.unifiedTabsByWorktree[workspace.workspaceKey]?.find(
    (entry) => entry.id === tabId
  )
  if (!tab || tab.contentType !== 'agent-session' || !tab.agentSessionAgent) {
    throw new Error('独立编辑区标签页目前支持 Orca 聊天会话。')
  }
  const environmentId = requireActiveEnvironment().id
  if (workspace.hostId !== `runtime:${encodeURIComponent(environmentId)}`) {
    throw new Error('会话不属于当前配对后端，请先切换到它所属的后端。')
  }
  const session = {
    tabId: tab.id,
    groupId: tab.groupId,
    sessionId: tab.entityId,
    worktreeId: workspace.workspaceKey,
    environmentId,
    agent: tab.agentSessionAgent,
    ...getVSCodeWorkspaceLabels(state, workspace.workspaceKey, environmentId),
    title: tab.customLabel || tab.label || '会话'
  }
  const editor = { id: 'pending', session }
  const draft = readNativeChatComposerDraft(structuredAgentSessionDraftScopeKey(tab.entityId))
  setPendingSessionEditor(editor, true)
  try {
    return await requestVSCodeHost('openSessionEditor', { ...session, draft })
  } finally {
    setPendingSessionEditor(editor, false)
  }
}
