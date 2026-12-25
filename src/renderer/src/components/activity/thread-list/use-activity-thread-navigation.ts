import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { ActivityVirtualItemDescriptor } from './activity-thread-virtual-items'
import type { AgentPaneThread } from '../threads/activity-thread-types'

type Direction = 'previous' | 'next'
type Navigate = (direction: Direction) => void
let navigateVisibleList: Navigate | null = null
const pending: Direction[] = []

export function requestActivityThreadNavigation(direction: Direction): void {
  if (navigateVisibleList) {
    navigateVisibleList(direction)
  } else {
    pending.push(direction)
  }
}

export function useActivityThreadNavigation({
  enabled,
  virtualItems,
  selectedPaneKey,
  onSelectThread
}: {
  enabled: boolean
  virtualItems: readonly ActivityVirtualItemDescriptor[]
  selectedPaneKey: string | null
  onSelectThread: (thread: AgentPaneThread) => void
}): {
  selectedPaneKey: string | null
  selectThread: (thread: AgentPaneThread) => void
} {
  const activeModal = useAppStoreKey('activeModal')
  const cursor = useRef(selectedPaneKey)
  const [navigationSelection, setNavigationSelection] = useState({
    sourcePaneKey: selectedPaneKey,
    paneKey: selectedPaneKey
  })
  if (navigationSelection.sourcePaneKey !== selectedPaneKey) {
    setNavigationSelection({
      sourcePaneKey: selectedPaneKey,
      paneKey: selectedPaneKey ?? navigationSelection.paneKey
    })
  }
  useEffect(() => {
    if (selectedPaneKey !== null) {
      cursor.current = selectedPaneKey
    }
  }, [selectedPaneKey])
  const selectThread = useCallback(
    (thread: AgentPaneThread): void => {
      if (enabled) {
        cursor.current = thread.paneKey
        setNavigationSelection({ sourcePaneKey: selectedPaneKey, paneKey: thread.paneKey })
      }
      onSelectThread(thread)
    },
    [enabled, onSelectThread, selectedPaneKey]
  )
  useEffect(() => {
    if (!enabled) {
      return
    }
    const threads = virtualItems.flatMap((item) => (item.type === 'thread' ? [item.thread] : []))
    const navigate: Navigate = (direction) => {
      if (activeModal !== 'none' || !threads.length) {
        return
      }
      const current = threads.findIndex((thread) => thread.paneKey === cursor.current)
      const offset = direction === 'previous' ? -1 : 1
      const index =
        current === -1
          ? direction === 'previous'
            ? threads.length - 1
            : 0
          : Math.max(0, Math.min(threads.length - 1, current + offset))
      const thread = threads[index]
      if (thread && thread.paneKey !== cursor.current) {
        selectThread(thread)
      }
    }
    navigateVisibleList = navigate
    for (const direction of pending.splice(0)) {
      navigate(direction)
    }
    return () => {
      if (navigateVisibleList === navigate) {
        navigateVisibleList = null
      }
    }
  }, [enabled, virtualItems, selectThread, activeModal])
  return { selectedPaneKey: enabled ? navigationSelection.paneKey : selectedPaneKey, selectThread }
}
