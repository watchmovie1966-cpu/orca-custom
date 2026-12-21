import { useRef } from 'react'
import Sidebar from '@/components/sidebar'
import { useWindowWidth } from '@/components/right-sidebar/layout/use-window-width'
import type { VirtualizedScrollAnchor } from '@/lib/list-interaction/virtualized-scrolling/useVirtualizedScrollAnchor'

export default function ProjectNavigator(): React.JSX.Element {
  const width = useWindowWidth() ?? 280
  const scrollOffsetRef = useRef(0)
  const scrollAnchorRef = useRef<VirtualizedScrollAnchor>(null)
  return (
    <div className="flex flex-1 min-h-0 min-w-0 overflow-hidden" data-vscode-project-navigator="">
      <Sidebar
        standaloneWidth={width}
        worktreeScrollOffsetRef={scrollOffsetRef}
        worktreeScrollAnchorRef={scrollAnchorRef}
      />
    </div>
  )
}
