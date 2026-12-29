import { useCallback, useEffect, useMemo, useRef } from 'react'
import type React from 'react'
import { useListMultiSelection } from '@/lib/list-interaction/use-list-multi-selection'
import type { ActivityVirtualItemDescriptor } from './activity-thread-virtual-items'
import type { AgentPaneThread } from '../threads/activity-thread-types'
import { useActivityThreadNavigation } from './use-activity-thread-navigation'

const getThreadPaneKey = (thread: AgentPaneThread): string => thread.paneKey

export type ActivityThreadClickEvent = Pick<React.MouseEvent, 'metaKey' | 'ctrlKey' | 'shiftKey'>

/** Click/Cmd/Shift multi-select over the agent rows the list renders, in render order. */
export function useActivityThreadSelection({
  virtualItems,
  scrollContainerRef,
  enableSessionNavigation,
  navigationScope,
  selectedPaneKey,
  onSelectThread
}: {
  virtualItems: readonly ActivityVirtualItemDescriptor[]
  scrollContainerRef: React.RefObject<HTMLDivElement | null>
  enableSessionNavigation: boolean
  navigationScope: string
  selectedPaneKey: string | null
  onSelectThread: (thread: AgentPaneThread) => void
}): {
  selectedPaneKey: string | null
  keyboardTarget: string | null
  selectThread: (thread: AgentPaneThread) => void
  selectedKeys: ReadonlySet<string>
  handleSelectThread: (thread: AgentPaneThread, event: ActivityThreadClickEvent) => void
  getContextMenuTargets: (thread: AgentPaneThread) => readonly AgentPaneThread[]
} {
  // Collapsed groups contribute no thread items, so their rows drop out of the selection.
  const renderedThreads = useMemo(
    () => virtualItems.flatMap((item) => (item.type === 'thread' ? [item.thread] : [])),
    [virtualItems]
  )
  const getScope = useCallback(() => scrollContainerRef.current, [scrollContainerRef])
  const selection = useListMultiSelection({
    items: renderedThreads,
    getKey: getThreadPaneKey,
    getScope
  })
  const { updateSelectionForGesture } = selection
  const openThread = useCallback(
    (thread: AgentPaneThread): void => {
      updateSelectionForGesture({ metaKey: false, ctrlKey: false, shiftKey: false }, thread)
      onSelectThread(thread)
    },
    [onSelectThread, updateSelectionForGesture]
  )
  const navigation = useActivityThreadNavigation({
    enabled: enableSessionNavigation,
    scope: navigationScope,
    virtualItems,
    selectedPaneKey,
    onSelectThread: openThread
  })

  // Keep handlers stable for memoized rows while refs track selection callbacks.
  const selectionRef = useRef(selection)
  const onSelectThreadRef = useRef(navigation.selectThread)
  useEffect(() => {
    selectionRef.current = selection
    onSelectThreadRef.current = navigation.selectThread
  }, [selection, navigation.selectThread])

  const handleSelectThread = useCallback(
    (thread: AgentPaneThread, event: ActivityThreadClickEvent): void => {
      // Why: macOS Ctrl-click is the native secondary click; the row menu handles it.
      if (navigator.userAgent.includes('Mac') && event.ctrlKey && !event.metaKey) {
        return
      }
      if (
        (event.metaKey || event.ctrlKey || event.shiftKey) &&
        selectionRef.current.updateSelectionForGesture(event, thread)
      ) {
        return
      }
      onSelectThreadRef.current(thread)
    },
    []
  )
  const getContextMenuTargets = useCallback(
    (thread: AgentPaneThread) => selectionRef.current.selectForContextMenu(thread),
    []
  )

  return {
    keyboardTarget: navigation.keyboardTarget,
    selectedPaneKey: navigation.selectedPaneKey,
    selectThread: navigation.selectThread,
    selectedKeys: selection.selectedKeys,
    handleSelectThread,
    getContextMenuTargets
  }
}
