import React from 'react'
import { cn } from '@/lib/class-names'

/**
 * The auto-hidden rail's edge target. VS Code also exposes it as an explicit keyboard reveal button.
 */
export function AppRailEdgeLip({
  active,
  handlers,
  swapped,
  label,
  onActivate
}: {
  active: boolean
  handlers: Pick<React.HTMLAttributes<HTMLElement>, 'onPointerEnter' | 'onPointerLeave'>
  swapped: boolean
  label?: string
  onActivate: (keyboard: boolean) => void
}): React.JSX.Element {
  const className = cn(
    'absolute inset-y-0 z-30 w-2',
    swapped ? 'right-0' : 'left-0',
    !active && 'pointer-events-none'
  )
  if (label) {
    return (
      <button
        type="button"
        aria-label={label}
        aria-expanded={!active}
        aria-hidden={!active || undefined}
        tabIndex={active ? 0 : -1}
        data-app-rail-edge-lip=""
        className={cn(
          className,
          'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
        )}
        onClick={(event) => onActivate(event.detail === 0)}
        {...handlers}
      />
    )
  }
  return <div aria-hidden data-app-rail-edge-lip="" className={className} {...handlers} />
}
