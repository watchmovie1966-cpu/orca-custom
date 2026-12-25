const vscode = require('vscode')
const fs = require('node:fs/promises')
const path = require('node:path')
const { query } = require('./backend.cjs')
const { parsePairing, parseExternalUrl, parseOpenResourceUri } = require('./security.cjs')
const { describeResource, handleNativeRequest } = require('./native.cjs')
const { installWindowsMenu, uninstallWindowsMenu } = require('./windows-menu.cjs')
const { createNativeCompanion } = require('./native-companion.cjs')
const { createDesktopServices } = require('./desktop-services.cjs')
const { createNotifications } = require('./notifications.cjs')
const { createWorkbenchViews } = require('./workbench-views.cjs')
const { createSessionEditors } = require('./session-editors.cjs')
const { createNavigationRouter } = require('./navigation-router.cjs')
const { configureNavigation } = require('./navigation-settings.cjs')
const { createProjectSessionCommands } = require('./project-session-commands.cjs')

const SECRET_KEY = 'orca.runtimePairing.v1'

async function activate(context) {
  let pairing = null
  let nextResourceId = 0
  const resourceJobs = new Map()
  const companion = createNativeCompanion(context.extensionUri.fsPath)
  const notifications = createNotifications(
    vscode,
    context,
    () => pairing,
    companion,
    (target) => navigation.openNotification(target)
  )
  const services = createDesktopServices(vscode, () => pairing, notifications)
  const sessionEditors = createSessionEditors(
    vscode,
    context,
    () => pairing,
    handleHostRequest,
    () => openWorkbench()
  )
  context.subscriptions.push(companion, services, sessionEditors)
  let runtimePhase = 'disconnected'
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 20)
  status.text = '$(comment-discussion)'
  status.command = 'orca.openWorkbench'
  status.tooltip = '打开 Orca Webview 工作区'
  status.show()
  context.subscriptions.push(status)
  const workbench = createWorkbenchViews(vscode, context, {
    getPairing: () => pairing,
    sessionEditors,
    handleHostRequest,
    onRuntimeStatus: (phase) => {
      runtimePhase = phase
      status.tooltip = `Orca · ${phase}`
    },
    onReady: async (surface) => {
      await sendResources(surface)
      await navigation.flush(surface)
      await projectSessions.ready(surface)
    },
    onProjectNavigatorFocus: (surface) => projectSessions.focused(surface),
    onProjectNavigatorReady: (surface) => projectSessions.ready(surface),
    onResult: (surface, message) => {
      if (message.type === 'orca.notificationResult' && !navigation.result(surface, message)) {
        return
      }
      if (message.type === 'orca.resourceResult') {
        const job = resourceJobs.get(message.id)
        if (!job || job.location !== surface.location) {
          return
        }
        resourceJobs.delete(message.id)
      }
      if (typeof message.error === 'string') {
        void vscode.window.showErrorMessage(`Orca: ${message.error}`)
      }
    },
    onDispose: (surface) => {
      navigation.disposeSurface(surface)
      projectSessions.dispose(surface)
      for (const [id, job] of resourceJobs) {
        if (job.location === surface.location) {
          resourceJobs.delete(id)
        }
      }
    }
  })
  const navigation = createNavigationRouter(
    vscode,
    () => pairing,
    workbench,
    sessionEditors,
    openWorkbench
  )
  const projectSessions = createProjectSessionCommands(workbench, openWorkbench)

  const diagnostics = () => ({
    paired: Boolean(pairing),
    endpoint: pairing ? new URL(pairing.endpoint).origin : null,
    editorOpen: Boolean(workbench.get('editor')),
    sidebarOpen: Boolean(workbench.get('sidebar')?.view.visible),
    projectsOpen: Boolean(workbench.get('projects')?.view.visible),
    projectsEditorOpen: Boolean(workbench.get('projectsEditor')),
    location: workbench.location,
    surfaces: ['editor', 'sidebar', 'projects', 'projectsEditor'].flatMap((location) => {
      const surface = workbench.get(location)
      return surface
        ? [{ location, visible: surface.view.visible, ready: surface.ready, phase: surface.phase }]
        : []
    }),
    runtimeTransport: runtimePhase,
    interface: 'shared-web-client',
    version: context.extension.packageJSON.version
  })

  async function savePairing(input) {
    const next = parsePairing(input)
    await query(['repo', 'list'], next.input)
    await context.secrets.store(SECRET_KEY, next.input)
    sessionEditors.closeAll()
    navigation.clear()
    resourceJobs.clear()
    pairing = next
    await vscode.commands.executeCommand('setContext', 'orca.connected', true)
    await workbench.reloadAll()
  }

  async function handleHostRequest(webview, message) {
    if (!Number.isSafeInteger(message.id) || message.id < 1) {
      return
    }
    let value
    try {
      switch (message.method) {
        case 'openProjectTerminal':
          value = await navigation.openProjectTerminal(message.value, webview)
          break
        case 'openProjectSession':
          value = await navigation.openProjectSession(message.value, webview)
          break
        case 'openSessionEditor':
        case 'sessionEditors':
        case 'sessionEditorBootstrap':
        case 'sessionEditorReady':
        case 'sessionEditorDraft':
        case 'focusSessionEditor':
        case 'returnSessionEditor':
          value = await sessionEditors.request(message.method, message.value, webview)
          break
        case 'openExternal':
          value = await vscode.env.openExternal(vscode.Uri.parse(parseExternalUrl(message.value)))
          if (!value) {
            throw new Error('无法打开此链接。')
          }
          break
        case 'readClipboard':
          value = await vscode.env.clipboard.readText()
          break
        case 'writeClipboard':
          if (typeof message.value !== 'string' || message.value.length > 16 * 1024 * 1024) {
            throw new Error('剪贴板文本无效或过大。')
          }
          await vscode.env.clipboard.writeText(message.value)
          value = null
          break
        case 'revealPath':
        case 'openPath':
        case 'openInEditor':
        case 'pickDirectory':
        case 'pathExists':
        case 'pickFiles':
        case 'prepareDroppedPaths':
          value = await handleNativeRequest(
            vscode,
            message.method,
            message.value,
            pairing.environmentId
          )
          break
        case 'readClipboardImage':
        case 'writeClipboardImage':
        case 'readClipboardFiles':
        case 'clipboardHasImage':
          value = await companion.request(message.method, message.value)
          break
        case 'writeClipboardFile':
          value = await companion.request(
            message.method,
            require('./security.cjs').parseLocalPath(message.value)
          )
          break
        case 'notify':
        case 'dismissNotifications':
        case 'notificationStatus':
        case 'playNotificationSound':
        case 'openNotificationSettings':
        case 'exportPdf':
        case 'accountSignIn':
        case 'cancelAccountSignIn':
        case 'confirmPluginApproval':
        case 'resolvePluginGitSource':
          value = await services.request(message.method, message.value)
          break
        default:
          throw new Error('不支持的宿主操作。')
      }
      await webview.postMessage({
        type: 'orca.hostResponse',
        channel: message.channel,
        id: message.id,
        value
      })
    } catch (error) {
      await webview.postMessage({
        type: 'orca.hostResponse',
        channel: message.channel,
        id: message.id,
        error: error instanceof Error ? error.message : '宿主操作失败。'
      })
    }
  }

  async function openWorkbench(restoredPanel, location = 'editor', restoredState) {
    if (!pairing) {
      return connectLocal(location)
    }
    await workbench.open(location, restoredPanel, restoredState)
  }

  async function connectLocal(location = 'editor') {
    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: '正在连接本机 Orca…' },
      async () => {
        const result = await query(['pair', '--environment', 'local', '--address', '127.0.0.1'])
        if (!result.available || !result.pairingUrl) {
          throw new Error('本机 Orca 暂时无法生成配对链接。')
        }
        await savePairing(result.pairingUrl)
      }
    )
    await openWorkbench(undefined, location)
  }

  async function connectPairing(location = 'editor') {
    const input = await vscode.window.showInputBox({
      title: 'Orca 配对',
      prompt: '粘贴本机 Orca 的运行时配对链接',
      password: true,
      ignoreFocusOut: true
    })
    if (input) {
      await savePairing(input)
      await openWorkbench(undefined, location)
    }
  }

  async function refreshWorkbench(location = 'editor') {
    if (!pairing || !workbench.get(location)) {
      return openWorkbench(undefined, location)
    }
    for (const job of resourceJobs.values()) {
      if (job.location === location) {
        job.sent = false
      }
    }
    await workbench.refresh(location)
  }

  async function sendResources(surface = workbench.active) {
    if (!surface?.ready) {
      return
    }
    for (const [id, job] of resourceJobs) {
      if (job.sent || job.location !== surface.location) {
        continue
      }
      job.sent = await workbench.post(surface, 'orca.openResources', {
        id,
        resources: job.resources
      })
    }
  }

  async function openResources(uri, selected) {
    if (!vscode.workspace.isTrusted) {
      throw new Error('请先信任此 VS Code 工作区，再使用 Orca。')
    }
    const uris = Array.isArray(selected) && selected.length ? selected : uri ? [uri] : []
    if (
      !uris.length ||
      uris.length > 100 ||
      uris.some((entry) => !entry || entry.scheme !== 'file' || typeof entry.fsPath !== 'string')
    ) {
      throw new Error('请选择本机文件或文件夹；远程资源不通过本机入口打开。')
    }
    const folders = (vscode.workspace.workspaceFolders ?? [])
      .filter((entry) => entry.uri.scheme === 'file')
      .map((entry) => entry.uri.fsPath)
    const resources = await Promise.all(
      uris.map((entry) => describeResource(entry.fsPath, folders))
    )
    await openWorkbench()
    if (resourceJobs.size >= 100) {
      throw new Error('待打开的文件过多，请等待 Orca 连接完成。')
    }
    resourceJobs.set(++nextResourceId, { resources, sent: false, location: workbench.location })
    await sendResources()
  }

  async function pickResources(folders) {
    const selected = await vscode.window.showOpenDialog({
      title: folders ? '在 Orca 中打开文件夹' : '在 Orca 中打开文件',
      openLabel: '用 Orca 打开',
      canSelectFiles: !folders,
      canSelectFolders: folders,
      canSelectMany: true
    })
    if (selected?.length) {
      await openResources(undefined, selected)
    }
  }

  const windowsMenuOptions = () => ({
    extensionPath: context.extensionUri.fsPath,
    storagePath: context.globalStorageUri.fsPath,
    codePath: process.execPath,
    scheme: vscode.env.uriScheme
  })

  const handlers = {
    'orca.openWorkbench': () => openWorkbench(),
    'orca.openSidebar': () => openWorkbench(undefined, 'sidebar'),
    'orca.openProjects': () => openWorkbench(undefined, 'projects'),
    'orca.openProjectsEditor': () => openWorkbench(undefined, 'projectsEditor'),
    'orca.toggleProjectSessions': () => projectSessions.toggle(),
    'orca.previousProjectSession': () => projectSessions.previous(),
    'orca.nextProjectSession': () => projectSessions.next(),
    'orca.configureSessionNavigationShortcuts': () =>
      vscode.commands.executeCommand('workbench.action.openGlobalKeybindings', 'Orca: 切换到'),
    'orca.configureProjectSessionsShortcut': () =>
      vscode.commands.executeCommand(
        'workbench.action.openGlobalKeybindings',
        '@command:orca.toggleProjectSessions'
      ),
    'orca.configureNotificationLocation': () =>
      configureNavigation(vscode, 'notificationOpenLocation'),
    'orca.configureProjectSessionLocation': () =>
      configureNavigation(vscode, 'projectSessionOpenLocation'),
    'orca.openEditor': () => openWorkbench(undefined, 'editor'),
    'orca.openWorkspace': () => openWorkbench(),
    'orca.openResource': (uri, selected) => openResources(uri, selected),
    'orca.openLocalFolder': () => pickResources(true),
    'orca.openLocalFile': () => pickResources(false),
    'orca.installWindowsMenu': async () => {
      await installWindowsMenu(windowsMenuOptions())
      void vscode.window.showInformationMessage(
        '已添加“用 Orca（VS Code）打开”右键菜单。Windows 11 中可在“显示更多选项”内找到。'
      )
    },
    'orca.uninstallWindowsMenu': async () => {
      await uninstallWindowsMenu(context.globalStorageUri.fsPath)
      void vscode.window.showInformationMessage('已移除 Orca 的 Windows 右键菜单。')
    },
    'orca.connectLocal': () => connectLocal(),
    'orca.connectAuxiliary': () => connectLocal('sidebar'),
    'orca.connectProjects': () => connectLocal('projects'),
    'orca.connectProjectsEditor': () => connectLocal('projectsEditor'),
    'orca.connectPairing': () => connectPairing(),
    'orca.connectAuxiliaryPairing': () => connectPairing('sidebar'),
    'orca.connectProjectsPairing': () => connectPairing('projects'),
    'orca.connectProjectsEditorPairing': () => connectPairing('projectsEditor'),
    'orca.disconnect': async () => {
      sessionEditors.closeAll()
      workbench.get('editor')?.view.dispose()
      navigation.clear()
      resourceJobs.clear()
      await context.secrets.delete(SECRET_KEY)
      pairing = null
      await vscode.commands.executeCommand('setContext', 'orca.connected', false)
      await workbench.reloadAll()
    },
    'orca.refresh': () => refreshWorkbench(),
    'orca.refreshSidebar': () => refreshWorkbench('sidebar'),
    'orca.refreshProjects': () => refreshWorkbench('projects'),
    'orca.refreshProjectsEditor': () => refreshWorkbench('projectsEditor'),
    'orca.settings': () =>
      vscode.commands.executeCommand('workbench.action.openSettings', '@ext:aiself.orca-workbench'),
    'orca.diagnostics': () => diagnostics()
  }
  for (const [name, handler] of Object.entries(handlers)) {
    context.subscriptions.push(
      vscode.commands.registerCommand(name, async (...args) => {
        try {
          const result = await handler(...args)
          if (name === 'orca.diagnostics') {
            void vscode.window.showInformationMessage(JSON.stringify(result))
          }
          return result
        } catch (error) {
          void vscode.window.showErrorMessage(
            error instanceof Error ? error.message : 'Orca 操作失败。'
          )
          throw error
        }
      })
    )
  }
  context.subscriptions.push(workbench)
  const stored = await context.secrets.get(SECRET_KEY)
  if (stored) {
    try {
      pairing = parsePairing(stored)
      await vscode.commands.executeCommand('setContext', 'orca.connected', true)
    } catch {
      await context.secrets.delete(SECRET_KEY)
    }
  }
  workbench.register()
  context.subscriptions.push(
    vscode.window.registerWebviewPanelSerializer('orca.sessionEditor', {
      deserializeWebviewPanel: async (restoredPanel, state) =>
        sessionEditors.restore(restoredPanel, state)
    }),
    vscode.window.registerWebviewPanelSerializer('orca.chat', {
      deserializeWebviewPanel: async (restoredPanel, state) => {
        if (!pairing) {
          restoredPanel.dispose()
          return
        }
        await openWorkbench(restoredPanel, 'editor', state)
      }
    }),
    vscode.window.registerWebviewPanelSerializer('orca.projectNavigatorEditor', {
      deserializeWebviewPanel: async (panel, state) => {
        if (!pairing) {
          panel.dispose()
          return
        }
        await openWorkbench(panel, 'projectsEditor', state)
      }
    })
  )
  context.subscriptions.push(
    vscode.window.registerUriHandler({
      handleUri: async (uri) => {
        try {
          await (uri.path === '/notification'
            ? notifications.handleUri(uri)
            : openResources(vscode.Uri.file(parseOpenResourceUri(uri, vscode.env.uriScheme))))
        } catch (error) {
          void vscode.window.showErrorMessage(
            error instanceof Error ? error.message : '无法打开本机文件。'
          )
        }
      }
    })
  )
  if (process.platform === 'win32') {
    try {
      await fs.access(path.join(context.globalStorageUri.fsPath, 'windows', 'installed.json'))
      await installWindowsMenu(windowsMenuOptions())
    } catch {}
  }
  return { diagnostics }
}

module.exports = { activate }
