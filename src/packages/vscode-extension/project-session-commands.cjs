function createProjectSessionCommands(workbench, openWorkbench) {
  let location = 'projects'
  const pending = new Map()

  function focused(surface) {
    if (surface.location === 'projects' || surface.location === 'projectsEditor') {
      location = surface.location
    }
  }

  async function flush(surface) {
    if (!pending.get(surface) || !surface.ready || !surface.projectSessionCommandsReady) {
      return
    }
    pending.delete(surface)
    if (!(await workbench.post(surface, 'orca.toggleProjectSessions', {}))) {
      throw new Error('项目与会话暂时无法切换，请等待界面加载完成。')
    }
  }

  return {
    focused,
    ready: flush,
    dispose: (surface) => pending.delete(surface),
    async toggle() {
      let surface = workbench.get(location)
      if (!surface?.view.visible) {
        surface = ['projects', 'projectsEditor']
          .map((target) => workbench.get(target))
          .find((candidate) => candidate?.view.visible)
      }
      if (!surface?.pairing || !surface.view.visible) {
        await openWorkbench(undefined, location)
        surface = workbench.get(location)
      }
      if (!surface) {
        throw new Error('项目与会话尚未打开，请稍后重试。')
      }
      focused(surface)
      pending.set(surface, !pending.get(surface))
      await flush(surface)
    }
  }
}

module.exports = { createProjectSessionCommands }
