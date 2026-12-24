import { useRef } from 'react'
import Sidebar from '@/components/sidebar'
import { useWindowWidth } from '@/components/right-sidebar/layout/use-window-width'
import type { VirtualizedScrollAnchor } from '@/lib/list-interaction/virtualized-scrolling/useVirtualizedScrollAnchor'
import { ProjectSessionStatusProvider } from '@/components/sidebar/session-status/project-session-status-context'
import ProjectNavigatorCommands from './ProjectNavigatorCommands'

export default function ProjectNavigator(): React.JSX.Element {
  const width = useWindowWidth() ?? 280
  const scrollOffsetRef = useRef(0)
  const scrollAnchorRef = useRef<VirtualizedScrollAnchor>(null)
  return (
    <ProjectSessionStatusProvider
      storageKey={`orca.vscode.${window.__ORCA_VSCODE_VIEW__}.${window.__ORCA_VSCODE_ENVIRONMENT_ID__}.sessionStatus.v1`}
    >
      <ProjectNavigatorCommands />
      <div className="flex flex-1 min-h-0 min-w-0 overflow-hidden" data-vscode-project-navigator="">
        <Sidebar
          standaloneWidth={width}
          worktreeScrollOffsetRef={scrollOffsetRef}
          worktreeScrollAnchorRef={scrollAnchorRef}
        />
      </div>
    </ProjectSessionStatusProvider>
  )
}
