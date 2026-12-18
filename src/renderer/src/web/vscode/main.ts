import './vscode.css'
import { parseWebPairingInput } from '../pairing/web-pairing'
import {
  createStoredWebRuntimeEnvironment,
  saveStoredWebRuntimeEnvironment
} from '../pairing/web-runtime-environment'

type VSCodeApi = { postMessage: (message: unknown) => void }
declare const acquireVsCodeApi: () => VSCodeApi

const vscode = acquireVsCodeApi()
window.__ORCA_VSCODE__ = true
document.documentElement.dataset.orcaVscode = ''
let started = false

window.addEventListener('message', (event: MessageEvent<unknown>) => {
  const message = event.data
  if (
    !message ||
    typeof message !== 'object' ||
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
    const offer = parseWebPairingInput(message.pairingInput)
    if (!offer) {
      throw new Error('Invalid pairing input')
    }
    const environment = createStoredWebRuntimeEnvironment({ name: 'Orca · VS Code', offer })
    environment.id = message.environmentId
    environment.preferredEndpointId = `ws-${environment.id}`
    environment.endpoints[0].id = environment.preferredEndpointId
    environment.sessionOnly = true
    saveStoredWebRuntimeEnvironment(environment)
    started = true
    void import('../main')
      .then(async () => {
        const { installVSCodeWorkspaceBridge } = await import('./workspace-bridge')
        installVSCodeWorkspaceBridge(vscode)
      })
      .catch(() =>
        vscode.postMessage({ type: 'orca.error', message: 'Orca 界面加载失败，请重新连接。' })
      )
  } catch {
    vscode.postMessage({ type: 'orca.error', message: '配对信息无效，请重新连接 Orca。' })
  }
})
vscode.postMessage({ type: 'orca.ready' })
