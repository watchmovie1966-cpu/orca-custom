const { webviewHtml } = require('./webview.cjs')
const { registerSidebar, sidebarWelcomeHtml } = require('./sidebar.cjs')

function createWorkbenchViews(vscode, context, callbacks) {
  const surfaces = new Map()
  let location = 'editor'

  function select(nextLocation) {
    if (location !== nextLocation) {
      location = nextLocation
    }
    callbacks.onRuntimeStatus(surfaces.get(location)?.phase ?? 'disconnected')
  }

  async function render(record) {
    const generation = ++record.generation
    record.channel = undefined
    record.ready = false
    record.phase = 'disconnected'
    if (record.location === location) {
      callbacks.onRuntimeStatus(record.phase)
    }
    record.pairing = callbacks.getPairing()
    callbacks.sessionEditors.detachMain(record.view.webview)
    const webview = record.view.webview
    webview.options = {
      enableScripts: Boolean(record.pairing),
      enableCommandUris: record.pairing
        ? false
        : record.location === 'projects'
          ? ['orca.connectProjects', 'orca.connectProjectsPairing']
          : ['orca.connectAuxiliary', 'orca.connectAuxiliaryPairing'],
      localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'dist', 'web')]
    }
    const html = record.pairing
      ? await webviewHtml(webview, context.extensionUri, record.pairing)
      : sidebarWelcomeHtml(record.location)
    if (
      surfaces.get(record.location) === record &&
      record.generation === generation &&
      record.pairing === callbacks.getPairing()
    ) {
      webview.html = html
    }
  }

  async function bind(view, nextLocation) {
    const record = {
      view,
      location: nextLocation,
      generation: 0,
      channel: undefined,
      ready: false,
      phase: 'disconnected',
      pairing: null
    }
    surfaces.set(nextLocation, record)
    view.onDidDispose(
      () => {
        if (surfaces.get(nextLocation) !== record) {
          return
        }
        surfaces.delete(nextLocation)
        callbacks.sessionEditors.detachMain(view.webview)
        callbacks.onDispose(record)
        if (location === nextLocation) {
          callbacks.onRuntimeStatus('disconnected')
        }
      },
      null,
      context.subscriptions
    )
    view.webview.onDidReceiveMessage(
      async (message) => {
        if (
          !message ||
          typeof message !== 'object' ||
          surfaces.get(nextLocation) !== record ||
          !record.pairing ||
          record.pairing !== callbacks.getPairing()
        ) {
          return
        }
        if (
          message.type === 'orca.ready' &&
          !record.channel &&
          typeof message.channel === 'string' &&
          /^[0-9a-f-]{36}$/i.test(message.channel)
        ) {
          record.channel = message.channel
        }
        if (!record.channel || message.channel !== record.channel) {
          return
        }
        switch (message.type) {
          case 'orca.ready':
            await view.webview.postMessage({
              type: 'orca.initialize',
              channel: record.channel,
              location: nextLocation,
              pairingInput: record.pairing.input,
              environmentId: record.pairing.environmentId
            })
            if (nextLocation !== 'projects') {
              callbacks.sessionEditors.attachMain(view, record.channel)
            }
            break
          case 'orca.hostRequest':
            await callbacks.handleHostRequest(view.webview, message)
            break
          case 'orca.clientReady':
            record.ready = true
            await callbacks.onReady(record)
            break
          case 'orca.notificationResult':
          case 'orca.resourceResult':
            callbacks.onResult(record, message)
            break
          case 'orca.runtimeStatus':
            if (['unknown', 'connecting', 'ready', 'disconnected'].includes(message.phase)) {
              record.phase = message.phase
              if (location === nextLocation) {
                callbacks.onRuntimeStatus(record.phase)
              }
            }
            break
          case 'orca.error':
            void vscode.window.showErrorMessage('界面连接失败，请运行“Orca: 连接本机后端”重试。')
            break
        }
      },
      null,
      context.subscriptions
    )
    await render(record)
    return record
  }

  const controller = {
    get location() {
      return location
    },
    get active() {
      return surfaces.get(location)
    },
    get(location) {
      return surfaces.get(location)
    },
    async open(nextLocation = 'editor', restoredPanel) {
      select(nextLocation)
      if (nextLocation !== 'editor') {
        const viewId =
          nextLocation === 'projects' ? 'orca.projectNavigator' : 'orca.auxiliaryWorkbench'
        await vscode.commands.executeCommand(`${viewId}.focus`)
        surfaces.get(nextLocation)?.view.show(false)
        return
      }
      const existing = surfaces.get('editor')
      if (existing) {
        if (restoredPanel && restoredPanel !== existing.view) {
          restoredPanel.dispose()
        }
        existing.view.reveal(vscode.ViewColumn.Active)
        return
      }
      const panel =
        restoredPanel ||
        vscode.window.createWebviewPanel('orca.chat', '', vscode.ViewColumn.Active, {
          enableScripts: true,
          retainContextWhenHidden: true
        })
      panel.title = ''
      panel.iconPath = vscode.Uri.joinPath(context.extensionUri, 'media', 'orca.svg')
      panel.onDidChangeViewState(
        () => {
          if (panel.active) {
            select('editor')
          }
        },
        null,
        context.subscriptions
      )
      try {
        await bind(panel, 'editor')
      } catch (error) {
        panel.dispose()
        throw error
      }
    },
    register() {
      const resolve = (location) => async (view) => {
        if (view.visible) {
          select(location)
        }
        view.onDidChangeVisibility(
          () => {
            if (view.visible) {
              select(location)
            }
          },
          null,
          context.subscriptions
        )
        await bind(view, location)
      }
      registerSidebar(vscode, context, resolve('sidebar'), resolve('projects'))
    },
    async reloadAll() {
      await Promise.all([...surfaces.values()].map(render))
    },
    async refresh(nextLocation = 'editor') {
      const record = surfaces.get(nextLocation)
      return record ? render(record) : controller.open(nextLocation)
    },
    async post(record, type, value) {
      if (!record?.ready || !record.channel || surfaces.get(record.location) !== record) {
        return false
      }
      return record.view.webview.postMessage({ type, channel: record.channel, ...value })
    },
    dispose() {
      surfaces.get('editor')?.view.dispose()
    }
  }
  return controller
}

module.exports = { createWorkbenchViews }
