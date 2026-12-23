function editorPresentation(value) {
  return Object.fromEntries(
    ['projectName', 'workspaceName', 'title']
      .filter((key) => typeof value?.[key] === 'string' && value[key].length <= 4096)
      .map((key) => [key, value[key].replace(/\p{Cc}/gu, ' ').trim()])
  )
}

function editorTitle(value, fallback) {
  const presentation = editorPresentation(value)
  const parts = ['projectName', 'workspaceName', 'title'].map((key) => presentation[key])
  return [...new Set(parts.filter(Boolean))].join(' · ') || fallback
}

function editorIcon(vscode, extensionUri, name = 'orca') {
  return {
    light: vscode.Uri.joinPath(extensionUri, 'media', `${name}-light.svg`),
    dark: vscode.Uri.joinPath(extensionUri, 'media', `${name}-dark.svg`)
  }
}

module.exports = { editorPresentation, editorTitle, editorIcon }
