import { useSyncExternalStore } from 'react'
import type { NativeChatComposerDraft } from '@/components/native-chat/drafts/native-chat-composer-draft-storage'

export type VSCodeSessionDescriptor = {
  tabId: string
  groupId: string
  sessionId: string
  worktreeId: string
  environmentId: string
  agent: string
  title: string
  projectName?: string
  workspaceName?: string
}
export type VSCodeSessionEditor = { id: string; session: VSCodeSessionDescriptor }
let ownEditor: VSCodeSessionEditor | null = null
let editors: VSCodeSessionEditor[] = []
const pending = new Map<string, VSCodeSessionEditor>()
let shownEditors: VSCodeSessionEditor[] = []
const listeners = new Set<() => void>()
const drafts = new Map<string, NativeChatComposerDraft>()
const draftListeners = new Set<(sessionId: string, draft: NativeChatComposerDraft) => void>()

export function initializeSessionEditor(editor: VSCodeSessionEditor | null): void {
  ownEditor = editor
}
export function getVSCodeSessionEditor(): VSCodeSessionEditor | null {
  return ownEditor
}
export function setVSCodeSessionEditors(value: VSCodeSessionEditor[]): void {
  editors = value
  refreshEditors()
}
function refreshEditors(): void {
  shownEditors = [...editors, ...pending.values()]
  for (const listener of listeners) {
    listener()
  }
}
export function setPendingSessionEditor(editor: VSCodeSessionEditor, moving: boolean): void {
  if (moving) {
    pending.set(editor.session.sessionId, editor)
  } else {
    pending.delete(editor.session.sessionId)
  }
  refreshEditors()
}
export function useVSCodeSessionEditors(): VSCodeSessionEditor[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => shownEditors
  )
}
export function receiveSessionDraft(sessionId: string, draft: NativeChatComposerDraft): void {
  drafts.set(sessionId, draft)
  for (const listener of draftListeners) {
    listener(sessionId, draft)
  }
}
export function subscribeSessionDrafts(
  listener: (sessionId: string, draft: NativeChatComposerDraft) => void
): () => void {
  draftListeners.add(listener)
  for (const [sessionId, draft] of drafts) {
    listener(sessionId, draft)
  }
  return () => draftListeners.delete(listener)
}
