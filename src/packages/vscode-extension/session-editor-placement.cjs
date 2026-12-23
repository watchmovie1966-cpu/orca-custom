function sessionEditorPlacement(vscode, panels, mains) {
  const config = vscode.workspace.getConfiguration('orca')
  if (
    panels.size === 0 &&
    vscode.window.tabGroups.all.flatMap((group) => group.tabs).length === 1
  ) {
    const side = config.get('firstSessionEditorPlacement', 'left')
    const main = [...mains.values()].find(({ panel }) => panel.viewColumn !== undefined)
    if (main && (side === 'left' || side === 'right')) {
      return { panel: main.panel, side }
    }
  }
  if (panels.size === 1 && config.get('autoSplitSecondSessionEditor', false) === true) {
    return {
      panel: [...panels.values()][0].panel,
      side: config.get('secondSessionEditorSide', 'right') === 'left' ? 'left' : 'right'
    }
  }
  return null
}

module.exports = { sessionEditorPlacement }
