import React, { useRef } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { APP_RAIL_TOUR_ID } from './intro/app-rail-intro-tour'
import { cn } from '@/lib/class-names'
import { AppRailEdgeLip } from './AppRailEdgeLip'
import { useAppRailAutoHide } from './use-app-rail-auto-hide'
import { AppRailHideHandle } from './AppRailHideHandle'
import { useSidebarsSwapped } from '@/app-shell/chrome/sidebar-placement'
import { isVSCodeClient } from '@/app-shell/platform/vscode-client'

/**
 * The rail's landmark, docked as a column or, with auto-hide on, floating over the content like the macOS Dock: it
 * waits outside its layout edge and slides back out on edge hover or explicit keyboard activation.
 * Why one root in both modes: toggling auto-hide from the rail's own menu must not remount the toolbar and drop focus.
 */
export function AppRailFrame({
  autoHide,
  divider,
  label,
  style,
  children
}: {
  autoHide: boolean
  /** Docked only: separates the rail from a same-colored neighbor; the content card draws its own edge. */
  divider: boolean
  label: string
  style?: React.CSSProperties
  children: React.ReactNode
}): React.JSX.Element {
  const navRef = useRef<HTMLElement | null>(null)
  const swapped = useSidebarsSwapped()
  const edgeOnly = isVSCodeClient()
  const tourActive = useAppStoreKey('activeContextualTourId', (id) => id === APP_RAIL_TOUR_ID)
  const {
    peeking: hovered,
    lipHandlers,
    navHandlers,
    reveal
  } = useAppRailAutoHide(autoHide, navRef, edgeOnly)
  const peeking = hovered || (!edgeOnly && tourActive)
  return (
    <div
      data-app-rail-auto-hide={autoHide ? (peeking ? 'peeking' : 'hidden') : undefined}
      className={cn('relative flex min-h-0 flex-1 shrink-0 flex-col', autoHide ? 'w-0' : 'w-10')}
    >
      {autoHide ? (
        <AppRailEdgeLip
          active={!peeking}
          swapped={swapped}
          handlers={lipHandlers}
          label={edgeOnly ? label : undefined}
          onActivate={reveal}
        />
      ) : null}
      <nav
        ref={navRef}
        aria-label={label}
        inert={autoHide && edgeOnly && !peeking ? true : undefined}
        // A peeking rail can overlap a browser pane whose docked DevTools, a native view, would paint over it; this
        // makes the dock swap to a snapshot while they overlap. Off-screen when hidden, so it covers nothing then.
        // Not on the lip: it spans the full height while the rail is hidden and would snapshot DevTools all the time.
        data-paints-over-native-views={autoHide ? '' : undefined}
        className={cn(
          'group/rail flex flex-col bg-worktree-sidebar',
          autoHide
            ? // Inset from the layout edge; hidden VS Code rails are inert until the edge trigger is activated.
              // The ::before bridges the inset gap so a pointer resting on the window edge still counts as over the rail.
              cn(
                'absolute top-1.5 bottom-1.5 z-40 w-12 rounded-xl before:absolute before:-inset-y-1.5 before:w-2 before:content-[""] border border-worktree-sidebar-border shadow-floating transition-transform duration-[420ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
                swapped ? 'right-1.5 before:-right-2' : 'left-1.5 before:-left-2',
                peeking
                  ? 'translate-x-0'
                  : swapped
                    ? 'translate-x-[calc(100%+16px)]'
                    : '-translate-x-[calc(100%+16px)]'
              )
            : cn(
                'relative min-h-0 w-10 flex-1 shrink-0',
                divider &&
                  'after:pointer-events-none after:absolute after:top-2.5 after:right-0 after:bottom-2.5 after:w-px after:bg-worktree-sidebar-border'
              )
        )}
        style={style}
        {...navHandlers}
      >
        {children}
        <AppRailHideHandle autoHide={autoHide} />
      </nav>
    </div>
  )
}
