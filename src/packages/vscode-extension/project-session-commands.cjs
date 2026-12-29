function createProjectSessionCommands(workbench, openWorkbench) {
  const navigationCommands = new Set(['orca.previousProjectSession', 'orca.nextProjectSession'])
  let location = 'projects'
  const pending = new Map()
  const flushing = new Map()

  function focused(surface) {
    if (surface.location === 'projects' || surface.location === 'projectsEditor') {
      location = surface.location
    }
  }

  async function flush(surface) {
    if (!surface.ready || !surface.projectSessionCommandsReady) {
      return
    }
    if (flushing.has(surface)) {
      return flushing.get(surface)
    }
    const delivery = (async () => {
      const commands = pending.get(surface)
      while (commands?.length && surface.ready && surface.projectSessionCommandsReady) {
        const command = commands.shift()
        if (!(await workbench.post(surface, command, {}))) {
          throw new Error('项目与会话暂时无法切换，请等待界面加载完成。')
        }
      }
      if (!commands?.length) {
        pending.delete(surface)
      }
    })()
    flushing.set(surface, delivery)
    try {
      await delivery
    } finally {
      flushing.delete(surface)
    }
  }

  async function send(command) {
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
    const commands = pending.get(surface) ?? []
    const duplicateNavigation =
      navigationCommands.has(command) &&
      commands.at(-1) === command &&
      !surface.projectSessionCommandsReady
    if (duplicateNavigation) {
      await flush(surface)
      return
    }
    if (command === 'orca.toggleProjectSessions' && commands.at(-1) === command) {
      commands.pop()
    } else {
      commands.push(command)
    }
    pending.set(surface, commands)
    await flush(surface)
  }

  return {
    focused,
    ready: flush,
    dispose: (surface) => pending.delete(surface),
    toggle: () => send('orca.toggleProjectSessions'),
    previous: () => send('orca.previousProjectSession'),
    next: () => send('orca.nextProjectSession')
  }
}

module.exports = { createProjectSessionCommands }
