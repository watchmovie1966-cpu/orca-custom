import './vscode.css'
import { installVSCodeHostBridge } from './host-bridge'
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

type VSCodeApi = { postMessage: (message: unknown) => void; setState: (state: unknown) => void }
declare const acquireVsCodeApi: () => VSCodeApi

const vscode = acquireVsCodeApi()
vscode.setState({ version: 1 })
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
    const sessionEditor =
      'sessionEditor' in message ? (message.sessionEditor as VSCodeSessionEditor) : null
    initializeSessionEditor(sessionEditor)
    vscode.setState(sessionEditor ? { version: 2, sessionEditor } : { version: 1 })
    const offer = parseWebPairingInput(message.pairingInput)
    if (!offer) {
      throw new Error('Invalid pairing input')
    }
    const environment = createStoredWebRuntimeEnvironment({ name: 'Orca · VS Code', offer })
    environment.id = message.environmentId
    environment.preferredEndpointId = `ws-${environment.id}`
    environment.endpoints[0].id = environment.preferredEndpointId
    environment.sessionOnly = true
    window.__ORCA_VSCODE_ENVIRONMENT_ID__ = environment.id
    saveStoredWebRuntimeEnvironment(environment)
    started = true
    void import('../main')
      .then(async () => {
        const { installSessionEditorDrafts } = await import('./session-editor-drafts')
        installSessionEditorDrafts()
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
          message: 'Orca 界面加载失败，请重新连接。'
        })
      )
  } catch {
    vscode.postMessage({ type: 'orca.error', channel, message: '配对信息无效，请重新连接 Orca。' })
  }
})
vscode.postMessage({ type: 'orca.ready', channel })
