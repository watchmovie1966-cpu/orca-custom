const SETTINGS = {
  notificationOpenLocation: {
    title: '通知打开位置',
    fallback: 'editor',
    choices: [
      { value: 'editor', label: '编辑区工作区' },
      { value: 'sidebar', label: '辅助侧栏工作区' }
    ]
  },
  projectSessionOpenLocation: {
    title: '辅助侧栏会话打开位置',
    fallback: 'newTab',
    choices: [
      { value: 'sidebar', label: '辅助侧栏工作区' },
      { value: 'editor', label: '编辑区工作区' },
      { value: 'newTab', label: '独立编辑区标签' }
    ]
  }
}

function navigationSetting(vscode, key) {
  const setting = SETTINGS[key]
  const value = vscode.workspace.getConfiguration('orca').get(key)
  return (
    setting.choices.find((choice) => choice.value === value) ??
    setting.choices.find((choice) => choice.value === setting.fallback)
  )
}

async function configureNavigation(vscode, key) {
  const setting = SETTINGS[key]
  const current = navigationSetting(vscode, key)
  const choice = await vscode.window.showQuickPick(
    setting.choices.map((item) => ({
      ...item,
      description: item.value === current.value ? '当前' : ''
    })),
    { title: setting.title, placeHolder: '选择打开位置' }
  )
  if (choice) {
    const config = vscode.workspace.getConfiguration('orca')
    const target =
      config.inspect(key)?.workspaceValue !== undefined
        ? vscode.ConfigurationTarget.Workspace
        : vscode.ConfigurationTarget.Global
    await config.update(key, choice.value, target)
  }
}

module.exports = { navigationSetting, configureNavigation }
