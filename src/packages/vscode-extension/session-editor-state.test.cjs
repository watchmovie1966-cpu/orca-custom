const { test } = require('node:test')
const assert = require('node:assert/strict')
const { parseSessionEditor, createSessionEditorState } = require('./session-editor-state.cjs')
const { createNavigationStore } = require('./navigation-store.cjs')
const {
  parseWorkspaceNavigationState,
  newestWorkspaceNavigation
} = require('./navigation-state.cjs')

const session = {
  tabId: 'tab-1',
  groupId: 'group-1',
  sessionId: 'session-1',
  worktreeId: 'worktree-1',
  agent: 'codex',
  title: '中文会话',
  environmentId: 'paired-one'
}

test('editor handoff publishes only after readiness and rejects late readiness for a closed target', () => {
  const state = createSessionEditorState()
  const { entry } = state.reserve(session)
  assert.deepEqual(state.snapshot(), [])
  assert.equal(state.reserve({ ...session }).entry.id, entry.id)
  state.activate(entry.id)
  assert.deepEqual(state.snapshot(), [{ id: entry.id, session }])
  state.release(entry.id)
  assert.deepEqual(state.snapshot(), [])
  assert.throws(() => state.activate(entry.id))
})

test('editor restoration cannot overwrite another conversation even with a colliding saved id', () => {
  const state = createSessionEditorState()
  const first = state.reserve(session).entry
  state.activate(first.id)
  const second = state.reserve({ ...session, sessionId: 'session-2' }, first.id).entry
  assert.notEqual(second.id, first.id)
  assert.equal(state.entries.get(first.id), first)
  state.release(second.id)
  assert.equal(state.snapshot()[0].session.sessionId, 'session-1')
})

test('editor state accepts only the current backend and strips credentials and draft contents', () => {
  const parsed = parseSessionEditor(
    { ...session, pairingInput: 'secret', draft: { text: 'private' } },
    'paired-one'
  )
  assert.deepEqual(parsed, session)
  assert.throws(() => parseSessionEditor(session, 'other-backend'))
  assert.throws(() => parseSessionEditor({ ...session, sessionId: '' }, 'paired-one'))
})

test('durable navigation restores only the newest route for its backend and excludes credentials', () => {
  const route = {
    environmentId: 'paired-one',
    worktreeId: 'worktree-1',
    repoId: 'repo-1',
    hostTabId: 'agent-session:session-1',
    activeView: 'terminal',
    savedAt: 200
  }
  const saved = {
    workspaceNavigation: { ...route, pairingInput: 'secret', draft: { text: 'private' } }
  }
  assert.deepEqual(parseWorkspaceNavigationState(saved, 'paired-one'), route)
  assert.equal(parseWorkspaceNavigationState(saved, 'paired-two'), null)
  assert.equal(parseWorkspaceNavigationState(saved, undefined), null)
  assert.equal(
    parseWorkspaceNavigationState(
      { workspaceNavigation: { ...route, savedAt: Infinity } },
      'paired-one'
    ),
    null
  )
  const older = { workspaceNavigation: { ...route, worktreeId: null, savedAt: 100 } }
  assert.deepEqual(
    newestWorkspaceNavigation('paired-one', older, JSON.parse(JSON.stringify(saved))),
    route
  )
})

test('workspace navigation survives a lost Webview state and remains isolated by view and backend', async () => {
  const records = new Map()
  const context = {
    workspaceState: {
      get: (key) => records.get(key),
      update: async (key, value) => {
        records.set(key, JSON.parse(JSON.stringify(value)))
      }
    }
  }
  const route = {
    environmentId: 'paired-one',
    worktreeId: 'worktree-1',
    repoId: 'repo-1',
    hostTabId: null,
    activeView: 'terminal',
    savedAt: 200
  }
  let pairing = { environmentId: 'paired-one' }
  await createNavigationStore(context, () => pairing).save('sidebar', {
    workspaceNavigation: route
  })
  const restarted = createNavigationStore(context, () => pairing)
  assert.deepEqual(restarted.read('sidebar', undefined), route)
  assert.equal(restarted.read('editor', undefined), null)
  pairing = { environmentId: 'paired-two' }
  assert.equal(restarted.read('sidebar', undefined), null)
})
