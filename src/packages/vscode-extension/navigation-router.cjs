const { parseSessionEditor } = require('./session-editor-state.cjs')
const { parseNotificationTarget } = require('./notification-targets.cjs')
const { navigationSetting } = require('./navigation-settings.cjs')

function createNavigationRouter(vscode, getPairing, workbench, sessionEditors, openWorkbench) {
  const pending = new Map()
  let sequence = 0
  const router = {
    async flush(surface) {
      const job = pending.get(surface?.location)
      if (
        !job ||
        !surface.ready ||
        job.sentTo === surface.channel ||
        job.environmentId !== getPairing()?.environmentId
      ) {
        return
      }
      job.sentTo = surface.channel
      if (sessionEditors.revealSession(job.target)) {
        pending.delete(surface.location)
        return
      }
      if (
        !(await workbench.post(surface, 'orca.openNotification', {
          id: job.id,
          target: job.target
        }))
      ) {
        job.sentTo = undefined
      }
    },
    result(surface, message) {
      const job = pending.get(surface.location)
      if (!job || message.id !== job.id) {
        return false
      }
      pending.delete(surface.location)
      return true
    },
    disposeSurface(surface) {
      pending.delete(surface.location)
    },
    clear() {
      pending.clear()
    },
    async openTarget(target, location) {
      const pairing = getPairing()
      if (!pairing) {
        throw new Error('请先连接 Orca。')
      }
      pending.clear()
      const parsed = parseNotificationTarget(target)
      if (parsed && sessionEditors.revealSession(parsed)) {
        return
      }
      const job = parsed
        ? { id: ++sequence, target: parsed, environmentId: pairing.environmentId }
        : null
      if (job) {
        pending.set(location, job)
      }
      await openWorkbench(undefined, location)
      if (getPairing() !== pairing) {
        return
      }
      await router.flush(workbench.get(location))
    },
    openNotification(target) {
      return router.openTarget(target, navigationSetting(vscode, 'notificationOpenLocation').value)
    },
    async openProjectTerminal(value, webview) {
      const pairing = getPairing()
      if (!pairing || value?.environmentId !== pairing.environmentId) {
        throw new Error('终端不属于当前 Orca 连接。')
      }
      const target = parseNotificationTarget(value)
      if (!target || target.surface !== 'terminal') {
        throw new Error('终端会话目标无效。')
      }
      const source = ['projects', 'projectsEditor'].find(
        (location) => workbench.get(location)?.view.webview === webview
      )
      if (!source) {
        throw new Error('无法识别项目列表所属的界面。')
      }
      const location =
        source === 'projects' &&
        navigationSetting(vscode, 'projectSessionOpenLocation').value === 'sidebar'
          ? 'sidebar'
          : 'editor'
      await router.openTarget(target, location)
      return { ok: true, location }
    },
    async openProjectSession(value, webview) {
      if (!getPairing()) {
        throw new Error('请先连接 Orca。')
      }
      const session = parseSessionEditor(value, getPairing()?.environmentId)
      const source = ['editor', 'projectsEditor', 'sidebar', 'projects'].find(
        (location) => workbench.get(location)?.view.webview === webview
      )
      if (!source) {
        throw new Error('无法识别项目列表所属的界面。')
      }
      const target = {
        surface: 'agent-session',
        worktreeId: session.worktreeId,
        tabId: `agent-session:${session.sessionId}`,
        sessionId: session.sessionId
      }
      pending.clear()
      if (sessionEditors.revealSession(target)) {
        return { ok: true, location: 'newTab' }
      }
      const location =
        source === 'editor' || source === 'projectsEditor'
          ? 'editor'
          : navigationSetting(vscode, 'projectSessionOpenLocation').value
      if (location === 'newTab') {
        return sessionEditors.request('openSessionEditor', session, webview)
      }
      await router.openTarget(target, location)
      return { ok: true, location }
    }
  }
  return router
}

module.exports = { createNavigationRouter }
