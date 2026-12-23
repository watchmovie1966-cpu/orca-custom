const { webviewHtml } = require('./webview.cjs')
const { parseSessionEditor, createSessionEditorState } = require('./session-editor-state.cjs')
const { editorPresentation, editorTitle, editorIcon } = require('./editor-presentation.cjs')

function createSessionEditors(vscode, context, getPairing, handleHostRequest, revealMain) {
  const state = createSessionEditorState()
  const panels = new Map()
  const returnedDrafts = new Map()
  const mains = new Map()
  let disposing = false
  const snapshot = () => state.snapshot()
  const reveal = (record) =>
    record?.panel.reveal(record.panel.viewColumn ?? vscode.ViewColumn.Active)
  const post = async (record, type, value) => {
    try {
      return Boolean(
        record?.channel &&
        (await record.panel.webview.postMessage({ type, channel: record.channel, ...value }))
      )
    } catch {
      return false
    }
  }
  const postMains = async (type, value) => {
    const sent = await Promise.all([...mains.values()].map((main) => post(main, type, value)))
    return sent.some(Boolean)
  }
  const returnDraft = (value) => {
    returnedDrafts.set(value.session.sessionId, value)
    void postMains('orca.sessionDraft', value).then((sent) => {
      if (sent && returnedDrafts.get(value.session.sessionId) === value) {
        returnedDrafts.delete(value.session.sessionId)
      }
    })
  }
  const broadcast = () => {
    const editors = [
      ...snapshot(),
      ...[...state.entries.values()]
        .filter((entry) => entry.phase === 'pending')
        .map((entry) => ({ id: 'pending', session: entry.session }))
    ]
    postMains('orca.sessionEditors', { editors })
    for (const record of panels.values()) {
      post(record, 'orca.sessionEditors', { editors })
    }
  }
  function remove(id) {
    const record = panels.get(id)
    if (!record) {
      return
    }
    clearTimeout(record.timer)
    record.reject?.(new Error('会话标签页在接入完成前已关闭。'))
    if (!disposing && record.entry.phase === 'active' && record.draft !== undefined) {
      returnDraft({
        session: record.entry.session,
        draft: record.draft
      })
    }
    panels.delete(id)
    state.release(id)
    if (!disposing) {
      broadcast()
    }
  }
  async function open(value, restoredPanel, restoredId) {
    const pairing = getPairing()
    if (!pairing) {
      throw new Error('请先连接 Orca。')
    }
    const session = parseSessionEditor(value, pairing.environmentId)
    const { entry, created } = state.reserve(session, restoredId)
    if (!created) {
      restoredPanel?.dispose()
      reveal(panels.get(entry.id))
      return panels.get(entry.id)?.ready ?? { ok: true, windowKey: entry.id }
    }
    const splitFrom =
      !restoredPanel &&
      panels.size === 1 &&
      vscode.workspace.getConfiguration('orca').get('autoSplitSecondSessionEditor', false) === true
        ? [...panels.values()][0].panel
        : null
    const panel =
      restoredPanel ||
      vscode.window.createWebviewPanel(
        'orca.sessionEditor',
        editorTitle(session, '会话'),
        splitFrom?.viewColumn ?? vscode.ViewColumn.Active,
        { enableScripts: true, retainContextWhenHidden: true }
      )
    panel.title = editorTitle(session, '会话')
    panel.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'dist', 'web')]
    }
    panel.iconPath = editorIcon(vscode, context.extensionUri)
    let resolveReady
    let rejectReady
    const ready = new Promise((resolve, reject) => {
      resolveReady = resolve
      rejectReady = reject
    })
    void ready.catch(() => {})
    const record = {
      panel,
      entry,
      ready,
      resolve: resolveReady,
      reject: rejectReady,
      draft: value.draft,
      channel: null
    }
    panels.set(entry.id, record)
    broadcast()
    record.timer = setTimeout(() => {
      record.reject(new Error('新会话标签页接入超时，原会话保持不变。'))
      panel.dispose()
    }, 90_000)
    panel.onDidDispose(() => remove(entry.id), null, context.subscriptions)
    panel.webview.onDidReceiveMessage(
      async (message) => {
        if (!getPairing() || getPairing() !== pairing || !panels.has(entry.id)) {
          return
        }
        if (
          message?.type === 'orca.ready' &&
          typeof message.channel === 'string' &&
          /^[0-9a-f-]{36}$/i.test(message.channel)
        ) {
          record.channel = message.channel
        }
        if (!record.channel || message?.channel !== record.channel) {
          return
        }
        if (message.type === 'orca.ready') {
          await post(record, 'orca.initialize', {
            pairingInput: pairing.input,
            environmentId: pairing.environmentId,
            sessionEditor: { id: entry.id, session }
          })
        } else if (message.type === 'orca.editorPresentation') {
          const presentation = editorPresentation(message.value)
          entry.session = {
            ...entry.session,
            ...presentation,
            title: presentation.title || entry.session.title
          }
          panel.title = editorTitle(entry.session, '会话')
        } else if (message.type === 'orca.hostRequest') {
          await handleHostRequest(panel.webview, message)
        } else if (message.type === 'orca.error') {
          record.reject(new Error('新会话标签页加载失败，原会话保持不变。'))
          panel.dispose()
        }
      },
      null,
      context.subscriptions
    )
    try {
      panel.webview.html = await webviewHtml(panel.webview, context.extensionUri, pairing)
      if (splitFrom) {
        const side = vscode.workspace
          .getConfiguration('orca')
          .get('secondSessionEditorSide', 'right')
        panel.reveal(splitFrom.viewColumn ?? vscode.ViewColumn.Active)
        await vscode.commands.executeCommand(
          side === 'left'
            ? 'workbench.action.moveEditorToLeftGroup'
            : 'workbench.action.moveEditorToRightGroup'
        )
      }
    } catch (error) {
      panel.dispose()
      throw error
    }
    return ready
  }
  return {
    revealSession(target) {
      const record = [...panels.values()].find(
        ({ entry }) =>
          entry.session.environmentId === getPairing()?.environmentId &&
          entry.session.worktreeId === target.worktreeId &&
          (target.sessionId
            ? entry.session.sessionId === target.sessionId
            : entry.session.tabId === target.tabId)
      )
      if (!record) {
        return false
      }
      reveal(record)
      return true
    },
    attachMain(panel, channel) {
      const main = { panel, channel }
      mains.set(panel.webview, main)
      broadcast()
      for (const draft of returnedDrafts.values()) {
        returnDraft(draft)
      }
      for (const record of panels.values()) {
        if (record.draft !== undefined) {
          post(main, 'orca.sessionDraft', { session: record.entry.session, draft: record.draft })
        }
      }
    },
    detachMain(webview) {
      mains.delete(webview)
    },
    async request(method, value, webview) {
      const record = [...panels.values()].find((candidate) => candidate.panel.webview === webview)
      switch (method) {
        case 'openSessionEditor':
          if (record) {
            reveal(record)
            return { ok: true, windowKey: record.entry.id }
          }
          if (JSON.stringify(value).length > 8 * 1024 * 1024) {
            throw new Error('草稿过大。')
          }
          return open(value)
        case 'sessionEditors':
          return snapshot()
        case 'sessionEditorBootstrap':
          if (!record) {
            throw new Error('没有对应的会话标签页。')
          }
          return { draft: record.draft }
        case 'sessionEditorReady':
          if (!record) {
            throw new Error('没有对应的会话标签页。')
          }
          state.activate(record.entry.id)
          clearTimeout(record.timer)
          record.resolve({ ok: true, windowKey: record.entry.id })
          broadcast()
          return snapshot()
        case 'sessionEditorDraft':
          if (!record || state.entries.get(record.entry.id)?.phase !== 'active') {
            return
          }
          if (JSON.stringify(value).length > 8 * 1024 * 1024) {
            throw new Error('草稿过大。')
          }
          record.draft = value
          postMains('orca.sessionDraft', { session: record.entry.session, draft: value })
          return
        case 'focusSessionEditor':
          reveal(panels.get(value))
          return
        case 'returnSessionEditor':
          if (!record && !panels.has(value)) {
            return
          }
          ;(record || panels.get(value)).panel.dispose()
          await revealMain()
          return
        default:
          throw new Error('不支持的会话标签页操作。')
      }
    },
    restore(panel, value) {
      if (!getPairing() || value?.version !== 2 || !value.sessionEditor) {
        panel.dispose()
        return
      }
      void open(value.sessionEditor.session, panel, value.sessionEditor.id).catch(() =>
        panel.dispose()
      )
    },
    closeAll() {
      for (const record of panels.values()) {
        record.panel.dispose()
      }
      returnedDrafts.clear()
    },
    dispose() {
      disposing = true
      for (const record of panels.values()) {
        record.panel.dispose()
      }
    }
  }
}

module.exports = { createSessionEditors }
