const {
  newestWorkspaceNavigation,
  parseWorkspaceNavigationState
} = require('./navigation-state.cjs')

function createNavigationStore(context, getPairing) {
  const key = (environmentId, location) => `orca.navigation.v1.${environmentId}.${location}`
  return {
    read(location, restoredState) {
      const environmentId = getPairing()?.environmentId
      if (!environmentId) {
        return null
      }
      return newestWorkspaceNavigation(
        environmentId,
        restoredState,
        context.workspaceState.get(key(environmentId, location))
      )
    },
    async save(location, value) {
      const environmentId = getPairing()?.environmentId
      const navigation = parseWorkspaceNavigationState(value, environmentId)
      if (navigation) {
        await context.workspaceState.update(key(environmentId, location), {
          workspaceNavigation: navigation
        })
      }
    }
  }
}

module.exports = { createNavigationStore }
