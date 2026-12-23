import './vscode.css'
import { z } from 'zod'
import { translate } from '@/i18n/i18n'
import { installVSCodeHostBridge } from './host-bridge'
import { newestVSCodeWorkspaceNavigation } from './workspace-navigation-state'
import {
  initializeSessionEditor,
  receiveSessionDraft,
  setVSCodeSessionEditors,
  type VSCodeSessionEditor
} from './session-editor-state'
import { parseWebPairingInput } from '../pairing/web-pairing'
import {
  createStoredWebRuntimeEnvironment,
  saveStoredWebRuntimeEnvironment
} from '../pairing/web-runtime-environment'

type VSCodeApi = {
  postMessage: (message: unknown) => void
  getState: () => unknown
  setState: (state: unknown) => void
}
declare const acquireVsCodeApi: () => VSCodeApi

const sessionEditorSchema = z.object({
  id: z.string(),
  session: z.object({
    tabId: z.string(),
    groupId: z.string(),
    sessionId: z.string(),
    worktreeId: z.string(),
    environmentId: z.string(),
    agent: z.string(),
    title: z.string(),
    projectName: z.string().max(4096).optional(),
    workspaceName: z.string().max(4096).optional()
  })
})

const vscode = acquireVsCodeApi()
const previousState = vscode.getState()
const channel = Array.from(crypto.getRandomValues(new Uint8Array(18)), (byte) =>
  byte.toString(16).padStart(2, '0')
).join('')
installVSCodeHostBridge(vscode, channel)
window.__ORCA_VSCODE__ = true
document.documentElement.dataset.orcaVscode = ''
let started = false

window.addEventListener('message', (event) => {
  const message = event.data
  if (!message || message.channel !== channel) {
    return
  }
  if (message.type === 'orca.sessionEditors' && Array.isArray(message.editors)) {
    setVSCodeSessionEditors(message.editors)
  }
  if (
    message.type === 'orca.sessionDraft' &&
    message.session?.environmentId === window.__ORCA_VSCODE_ENVIRONMENT_ID__ &&
    message.draft
  ) {
    receiveSessionDraft(message.session.sessionId, message.draft)
  }
})

window.addEventListener('message', (event: MessageEvent<unknown>) => {
  const message = event.data
  if (
    !message ||
    typeof message !== 'object' ||
    !('channel' in message) ||
    message.channel !== channel ||
    !('type' in message) ||
    !('pairingInput' in message) ||
    !('environmentId' in message) ||
    message.type !== 'orca.initialize' ||
    started ||
    typeof message.pairingInput !== 'string' ||
    typeof message.environmentId !== 'string'
  ) {
    return
  }
  try {
    const sessionEditor: VSCodeSessionEditor | null =
      'sessionEditor' in message && message.sessionEditor != null
        ? sessionEditorSchema.parse(message.sessionEditor)
        : null
    initializeSessionEditor(sessionEditor)
    if ('location' in message) {
      const location = z
        .enum(['editor', 'sidebar', 'projects', 'projectsEditor'])
        .safeParse(message.location)
      if (location.success) {
        window.__ORCA_VSCODE_VIEW__ = location.data
      }
    }
    const workspaceNavigation = sessionEditor
      ? null
      : newestVSCodeWorkspaceNavigation(
          message.environmentId,
          previousState,
          'workspaceNavigation' in message
            ? { workspaceNavigation: message.workspaceNavigation }
            : null
        )
    const viewState = sessionEditor ? { version: 2, sessionEditor } : { version: 1 }
    vscode.setState({ ...viewState, workspaceNavigation })
    const offer = parseWebPairingInput(message.pairingInput)
    if (!offer) {
      throw new Error('Invalid pairing input')
    }
    const environment = createStoredWebRuntimeEnvironment({ name: 'vscode', offer })
    environment.id = message.environmentId
    environment.preferredEndpointId = `ws-${environment.id}`
    environment.endpoints[0].id = environment.preferredEndpointId
    environment.sessionOnly = true
    window.__ORCA_VSCODE_ENVIRONMENT_ID__ = environment.id
    saveStoredWebRuntimeEnvironment(environment)
    started = true
    void import('../main')
      .then(async () => {
        const { installVSCodeEditorPresentation } = await import('./editor-presentation')
        installVSCodeEditorPresentation(environment.id, sessionEditor, (value) => {
          if (sessionEditor) {
            Object.assign(sessionEditor.session, value)
            vscode.setState({ version: 2, sessionEditor })
          }
          vscode.postMessage({ type: 'orca.editorPresentation', channel, value })
        })
        if (!sessionEditor) {
          const { installVSCodeWorkspaceNavigation } = await import('./workspace-navigation')
          installVSCodeWorkspaceNavigation(environment.id, workspaceNavigation, (navigation) => {
            vscode.setState({ ...viewState, workspaceNavigation: navigation })
            vscode.postMessage({
              type: 'orca.saveNavigation',
              channel,
              value: { workspaceNavigation: navigation }
            })
          })
        }
        if ('location' in message && message.location === 'sidebar') {
          const { installVSCodeSidebarLayout } = await import('./sidebar-layout')
          installVSCodeSidebarLayout()
        }
        const { installSessionEditorDrafts } = await import('./session-editor-drafts')
        installSessionEditorDrafts()
        const { installVSCodeNotificationNavigation } = await import('./notification-navigation')
        installVSCodeNotificationNavigation(vscode, channel, environment.id)
        const { installVSCodeResourceBridge } = await import('./resource-bridge')
        installVSCodeResourceBridge(vscode, channel, environment.id)
        const { subscribeWebRuntimeStatus } = await import('../runtime/client/web-runtime-session')
        subscribeWebRuntimeStatus((snapshot) => {
          vscode.postMessage({ type: 'orca.runtimeStatus', channel, phase: snapshot.transport })
        })
      })
      .catch(() =>
        vscode.postMessage({
          type: 'orca.error',
          channel,
          message: translate('vscode.loadFailed', 'Could not load Orca. Reconnect to try again.')
        })
      )
  } catch {
    vscode.postMessage({
      type: 'orca.error',
      channel,
      message: translate('vscode.invalidPairing', 'Invalid pairing information. Reconnect to Orca.')
    })
  }
})
vscode.postMessage({ type: 'orca.ready', channel })
