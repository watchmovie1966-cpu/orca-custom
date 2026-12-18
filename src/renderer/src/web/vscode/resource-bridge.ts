import { appStoreActions } from '@/store/actions'
import { detectLanguage } from '../../../../shared/editor-language/editor-language-detect'
import { toRuntimeExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { relativePathInsideRoot } from '../../../../shared/file-access/cross-platform-path'
import { listAllRuntimeDetectedWorktrees } from '../preload-api/workspaces/web-runtime-worktree-catalog'
import {
  subscribeWebRuntimeStatus,
  readWebRuntimeStatusSnapshots
} from '../runtime/client/web-runtime-session'
import { activateAndRevealWorktreeWithOutcome } from '@/lib/workspace/activation/worktree-activation'

type Resource = { path: string; isDirectory: boolean; workspacePath: string; isGit: boolean }
type OpenRequest = { id: number; resources: Resource[] }

function isResource(value: unknown): value is Resource {
  return (
    typeof value === 'object' &&
    value !== null &&
    'path' in value &&
    typeof value.path === 'string' &&
    'isDirectory' in value &&
    typeof value.isDirectory === 'boolean' &&
    'workspacePath' in value &&
    typeof value.workspacePath === 'string' &&
    'isGit' in value &&
    typeof value.isGit === 'boolean'
  )
}

async function openResource(resource: Resource, environmentId: string): Promise<void> {
  const executionHostId = toRuntimeExecutionHostId(environmentId)
  let worktrees = await listAllRuntimeDetectedWorktrees(undefined, undefined, false, environmentId)
  const findOwner = () =>
    worktrees
      .filter((entry) => relativePathInsideRoot(entry.path, resource.path) !== null)
      .sort((a, b) => b.path.length - a.path.length)[0]
  let worktree = findOwner()
  if (!worktree) {
    const repo = await appStoreActions.addRepoPath(
      resource.workspacePath,
      resource.isGit ? 'git' : 'folder',
      { runtimeEnvironmentId: environmentId }
    )
    if (!repo) {
      throw new Error('无法将此文件夹添加到 Orca。')
    }
    await appStoreActions.fetchWorktrees(repo.id, { executionHostId })
    worktrees = await listAllRuntimeDetectedWorktrees(undefined, undefined, false, environmentId)
    worktree = findOwner()
  }
  if (!worktree) {
    throw new Error('此文件尚未找到可打开的 Orca 工作区。')
  }
  await appStoreActions.fetchWorktrees(worktree.repoId, { executionHostId })
  const activation = activateAndRevealWorktreeWithOutcome(worktree.id, {
    executionHostId,
    runtimeEnvironmentId: environmentId
  })
  if ('refused' in activation) {
    throw new Error('Orca 暂时无法切换到此工作区。')
  }
  if (!resource.isDirectory) {
    await appStoreActions.openFile(
      {
        filePath: resource.path,
        relativePath: relativePathInsideRoot(worktree.path, resource.path) ?? resource.path,
        worktreeId: worktree.id,
        runtimeEnvironmentId: environmentId,
        language: detectLanguage(resource.path),
        mode: 'edit'
      },
      { executionHostId, preview: false, focusEditor: true }
    )
    appStoreActions.setActiveTabType('editor', worktree.id)
  }
}

export function installVSCodeResourceBridge(
  api: { postMessage: (message: unknown) => void },
  channel: string,
  environmentId: string
): void {
  const pending: OpenRequest[] = []
  const received = new Set<number>()
  let ready = readWebRuntimeStatusSnapshots().some((status) => status.transport === 'ready')
  let working = false
  async function drain(): Promise<void> {
    if (!ready || working) {
      return
    }
    working = true
    try {
      while (ready && pending.length) {
        const request = pending.shift()!
        try {
          for (const resource of request.resources) {
            await openResource(resource, environmentId)
          }
          api.postMessage({ type: 'orca.resourceResult', channel, id: request.id })
        } catch (error) {
          api.postMessage({
            type: 'orca.resourceResult',
            channel,
            id: request.id,
            error: error instanceof Error ? error.message : '无法打开本机文件。'
          })
        }
      }
    } finally {
      working = false
    }
  }
  const dispose = subscribeWebRuntimeStatus((status) => {
    ready = status.transport === 'ready'
    void drain()
  })
  window.addEventListener('pagehide', dispose, { once: true })
  window.addEventListener('message', (event: MessageEvent<unknown>) => {
    const message = event.data
    if (
      !message ||
      typeof message !== 'object' ||
      !('channel' in message) ||
      message.channel !== channel ||
      !('type' in message) ||
      message.type !== 'orca.openResources' ||
      !('id' in message) ||
      typeof message.id !== 'number' ||
      !('resources' in message) ||
      !Array.isArray(message.resources) ||
      !message.resources.every(isResource) ||
      received.has(message.id)
    ) {
      return
    }
    received.add(message.id)
    pending.push({ id: message.id, resources: message.resources })
    void drain()
  })
  api.postMessage({ type: 'orca.clientReady', channel })
}
