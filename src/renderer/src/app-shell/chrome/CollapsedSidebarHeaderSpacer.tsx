import { createContext, useContext } from 'react'
import { cn } from '@/lib/class-names'
import { useSidebarsSwapped } from './sidebar-placement'

// An inherited width on the app root restyles every open pane when the sidebar toggles.
export const CollapsedSidebarHeaderWidthContext = createContext(0)

export function CollapsedSidebarHeaderSpacer({
  className
}: {
  className?: string
}): React.JSX.Element {
  const width = useContext(CollapsedSidebarHeaderWidthContext)
  const swapped = useSidebarsSwapped()
  return (
    <div
      className={cn('shrink-0', className)}
      style={{
        width: swapped ? `calc(${width}px + var(--window-controls-width, 0px))` : width,
        order: swapped ? 1 : undefined
      }}
    />
  )
}
