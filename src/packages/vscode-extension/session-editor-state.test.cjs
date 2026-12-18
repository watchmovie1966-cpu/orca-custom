const { test } = require('node:test')
const assert = require('node:assert/strict')
const { parseSessionEditor, createSessionEditorState } = require('./session-editor-state.cjs')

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
