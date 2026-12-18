const vscode = require('vscode')
const { query } = require('./backend.cjs')
const { parsePairing, pathKey, resolveWorkspaceFile } = require('./security.cjs')
const { ProjectTree, FileTree, ToolTree } = require('./trees.cjs')
const { webviewHtml } = require('./webview.cjs')

const SECRET_KEY = 'orca.runtimePairing.v1'

async function activate(context) {
  const model = {
    pairing: null,
    repos: [],
    workspaces: [],
    selected: null,
    runtimePhase: '',
    bridgeReady: false,
    rendererSelectedPath: null
  }
  const projects = new ProjectTree(model)
  const files = new FileTree(model)
  const tools = new ToolTree(model)
  let panel
  let refreshing
  context.subscriptions.push(
    projects,
    files,
    tools,
    vscode.window.createTreeView('orca.projects', { treeDataProvider: projects }),
    vscode.window.createTreeView('orca.files', { treeDataProvider: files }),
    vscode.window.createTreeView('orca.connection', { treeDataProvider: tools })
  )

  const diagnostics = () => ({
    paired: Boolean(model.pairing),
    endpoint: model.pairing ? new URL(model.pairing.endpoint).origin : null,
    projectCount: model.repos.length,
    workspaceCount: model.workspaces.length,
    selectedPath: model.selected?.path || null,
    editorOpen: Boolean(panel),
    rendererReady: model.bridgeReady,
    rendererSelectedPath: model.rendererSelectedPath,
    runtimeTransport: model.runtimePhase,
    version: context.extension.packageJSON.version
  })

  const refreshTrees = () => {
    projects.refresh()
    files.refresh()
    tools.refresh()
  }
  const sendSelection = () => {
    if (panel && model.bridgeReady && model.selected) {
      void panel.webview.postMessage({ type: 'orca.selectWorkspace', path: model.selected.path })
    }
  }
  async function refresh() {
    if (!model.pairing) {
      return
    }
    if (refreshing) {
      return refreshing
    }
    const pairing = model.pairing
    refreshing = (async () => {
      const [repoResult, workspaceResult] = await Promise.all([
        query(['repo', 'list'], pairing.input),
        query(['worktree', 'list'], pairing.input)
      ])
      if (model.pairing !== pairing) {
        return
      }
      model.repos = Array.isArray(repoResult.repos)
        ? repoResult.repos.filter(
            (row) => typeof row.id === 'string' && typeof row.path === 'string'
          )
        : []
      model.workspaces = Array.isArray(workspaceResult.worktrees)
        ? workspaceResult.worktrees.filter(
            (row) => typeof row.id === 'string' && typeof row.path === 'string' && !row.isArchived
          )
        : []
      const saved = model.selected?.path || context.workspaceState.get('selectedPath')
      model.selected =
        model.workspaces.find((row) => saved && pathKey(row.path) === pathKey(saved)) || null
      refreshTrees()
      sendSelection()
    })().finally(() => {
      refreshing = undefined
    })
    return refreshing
  }

  async function savePairing(input) {
    const pairing = parsePairing(input)
    // Verify access before replacing a working connection.
    await query(['repo', 'list'], pairing.input)
    await context.secrets.store(SECRET_KEY, pairing.input)
    panel?.dispose()
    model.pairing = pairing
    model.runtimePhase = ''
    await vscode.commands.executeCommand('setContext', 'orca.connected', true)
    await refresh()
  }

  async function showPanel() {
    if (!model.pairing) {
      throw new Error('先运行“Orca: 连接本机后端”或使用配对链接连接。')
    }
    if (panel) {
      panel.reveal(vscode.ViewColumn.Active)
      return
    }
    const nextPanel = vscode.window.createWebviewPanel(
      'orca.chat',
      'Orca',
      vscode.ViewColumn.Active,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'dist', 'web')]
      }
    )
    panel = nextPanel
    model.bridgeReady = false
    model.rendererSelectedPath = null
    nextPanel.onDidDispose(
      () => {
        if (panel === nextPanel) {
          panel = undefined
          model.bridgeReady = false
          model.runtimePhase = ''
          tools.refresh()
        }
      },
      null,
      context.subscriptions
    )
    nextPanel.webview.onDidReceiveMessage(
      async (message) => {
        if (!message || typeof message !== 'object' || panel !== nextPanel) {
          return
        }
        switch (message.type) {
          case 'orca.ready':
            if (model.pairing) {
              await nextPanel.webview.postMessage({
                type: 'orca.initialize',
                pairingInput: model.pairing.input,
                environmentId: model.pairing.environmentId
              })
            }
            break
          case 'orca.bridgeReady':
            model.bridgeReady = true
            sendSelection()
            break
          case 'orca.workspaceSelected': {
            if (typeof message.path !== 'string') {
              break
            }
            const selected = model.workspaces.find(
              (row) => pathKey(row.path) === pathKey(message.path)
            )
            if (selected) {
              model.rendererSelectedPath = selected.path
            }
            if (selected && selected !== model.selected) {
              model.selected = selected
              await context.workspaceState.update('selectedPath', selected.path)
              files.refresh()
            }
            break
          }
          case 'orca.runtimeStatus':
            if (['unknown', 'connecting', 'ready', 'disconnected'].includes(message.phase)) {
              model.runtimePhase = message.phase
              tools.refresh()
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
      nextPanel.webview.html = await webviewHtml(
        nextPanel.webview,
        context.extensionUri,
        model.pairing
      )
    } catch (error) {
      nextPanel.dispose()
      throw error
    }
  }

  async function openWorkbench() {
    await showPanel()
    await vscode.commands.executeCommand('workbench.view.extension.orcaNavigation')
    await vscode.commands.executeCommand('workbench.view.extension.orcaTools')
  }

  async function selectWorkspace(id) {
    if (!model.pairing) {
      throw new Error('尚未连接 Orca 后端。')
    }
    if (!model.workspaces.length) {
      await refresh()
    }
    let selected = typeof id === 'string' ? model.workspaces.find((row) => row.id === id) : null
    if (!selected && id !== undefined) {
      throw new Error('工作区已变化，请刷新项目后重试。')
    }
    if (!selected) {
      const pick = await vscode.window.showQuickPick(
        model.workspaces.map((row) => ({
          label: row.displayName || row.branch || row.path,
          description: row.path,
          row
        })),
        { placeHolder: '选择 Orca 工作区' }
      )
      selected = pick?.row
    }
    if (!selected) {
      return
    }
    model.selected = selected
    await context.workspaceState.update('selectedPath', selected.path)
    files.refresh()
    await showPanel()
    sendSelection()
  }

  const handlers = {
    'orca.connectLocal': async () => {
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
    },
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
      panel?.dispose()
      await context.secrets.delete(SECRET_KEY)
      model.pairing = null
      model.selected = null
      model.repos = []
      model.workspaces = []
      model.runtimePhase = ''
      await vscode.commands.executeCommand('setContext', 'orca.connected', false)
      refreshTrees()
    },
    'orca.openWorkbench': openWorkbench,
    'orca.openWorkspace': selectWorkspace,
    'orca.refresh': async () => {
      await refresh()
      files.refresh()
    },
    'orca.openFile': async (candidate) => {
      if (!model.selected) {
        throw new Error('先选择 Orca 工作区。')
      }
      const file = await resolveWorkspaceFile(model.selected.path, candidate)
      const document = await vscode.workspace.openTextDocument(vscode.Uri.file(file))
      await vscode.window.showTextDocument(document, { preview: true })
    },
    'orca.newTerminal': async () => {
      if (!model.selected) {
        throw new Error('先选择 Orca 工作区。')
      }
      const cwd = await resolveWorkspaceFile(model.selected.path, model.selected.path)
      vscode.window.createTerminal({ name: 'Orca 工作区', cwd }).show()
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
  try {
    const stored = await context.secrets.get(SECRET_KEY)
    if (stored) {
      model.pairing = parsePairing(stored)
      await vscode.commands.executeCommand('setContext', 'orca.connected', true)
      await refresh()
    }
  } catch {
    model.runtimePhase = 'disconnected'
    tools.refresh()
  }
  return { diagnostics }
}

module.exports = { activate }
