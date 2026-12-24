const { webviewHtml } = require('./webview.cjs')
const { registerSidebar, sidebarWelcomeHtml } = require('./sidebar.cjs')
const { createNavigationStore } = require('./navigation-store.cjs')
const { editorPresentation, editorTitle, editorIcon } = require('./editor-presentation.cjs')
const { workbenchEditorPlacement, applyEditorPlacement } = require('./session-editor-placement.cjs')

const panelLocation = (location) => location === 'editor' || location === 'projectsEditor'
const projectLocation = (location) => location === 'projects' || location === 'projectsEditor'

function createWorkbenchViews(vscode, context, callbacks) {
  const surfaces = new Map()
  const navigation = createNavigationStore(context, callbacks.getPairing)
  let location = 'editor'

  const workbenchTitle = (presentation) =>
    vscode.workspace.getConfiguration('orca').get('showWorkbenchEditorTitle', false) === true
      ? editorTitle(presentation, '工作区')
      : ''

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
    record.projectSessionCommandsReady = false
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
        : record.location === 'projectsEditor'
          ? ['orca.connectProjectsEditor', 'orca.connectProjectsEditorPairing']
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

  async function bind(view, nextLocation, restoredState) {
    const webview = view.webview
    const record = {
      view,
      location: nextLocation,
      generation: 0,
      channel: undefined,
      ready: false,
      phase: 'disconnected',
      pairing: null,
      restoredState
    }
    surfaces.set(nextLocation, record)
    view.onDidDispose(
      () => {
        if (surfaces.get(nextLocation) !== record) {
          return
        }
        surfaces.delete(nextLocation)
        callbacks.sessionEditors.detachMain(webview)
        callbacks.onDispose(record)
        if (location === nextLocation) {
          callbacks.onRuntimeStatus('disconnected')
        }
      },
      null,
      context.subscriptions
    )
    webview.onDidReceiveMessage(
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
            await webview.postMessage({
              type: 'orca.initialize',
              channel: record.channel,
              location: nextLocation,
              workspaceNavigation: navigation.read(nextLocation, record.restoredState),
              pairingInput: record.pairing.input,
              environmentId: record.pairing.environmentId
            })
            if (
              surfaces.get(nextLocation) === record &&
              record.pairing === callbacks.getPairing() &&
              !projectLocation(nextLocation)
            ) {
              callbacks.sessionEditors.attachMain(view, record.channel)
            }
            break
          case 'orca.saveNavigation':
            await navigation.save(nextLocation, message.value)
            break
          case 'orca.projectNavigatorFocus':
            if (projectLocation(nextLocation)) {
              callbacks.onProjectNavigatorFocus(record)
            }
            break
          case 'orca.projectNavigatorReady':
            if (projectLocation(nextLocation)) {
              record.projectSessionCommandsReady = true
              await callbacks.onProjectNavigatorReady(record)
            }
            break
          case 'orca.editorPresentation':
            if (nextLocation === 'editor') {
              record.presentation = editorPresentation(message.value)
              view.title = workbenchTitle(record.presentation)
            }
            break
          case 'orca.hostRequest':
            await callbacks.handleHostRequest(webview, message)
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
    async open(nextLocation = 'editor', restoredPanel, restoredState) {
      select(nextLocation)
      if (!panelLocation(nextLocation)) {
        const viewId =
          nextLocation === 'projects' ? 'orca.projectNavigator' : 'orca.auxiliaryWorkbench'
        await vscode.commands.executeCommand(`${viewId}.focus`)
        surfaces.get(nextLocation)?.view.show(false)
        return
      }
      const existing = surfaces.get(nextLocation)
      if (existing) {
        if (restoredPanel && restoredPanel !== existing.view) {
          restoredPanel.dispose()
        }
        existing.view.reveal(existing.view.viewColumn ?? vscode.ViewColumn.Active)
        return
      }
      const placement =
        !restoredPanel && nextLocation === 'editor'
          ? workbenchEditorPlacement(vscode, callbacks.sessionEditors.singlePanel)
          : null
      const panel =
        restoredPanel ||
        vscode.window.createWebviewPanel(
          nextLocation === 'projectsEditor' ? 'orca.projectNavigatorEditor' : 'orca.chat',
          nextLocation === 'projectsEditor' ? '项目与会话' : workbenchTitle(),
          placement?.panel.viewColumn ?? vscode.ViewColumn.Active,
          {
            enableScripts: true,
            retainContextWhenHidden: true
          }
        )
      panel.title = nextLocation === 'projectsEditor' ? '项目与会话' : workbenchTitle()
      panel.iconPath = editorIcon(
        vscode,
        context.extensionUri,
        projectLocation(nextLocation) ? 'projects' : 'orca'
      )
      panel.onDidChangeViewState(
        () => {
          if (panel.active) {
            select(nextLocation)
          }
        },
        null,
        context.subscriptions
      )
      try {
        await bind(panel, nextLocation, restoredState)
        await applyEditorPlacement(vscode, panel, placement)
      } catch (error) {
        panel.dispose()
        throw error
      }
    },
    register() {
      context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration((event) => {
          if (event.affectsConfiguration('orca.showWorkbenchEditorTitle')) {
            const record = surfaces.get('editor')
            if (record) {
              record.view.title = workbenchTitle(record.presentation)
            }
          }
        })
      )
      const resolve = (location) => async (view, context) => {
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
        await bind(view, location, context?.state)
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
      for (const [location, record] of surfaces) {
        if (panelLocation(location)) {
          record.view.dispose()
        }
      }
    }
  }
  return controller
}

module.exports = { createWorkbenchViews }
