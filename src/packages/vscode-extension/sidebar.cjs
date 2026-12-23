const { navigationSetting } = require('./navigation-settings.cjs')
const { editorIcon } = require('./editor-presentation.cjs')

const ENTRIES = [
  ['打开 Orca 工作区', 'orca.openWorkbench', 'layout'],
  ['项目与会话（编辑区）', 'orca.openProjectsEditor', 'layout-sidebar-left'],
  ['打开本机文件夹', 'orca.openLocalFolder', 'folder-opened'],
  ['打开本机文件', 'orca.openLocalFile', 'go-to-file'],
  ['连接本机后端', 'orca.connectLocal', 'plug'],
  ['使用配对链接连接', 'orca.connectPairing', 'link'],
  ['插件设置', 'orca.settings', 'settings-gear']
]

function registerSidebar(vscode, context, resolveWebviewView, resolveProjectsView) {
  const changed = new vscode.EventEmitter()
  context.subscriptions.push(
    changed,
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (
        event.affectsConfiguration('orca.notificationOpenLocation') ||
        event.affectsConfiguration('orca.projectSessionOpenLocation')
      ) {
        changed.fire()
      }
    }),
    vscode.window.registerTreeDataProvider('orca.launcher', {
      onDidChangeTreeData: changed.event,
      getChildren: (entry) =>
        entry
          ? []
          : [
              ...ENTRIES,
              [
                `通知打开位置：${navigationSetting(vscode, 'notificationOpenLocation').label}`,
                'orca.configureNotificationLocation',
                'bell'
              ],
              [
                `辅助侧栏会话打开位置：${navigationSetting(vscode, 'projectSessionOpenLocation').label}`,
                'orca.configureProjectSessionLocation',
                'go-to-file'
              ]
            ],
      getTreeItem: ([label, command, icon]) => {
        const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None)
        item.id = command
        item.command = { command, title: label }
        item.iconPath =
          command === 'orca.openProjectsEditor'
            ? editorIcon(vscode, context.extensionUri, 'projects')
            : new vscode.ThemeIcon(icon)
        item.tooltip = command === 'orca.openWorkbench' ? '在编辑区打开完整 Orca 工作区' : label
        return item
      }
    }),
    vscode.window.registerWebviewViewProvider(
      'orca.auxiliaryWorkbench',
      { resolveWebviewView },
      { webviewOptions: { retainContextWhenHidden: true } }
    ),
    vscode.window.registerWebviewViewProvider(
      'orca.projectNavigator',
      { resolveWebviewView: resolveProjectsView },
      { webviewOptions: { retainContextWhenHidden: true } }
    )
  )
}

function sidebarWelcomeHtml(location = 'sidebar') {
  const projects = location === 'projects' || location === 'projectsEditor'
  const connect =
    location === 'projectsEditor'
      ? 'orca.connectProjectsEditor'
      : projects
        ? 'orca.connectProjects'
        : 'orca.connectAuxiliary'
  const pair =
    location === 'projectsEditor'
      ? 'orca.connectProjectsEditorPairing'
      : projects
        ? 'orca.connectProjectsPairing'
        : 'orca.connectAuxiliaryPairing'
  const description = projects
    ? '连接本机后端，查看项目、工作区和聊天会话列表。'
    : '连接本机后端，在辅助侧边栏中使用工作区。'
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{padding:16px;color:var(--vscode-foreground);font-family:var(--vscode-font-family);font-size:var(--vscode-font-size)}a{display:block;margin-top:12px;padding:8px;text-align:center;color:var(--vscode-button-foreground);background:var(--vscode-button-background);text-decoration:none}a:hover{background:var(--vscode-button-hoverBackground)}a:focus-visible{outline:1px solid var(--vscode-focusBorder);outline-offset:2px}</style></head>
<body><p>${description}</p><a href="command:${connect}">连接本机后端</a><a href="command:${pair}">使用配对链接连接</a></body></html>`
}

module.exports = { registerSidebar, sidebarWelcomeHtml }
