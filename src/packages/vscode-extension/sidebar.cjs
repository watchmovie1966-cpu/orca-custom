const ENTRIES = [
  ['打开 Orca 工作区', 'orca.openWorkbench', 'layout'],
  ['打开本机文件夹', 'orca.openLocalFolder', 'folder-opened'],
  ['打开本机文件', 'orca.openLocalFile', 'go-to-file'],
  ['连接本机后端', 'orca.connectLocal', 'plug'],
  ['使用配对链接连接', 'orca.connectPairing', 'link'],
  ['插件设置', 'orca.settings', 'settings-gear']
]

function registerSidebar(vscode, context) {
  context.subscriptions.push(
    vscode.window.registerTreeDataProvider('orca.launcher', {
      getChildren: (entry) => (entry ? [] : ENTRIES),
      getTreeItem: ([label, command, icon]) => {
        const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None)
        item.id = command
        item.command = { command, title: label }
        item.iconPath = new vscode.ThemeIcon(icon)
        item.tooltip = command === 'orca.openWorkbench' ? '在编辑区打开完整 Orca 工作区' : label
        return item
      }
    })
  )
}

module.exports = { registerSidebar }
