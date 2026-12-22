import {
  toRuntimeExecutionHostId,
  type ParsedExecutionHost
} from '../../../../../../shared/execution-host/execution-host'
import { isVSCodeLocalHost } from '@/app-shell/platform/vscode-client'

export function canUseLocalAddRepoPath(runtimeEnvironmentId: string | null | undefined): boolean {
  return (
    !runtimeEnvironmentId?.trim() ||
    isVSCodeLocalHost(toRuntimeExecutionHostId(runtimeEnvironmentId))
  )
}

export type AddRepoBrowseAuthorityActions = {
  browseLocal: () => void
  browseRuntime: () => void
  /** Set when the runtime host is a WSL host: Windows' own folder picker reaches its distro. */
  browseWslHost?: (() => void) | null
}

export function routeAddRepoBrowse(
  host: ParsedExecutionHost | null,
  actions: AddRepoBrowseAuthorityActions
): void {
  if (host?.kind === 'runtime') {
    if (canUseLocalAddRepoPath(host.environmentId)) {
      actions.browseLocal()
      return
    }
    if (actions.browseWslHost) {
      actions.browseWslHost()
      return
    }
    actions.browseRuntime()
    return
  }
  if (host?.kind === 'local') {
    actions.browseLocal()
  }
}
