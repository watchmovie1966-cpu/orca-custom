import { expect, it } from 'vitest'
import { readVSCodeWorkspaceNavigation } from './workspace-navigation-state'

it('restores a route only for its paired backend and excludes unrelated serialized data', () => {
  const navigation = {
    environmentId: 'paired-backend-one',
    worktreeId: 'repo-one::/workspace',
    repoId: 'repo-one',
    hostTabId: 'agent-session:chat-one',
    activeView: 'terminal'
  }
  const state = { workspaceNavigation: { ...navigation, deviceToken: 'excluded-field' } }
  expect(readVSCodeWorkspaceNavigation(state, 'paired-backend-one')).toEqual(navigation)
  expect(readVSCodeWorkspaceNavigation(state, 'paired-backend-two')).toBeNull()
  expect(readVSCodeWorkspaceNavigation({ version: 1 }, 'paired-backend-one')).toBeNull()
})
