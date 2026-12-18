const vscode = require('vscode')
const fs = require('node:fs/promises')
const path = require('node:path')
const { query } = require('./backend.cjs')
const { parsePairing, parseExternalUrl, parseOpenResourceUri } = require('./security.cjs')
const { webviewHtml } = require('./webview.cjs')
const { describeResource, handleNativeRequest } = require('./native.cjs')
const { installWindowsMenu, uninstallWindowsMenu } = require('./windows-menu.cjs')
const { createNativeCompanion } = require('./native-companion.cjs')
const { createDesktopServices } = require('./desktop-services.cjs')
const { createNotifications } = require('./notifications.cjs')
const { registerSidebar } = require('./sidebar.cjs')
const { createSessionEditors } = require('./session-editors.cjs')

const SECRET_KEY = 'orca.runtimePairing.v1'

async function activate(context) {
  let pairing = null
  let panel
  let channel
  let clientReady = false
  let nextResourceId = 0
  const resourceJobs = new Map()
  let pendingNotification
  const companion = createNativeCompanion(context.extensionUri.fsPath)
  const notifications = createNotifications(
    vscode,
    context,
    () => pairing,
    companion,
    async (target) => {
      if (target && sessionEditors.revealNotification(target)) {
        return
      }
      pendingNotification = target
      await openWorkbench()
      await sendNotification()
    }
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
  status.text = '$(comment-discussion) Orca'
  status.command = 'orca.openWorkbench'
  status.tooltip = '打开 Orca Webview 工作区'
  status.show()
  context.subscriptions.push(status)
  registerSidebar(vscode, context)

  const diagnostics = () => ({
    paired: Boolean(pairing),
    endpoint: pairing ? new URL(pairing.endpoint).origin : null,
    editorOpen: Boolean(panel),
    runtimeTransport: runtimePhase,
    interface: 'shared-web-client',
    version: context.extension.packageJSON.version
  })

  async function savePairing(input) {
    const next = parsePairing(input)
    await query(['repo', 'list'], next.input)
    await context.secrets.store(SECRET_KEY, next.input)
    sessionEditors.closeAll()
    panel?.dispose()
    pendingNotification = undefined
    pairing = next
    await vscode.commands.executeCommand('setContext', 'orca.connected', true)
  }

  async function handleHostRequest(webview, message) {
    if (!Number.isSafeInteger(message.id) || message.id < 1) {
      return
    }
    let value
    try {
      switch (message.method) {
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

  async function openWorkbench(restoredPanel) {
    if (!pairing) {
      return connectLocal()
    }
    if (panel) {
      if (restoredPanel && restoredPanel !== panel) {
        restoredPanel.dispose()
        return
      }
      panel.reveal(vscode.ViewColumn.Active)
      return
    }
    const nextPanel =
      restoredPanel ||
      vscode.window.createWebviewPanel('orca.chat', 'Orca', vscode.ViewColumn.Active, {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'dist', 'web')]
      })
    nextPanel.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'dist', 'web')]
    }
    panel = nextPanel
    channel = undefined
    clientReady = false
    nextPanel.iconPath = vscode.Uri.joinPath(context.extensionUri, 'media', 'orca.svg')
    nextPanel.onDidDispose(
      () => {
        if (panel === nextPanel) {
          panel = undefined
          channel = undefined
          clientReady = false
          resourceJobs.clear()
          runtimePhase = 'disconnected'
        }
      },
      null,
      context.subscriptions
    )
    nextPanel.webview.onDidReceiveMessage(
      async (message) => {
        if (!message || typeof message !== 'object' || panel !== nextPanel || !pairing) {
          return
        }
        if (
          message.type === 'orca.ready' &&
          typeof message.channel === 'string' &&
          /^[0-9a-f-]{36}$/i.test(message.channel)
        ) {
          channel = message.channel
        }
        if (!channel || message.channel !== channel) {
          return
        }
        switch (message.type) {
          case 'orca.ready':
            await nextPanel.webview.postMessage({
              type: 'orca.initialize',
              channel,
              pairingInput: pairing.input,
              environmentId: pairing.environmentId
            })
            sessionEditors.attachMain(nextPanel, channel)
            break
          case 'orca.hostRequest':
            await handleHostRequest(nextPanel.webview, message)
            break
          case 'orca.clientReady':
            clientReady = true
            await sendResources()
            await sendNotification()
            break
          case 'orca.notificationResult':
            if (typeof message.error === 'string') {
              void vscode.window.showErrorMessage(`Orca: ${message.error}`)
            }
            break
          case 'orca.resourceResult':
            if (resourceJobs.delete(message.id) && typeof message.error === 'string') {
              void vscode.window.showErrorMessage(`Orca: ${message.error}`)
            }
            break
          case 'orca.runtimeStatus':
            if (['unknown', 'connecting', 'ready', 'disconnected'].includes(message.phase)) {
              runtimePhase = message.phase
              status.tooltip = `Orca · ${runtimePhase}`
            }
            break
          case 'orca.error':
            void vscode.window.showErrorMessage(
              'Orca 界面连接失败，请运行“Orca: 连接本机后端”重试。'
            )
            break
        }
      },
      null,
      context.subscriptions
    )
    try {
      nextPanel.webview.html = await webviewHtml(nextPanel.webview, context.extensionUri, pairing)
    } catch (error) {
      nextPanel.dispose()
      throw error
    }
  }

  async function connectLocal() {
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
    await openWorkbench()
  }

  async function sendResources() {
    if (!panel || !channel || !clientReady) {
      return
    }
    for (const [id, job] of resourceJobs) {
      if (job.sent) {
        continue
      }
      job.sent = true
      await panel.webview.postMessage({
        type: 'orca.openResources',
        channel,
        id,
        resources: job.resources
      })
    }
  }

  async function sendNotification() {
    if (!panel || !channel || !clientReady || !pendingNotification) {
      return
    }
    const target = pendingNotification
    if (await panel.webview.postMessage({ type: 'orca.openNotification', channel, target })) {
      if (pendingNotification === target) {
        pendingNotification = undefined
      }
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
    resourceJobs.set(++nextResourceId, { resources, sent: false })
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
    'orca.connectLocal': connectLocal,
    'orca.connectPairing': async () => {
      const input = await vscode.window.showInputBox({
        title: 'Orca 配对',
        prompt: '粘贴本机 Orca 的运行时配对链接',
        password: true,
        ignoreFocusOut: true
      })
      if (input) {
        await savePairing(input)
        await openWorkbench()
      }
    },
    'orca.disconnect': async () => {
      sessionEditors.closeAll()
      panel?.dispose()
      pendingNotification = undefined
      await context.secrets.delete(SECRET_KEY)
      pairing = null
      await vscode.commands.executeCommand('setContext', 'orca.connected', false)
    },
    'orca.refresh': async () => {
      if (!panel || !pairing) {
        return openWorkbench()
      }
      channel = undefined
      clientReady = false
      for (const job of resourceJobs.values()) {
        job.sent = false
      }
      panel.webview.html = await webviewHtml(panel.webview, context.extensionUri, pairing)
    },
    'orca.settings': () =>
      vscode.commands.executeCommand(
        'workbench.action.openSettings',
        '@ext:orca-local.orca-workbench'
      ),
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
  context.subscriptions.push({ dispose: () => panel?.dispose() })
  const stored = await context.secrets.get(SECRET_KEY)
  if (stored) {
    try {
      pairing = parsePairing(stored)
      await vscode.commands.executeCommand('setContext', 'orca.connected', true)
    } catch {
      await context.secrets.delete(SECRET_KEY)
    }
  }
  context.subscriptions.push(
    vscode.window.registerWebviewPanelSerializer('orca.sessionEditor', {
      deserializeWebviewPanel: async (restoredPanel, state) =>
        sessionEditors.restore(restoredPanel, state)
    }),
    vscode.window.registerWebviewPanelSerializer('orca.chat', {
      deserializeWebviewPanel: async (restoredPanel) => {
        if (!pairing) {
          restoredPanel.dispose()
          return
        }
        await openWorkbench(restoredPanel)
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
