const vscode = require('vscode')
const fs = require('node:fs/promises')
const path = require('node:path')
const { resolveWorkspaceFile } = require('./security.cjs')

class Tree {
  constructor() {
    this.emitter = new vscode.EventEmitter()
    this.onDidChangeTreeData = this.emitter.event
  }
  refresh() {
    this.emitter.fire()
  }
  getTreeItem(item) {
    return item
  }
  dispose() {
    this.emitter.dispose()
  }
}

class ProjectTree extends Tree {
  constructor(model) {
    super()
    this.model = model
  }
  getChildren(parent) {
    if (parent) {
      return parent.children || []
    }
    return this.model.repos.map((repo) => {
      const children = this.model.workspaces
        .filter((row) => row.repoId === repo.id)
        .map((row) => {
          const item = new vscode.TreeItem(row.displayName || row.branch || path.basename(row.path))
          item.description = row.branch || undefined
          item.tooltip = row.path
          item.iconPath = new vscode.ThemeIcon('folder-opened')
          item.command = {
            command: 'orca.openWorkspace',
            title: '打开 Orca 工作区',
            arguments: [row.id]
          }
          item.contextValue = 'orcaWorkspace'
          return item
        })
      const item = new vscode.TreeItem(
        repo.displayName || path.basename(repo.path),
        vscode.TreeItemCollapsibleState.Expanded
      )
      item.description = `${children.length}`
      item.tooltip = repo.path
      item.iconPath = new vscode.ThemeIcon(repo.kind === 'folder' ? 'folder' : 'repo')
      item.children = children
      return item
    })
  }
}

class FileTree extends Tree {
  constructor(model) {
    super()
    this.model = model
  }
  async getChildren(parent) {
    const root = this.model.selected?.path
    if (!root) {
      return []
    }
    try {
      const directory = await resolveWorkspaceFile(root, parent?.filePath || root)
      const entries = (await fs.readdir(directory, { withFileTypes: true }))
        .filter((entry) => entry.name !== '.git' && !entry.isSymbolicLink())
        .sort(
          (a, b) =>
            Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name)
        )
      return entries.map((entry) => {
        const filePath = path.join(directory, entry.name)
        const item = new vscode.TreeItem(
          entry.name,
          entry.isDirectory()
            ? vscode.TreeItemCollapsibleState.Collapsed
            : vscode.TreeItemCollapsibleState.None
        )
        item.filePath = filePath
        item.resourceUri = vscode.Uri.file(filePath)
        if (!entry.isDirectory()) {
          item.command = { command: 'orca.openFile', title: '打开文件', arguments: [filePath] }
        }
        return item
      })
    } catch {
      return [new vscode.TreeItem('无法读取此工作区目录')]
    }
  }
}

class ToolTree extends Tree {
  constructor(model) {
    super()
    this.model = model
  }
  getChildren() {
    const connection = new vscode.TreeItem(this.model.pairing ? '后端已配对' : '尚未连接')
    connection.description = this.model.runtimePhase || ''
    connection.iconPath = new vscode.ThemeIcon(this.model.pairing ? 'plug' : 'debug-disconnect')
    const actions = [
      ['打开聊天工作区', 'orca.openWorkbench', 'comment-discussion'],
      ['连接本机 Orca', 'orca.connectLocal', 'plug'],
      ['刷新项目与文件', 'orca.refresh', 'refresh'],
      ['新建 VS Code 终端', 'orca.newTerminal', 'terminal'],
      ['查看连接诊断', 'orca.diagnostics', 'info'],
      ['插件设置', 'orca.settings', 'settings-gear']
    ].map(([label, command, icon]) => {
      const item = new vscode.TreeItem(label)
      item.iconPath = new vscode.ThemeIcon(icon)
      item.command = { command, title: label }
      return item
    })
    return [connection, ...actions]
  }
}

module.exports = { ProjectTree, FileTree, ToolTree }
