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

function workbenchEditorPlacement(vscode, sessionPanel) {
  if (!sessionPanel || vscode.window.tabGroups.all.flatMap((group) => group.tabs).length !== 1) {
    return null
  }
  const side = vscode.workspace.getConfiguration('orca').get('workbenchEditorPlacement', 'right')
  return side === 'left' || side === 'right' ? { panel: sessionPanel, side } : null
}

async function applyEditorPlacement(vscode, panel, placement) {
  if (placement) {
    panel.reveal(placement.panel.viewColumn ?? vscode.ViewColumn.Active)
    await vscode.commands.executeCommand(
      placement.side === 'left'
        ? 'workbench.action.moveEditorToLeftGroup'
        : 'workbench.action.moveEditorToRightGroup'
    )
  }
}

module.exports = { sessionEditorPlacement, workbenchEditorPlacement, applyEditorPlacement }
