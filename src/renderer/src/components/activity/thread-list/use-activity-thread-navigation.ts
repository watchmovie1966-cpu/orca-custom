import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { ActivityVirtualItemDescriptor } from './activity-thread-virtual-items'
import type { AgentPaneThread } from '../threads/activity-thread-types'
import {
  findActivityThreadNavigationIndex,
  type ActivityThreadNavigationCursor,
  type ActivityThreadNavigationDirection
} from './activity-thread-navigation'

type Direction = ActivityThreadNavigationDirection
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
  const threads = useMemo(
    () => virtualItems.flatMap((item) => (item.type === 'thread' ? [item.thread] : [])),
    [virtualItems]
  )
  const paneKeys = useMemo(() => threads.map((thread) => thread.paneKey), [threads])
  const cursor = useRef<ActivityThreadNavigationCursor>({
    paneKey: selectedPaneKey,
    previousKeys: []
  })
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
      if (cursor.current.paneKey !== selectedPaneKey) {
        cursor.current = { paneKey: selectedPaneKey, previousKeys: [] }
      }
    }
  }, [selectedPaneKey])
  const selectThread = useCallback(
    (thread: AgentPaneThread): void => {
      if (enabled) {
        cursor.current = { paneKey: thread.paneKey, previousKeys: paneKeys }
        setNavigationSelection({ sourcePaneKey: selectedPaneKey, paneKey: thread.paneKey })
      }
      onSelectThread(thread)
    },
    [enabled, onSelectThread, selectedPaneKey, paneKeys]
  )
  useEffect(() => {
    if (!enabled) {
      return
    }
    const navigate: Navigate = (direction) => {
      if (activeModal !== 'none' || !threads.length) {
        return
      }
      const index = findActivityThreadNavigationIndex(paneKeys, cursor.current, direction)
      const thread = index === null ? undefined : threads[index]
      if (thread && thread.paneKey !== cursor.current.paneKey) {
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
  }, [enabled, threads, paneKeys, selectThread, activeModal])
  return { selectedPaneKey: enabled ? navigationSelection.paneKey : selectedPaneKey, selectThread }
}
