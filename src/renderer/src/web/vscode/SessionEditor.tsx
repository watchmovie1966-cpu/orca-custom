import { useEffect, useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import NativeChatView from '@/components/native-chat/NativeChatView'
import { NativeChatComposerEditorOwner } from '@/components/native-chat/composer/editor/native-chat-composer-editor-owner'
import { NativeChatHostOutageOwner } from '@/components/native-chat/host-access/native-chat-host-outage-owner'
import { NativeChatPaneLifetime } from '@/components/native-chat/pane/ownership/native-chat-pane-lifetime'
import { NativeChatViewTabContext } from '@/components/native-chat/pane/ownership/native-chat-view-memory'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { callRuntimeResult } from '../runtime/client/web-runtime-calls'
import { appStoreActions } from '@/store/actions'
import { toRuntimeExecutionHostId } from '../../../../shared/execution-host/execution-host'
import {
  getVSCodeSessionEditor,
  setVSCodeSessionEditors,
  type VSCodeSessionEditor
} from './session-editor-state'
import { applySessionEditorDraft, publishSessionEditorDrafts } from './session-editor-drafts'
import { requestVSCodeHost } from './host-bridge'

export default function SessionEditor(): React.JSX.Element {
  const t = useTranslate()
  const editor = getVSCodeSessionEditor()!
  const session = editor.session
  const persistedUIReady = useAppStoreKey('persistedUIReady')
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const target = useMemo(
    () => ({ kind: 'environment' as const, environmentId: session.environmentId }),
    [session.environmentId]
  )
  const viewTab = useMemo(
    () => ({
      tabId: session.tabId,
      worktreeId: session.worktreeId,
      conversation: `${session.environmentId}:${session.sessionId}`
    }),
    [session]
  )
  useEffect(() => {
    if (!persistedUIReady) {
      return
    }
    let cancelled = false
    let disposeDrafts: (() => void) | undefined
    void (async () => {
      const history = await callRuntimeResult<{ ok: boolean; error?: string }>(
        'agentSession.history',
        { sessionId: session.sessionId, direction: 'tail', limit: 1 }
      )
      if (!history.ok) {
        throw new Error(history.error || '此会话暂时无法读取。')
      }
      if (cancelled) {
        return
      }
      if (!appStoreActions.getTab(session.tabId)) {
        appStoreActions.createUnifiedTab(session.worktreeId, 'agent-session', {
          id: session.tabId,
          entityId: session.sessionId,
          agentSessionAgent: session.agent,
          executionHostId: toRuntimeExecutionHostId(session.environmentId),
          label: session.title,
          activate: true,
          recordInteraction: false
        })
      }
      appStoreActions.setActiveWorktree(
        session.worktreeId,
        toRuntimeExecutionHostId(session.environmentId)
      )
      const bootstrap = await requestVSCodeHost<{ draft?: unknown }>('sessionEditorBootstrap')
      if (cancelled) {
        return
      }
      if (bootstrap.draft !== undefined) {
        await applySessionEditorDraft(session.sessionId, bootstrap.draft)
      }
      if (cancelled) {
        return
      }
      const editors = await requestVSCodeHost<VSCodeSessionEditor[]>('sessionEditorReady')
      if (cancelled) {
        return
      }
      setVSCodeSessionEditors(editors)
      disposeDrafts = publishSessionEditorDrafts(session.sessionId)
      setReady(true)
    })().catch((failure) => {
      if (!cancelled) {
        setError(failure instanceof Error ? failure.message : '无法接入会话。')
      }
    })
    return () => {
      cancelled = true
      disposeDrafts?.()
    }
  }, [persistedUIReady, session])
  return (
    <div
      className="flex flex-1 min-w-0 min-h-0 flex-col bg-background text-foreground"
      data-vscode-session-editor={editor.id}
    >
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <span className="flex-1 truncate text-sm">{session.title}</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void requestVSCodeHost('returnSessionEditor')}
        >
          {t('vscode.returnToWorkbench', 'Move Back to Orca Workbench')}
        </Button>
      </div>
      {!ready ? (
        <div className="flex flex-1 items-center justify-center p-4 text-sm text-muted-foreground">
          {error || t('vscode.connectingSession', 'Connecting to session…')}
        </div>
      ) : (
        <div className="flex flex-1 min-h-0 min-w-0">
          <NativeChatViewTabContext value={viewTab}>
            <NativeChatPaneLifetime isVisible shown conversationKey={viewTab.conversation}>
              <NativeChatHostOutageOwner target={target}>
                <NativeChatComposerEditorOwner>
                  <NativeChatView
                    mode="structured"
                    tabId={session.tabId}
                    groupId={session.groupId}
                    sessionId={session.sessionId}
                    target={target}
                    agent={session.agent}
                    isVisible
                    isFocusedGroup
                  />
                </NativeChatComposerEditorOwner>
              </NativeChatHostOutageOwner>
            </NativeChatPaneLifetime>
          </NativeChatViewTabContext>
        </div>
      )}
    </div>
  )
}
