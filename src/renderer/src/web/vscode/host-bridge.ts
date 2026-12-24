type VSCodeApi = { postMessage: (message: unknown) => void }
type PendingRequest = {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

let vscode: VSCodeApi | null = null
let channel = ''
let nextRequestId = 0
const pending = new Map<number, PendingRequest>()

export function postVSCodeHostEvent(type: string): void {
  vscode?.postMessage({ type, channel })
}

export function subscribeVSCodeHostEvent(type: string, callback: () => void): () => void {
  const listener = (event: MessageEvent<unknown>): void => {
    const message = event.data
    if (
      message &&
      typeof message === 'object' &&
      'channel' in message &&
      message.channel === channel &&
      'type' in message &&
      message.type === type
    ) {
      callback()
    }
  }
  window.addEventListener('message', listener)
  return () => window.removeEventListener('message', listener)
}

export function installVSCodeHostBridge(api: VSCodeApi, hostChannel: string): void {
  if (vscode) {
    return
  }
  vscode = api
  channel = hostChannel
  window.addEventListener('message', (event: MessageEvent<unknown>) => {
    const message = event.data
    if (
      !message ||
      typeof message !== 'object' ||
      !('channel' in message) ||
      message.channel !== channel ||
      !('type' in message) ||
      message.type !== 'orca.hostResponse' ||
      !('id' in message) ||
      typeof message.id !== 'number'
    ) {
      return
    }
    const request = pending.get(message.id)
    if (!request) {
      return
    }
    pending.delete(message.id)
    clearTimeout(request.timer)
    if ('error' in message && typeof message.error === 'string') {
      request.reject(new Error(message.error))
    } else {
      request.resolve('value' in message ? message.value : undefined)
    }
  })
  window.addEventListener(
    'pagehide',
    () => {
      for (const request of pending.values()) {
        clearTimeout(request.timer)
        request.reject(new Error('Orca Webview closed'))
      }
      pending.clear()
    },
    { once: true }
  )
}

export function requestVSCodeHost<T>(method: string, value?: unknown): Promise<T> {
  if (!vscode) {
    return Promise.reject(new Error('VS Code host is unavailable'))
  }
  const api = vscode
  return new Promise((resolve, reject) => {
    const id = ++nextRequestId
    const timer = setTimeout(
      () => {
        pending.delete(id)
        reject(new Error('VS Code host request timed out'))
      },
      [
        'pickDirectory',
        'pickFiles',
        'exportPdf',
        'confirmPluginApproval',
        'openSessionEditor'
      ].includes(method)
        ? 300_000
        : method === 'accountSignIn'
          ? 900_000
          : 30_000
    )
    pending.set(id, {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the extension owns the response contract selected by each caller's method and T.
      resolve: (result) => resolve(result as T),
      reject,
      timer
    })
    api.postMessage({ type: 'orca.hostRequest', channel, id, method, value })
  })
}
