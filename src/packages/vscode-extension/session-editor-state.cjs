const { randomUUID } = require('node:crypto')

function parseSessionEditor(value, environmentId) {
  const keys = ['tabId', 'groupId', 'sessionId', 'worktreeId', 'agent', 'title']
  if (
    !value ||
    value.environmentId !== environmentId ||
    keys.some((key) => typeof value[key] !== 'string' || !value[key] || value[key].length > 4096)
  ) {
    throw new Error('会话编辑器信息无效，或所属后端已切换。')
  }
  return Object.fromEntries([
    ...keys.map((key) => [key, value[key]]),
    ...['projectName', 'workspaceName']
      .filter((key) => typeof value[key] === 'string' && value[key].length <= 4096)
      .map((key) => [key, value[key]]),
    ['environmentId', environmentId]
  ])
}

function createSessionEditorState() {
  const entries = new Map()
  return {
    entries,
    reserve(session, restoredId) {
      const existing = [...entries.values()].find(
        (entry) =>
          entry.session.environmentId === session.environmentId &&
          entry.session.sessionId === session.sessionId
      )
      if (existing) {
        return { entry: existing, created: false }
      }
      const id =
        typeof restoredId === 'string' &&
        /^[\da-f-]{36}$/i.test(restoredId) &&
        !entries.has(restoredId)
          ? restoredId
          : randomUUID()
      const entry = { id, session, phase: 'pending' }
      entries.set(entry.id, entry)
      return { entry, created: true }
    },
    activate(id) {
      const entry = entries.get(id)
      if (!entry) {
        throw new Error('此会话编辑器已关闭。')
      }
      entry.phase = 'active'
    },
    release(id) {
      return entries.delete(id)
    },
    snapshot() {
      return [...entries.values()]
        .filter((entry) => entry.phase === 'active')
        .map(({ id, session }) => ({ id, session }))
    }
  }
}

module.exports = { parseSessionEditor, createSessionEditorState }
