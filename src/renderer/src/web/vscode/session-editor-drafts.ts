import { structuredAgentSessionDraftScopeKey } from '@/components/native-chat/drafts/native-chat-draft-scope'
import {
  updateNativeChatComposerDraft,
  readNativeChatComposerDraft,
  subscribeToNativeChatComposerDraft
} from '@/components/native-chat/drafts/native-chat-composer-draft-store'
import { parseStoredNativeChatComposerDraft } from '@/components/native-chat/drafts/native-chat-composer-draft-storage'
import { waitForNativeChatComposerDrafts } from '@/components/native-chat/drafts/native-chat-composer-draft-load'
import { getVSCodeSessionEditor, subscribeSessionDrafts } from './session-editor-state'
import { requestVSCodeHost } from './host-bridge'

export async function applySessionEditorDraft(sessionId: string, draft: unknown): Promise<void> {
  const parsed =
    draft && typeof draft === 'object'
      ? parseStoredNativeChatComposerDraft({ ...draft, savedAt: Date.now() })
      : null
  if (!parsed) {
    throw new Error('会话草稿格式无效。')
  }
  await waitForNativeChatComposerDrafts(1500)
  updateNativeChatComposerDraft(
    structuredAgentSessionDraftScopeKey(sessionId),
    { ...parsed, document: parsed.document, targetSelection: parsed.targetSelection },
    'immediate'
  )
}

export function installSessionEditorDrafts(): void {
  const dispose = subscribeSessionDrafts((sessionId, draft) => {
    if (!getVSCodeSessionEditor()) {
      void applySessionEditorDraft(sessionId, draft).catch(() => {})
    }
  })
  window.addEventListener('pagehide', dispose, { once: true })
}

export function publishSessionEditorDrafts(sessionId: string): () => void {
  const scope = structuredAgentSessionDraftScopeKey(sessionId)
  const publish = () => {
    void requestVSCodeHost('sessionEditorDraft', readNativeChatComposerDraft(scope)).catch(() => {})
  }
  const dispose = subscribeToNativeChatComposerDraft(scope, publish)
  publish()
  return dispose
}
