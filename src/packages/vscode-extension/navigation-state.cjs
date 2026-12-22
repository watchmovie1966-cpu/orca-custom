const VIEWS = new Set([
  'terminal',
  'settings',
  'tasks',
  'activity',
  'automations',
  'space',
  'skills',
  'plugins',
  'artifacts',
  'mobile'
])

function parseWorkspaceNavigationState(value, environmentId) {
  if (typeof environmentId !== 'string' || !environmentId) {
    return null
  }
  const navigation = value?.workspaceNavigation
  if (
    !navigation ||
    navigation.environmentId !== environmentId ||
    !VIEWS.has(navigation.activeView)
  ) {
    return null
  }
  const result = { environmentId }
  for (const key of ['worktreeId', 'repoId', 'hostTabId']) {
    const field = navigation[key]
    if (field !== null && (typeof field !== 'string' || !field || field.length > 4096)) {
      return null
    }
    result[key] = field
  }
  result.activeView = navigation.activeView
  if (navigation.savedAt !== undefined) {
    if (!Number.isFinite(navigation.savedAt) || navigation.savedAt < 0) {
      return null
    }
    result.savedAt = navigation.savedAt
  }
  return result
}

function newestWorkspaceNavigation(environmentId, ...states) {
  return states.reduce((newest, state) => {
    const next = parseWorkspaceNavigationState(state, environmentId)
    return next && (!newest || (next.savedAt ?? 0) > (newest.savedAt ?? 0)) ? next : newest
  }, null)
}

module.exports = { parseWorkspaceNavigationState, newestWorkspaceNavigation }
