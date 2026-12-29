import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { ActivityVirtualItemDescriptor } from './activity-thread-virtual-items'
import type { AgentPaneThread } from '../threads/activity-thread-types'
import { activityThreadStatusId } from '../threads/activity-thread-presentation'
import { useProjectSessionStatus } from '../../sidebar/session-status/project-session-status-context'
import {
  continueActivityThreadNavigation,
  rebaseActivityThreadNavigation,
  type ActivityThreadNavigationCursor,
  type ActivityThreadNavigationDirection
} from './activity-thread-navigation'

type Direction = ActivityThreadNavigationDirection
type Navigate = (direction: Direction) => void
let navigateVisibleList: Navigate | null = null
let pendingDirection: Direction | null = null

export function requestActivityThreadNavigation(direction: Direction): void {
  if (navigateVisibleList) {
    navigateVisibleList(direction)
  } else {
    pendingDirection = direction
  }
}

export function useActivityThreadNavigation({
  enabled,
  scope,
  virtualItems,
  selectedPaneKey,
  onSelectThread
}: {
  enabled: boolean
  scope: string
  virtualItems: readonly ActivityVirtualItemDescriptor[]
  selectedPaneKey: string | null
  onSelectThread: (thread: AgentPaneThread) => void
}): {
  keyboardTarget: string | null
  selectedPaneKey: string | null
  selectThread: (thread: AgentPaneThread) => void
} {
  const activeModal = useAppStoreKey('activeModal')
  const projectSessionStatus = useProjectSessionStatus()
  const threads = useMemo(
    () => virtualItems.flatMap((item) => (item.type === 'thread' ? [item.thread] : [])),
    [virtualItems]
  )
  const paneKeys = useMemo(() => threads.map((thread) => thread.paneKey), [threads])
  const navigationScope = JSON.stringify([scope, projectSessionStatus?.filter])
  const cursor = useRef<ActivityThreadNavigationCursor | null>(null)
  const cursorScope = useRef(navigationScope)
  const lastStatuses = useRef<ReadonlyMap<string, string>>(new Map())
  const [selection, setSelection] = useState<{ paneKey: string; keyboard: boolean } | null>(null)
  const selectThread = useCallback(
    (thread: AgentPaneThread): void => {
      if (enabled && projectSessionStatus) {
        cursor.current = { paneKey: thread.paneKey, previousKeys: paneKeys }
        cursorScope.current = navigationScope
        setSelection({ paneKey: thread.paneKey, keyboard: false })
      }
      onSelectThread(thread)
    },
    [enabled, projectSessionStatus, onSelectThread, navigationScope, paneKeys]
  )
  useLayoutEffect(() => {
    if (!enabled || !projectSessionStatus) {
      return
    }
    const statuses = new Map(
      threads.map((thread) => [thread.paneKey, activityThreadStatusId(thread)])
    )
    if (cursor.current) {
      cursor.current = rebaseActivityThreadNavigation(
        cursor.current,
        lastStatuses.current,
        statuses
      )
    }
    lastStatuses.current = statuses
    const navigate: Navigate = (direction) => {
      if (activeModal !== 'none') {
        return
      }
      // Project lists open chats in other webviews. Their own focused workspace can lag behind.
      const current = cursor.current ?? { paneKey: selectedPaneKey, previousKeys: [] }
      const anchor =
        cursorScope.current === navigationScope
          ? current
          : { paneKey: current.paneKey, previousKeys: [] }
      const next = continueActivityThreadNavigation(paneKeys, anchor, direction)
      if (!next) {
        if (projectSessionStatus.filter === 'active') {
          pendingDirection = direction
          projectSessionStatus.setFilter('all')
        }
        return
      }
      const thread = threads.find((item) => item.paneKey === next.paneKey)
      if (thread) {
        cursor.current = next
        cursorScope.current = navigationScope
        setSelection({ paneKey: thread.paneKey, keyboard: true })
        onSelectThread(thread)
      }
    }
    navigateVisibleList = navigate
    if (pendingDirection !== null) {
      const direction = pendingDirection
      pendingDirection = null
      navigate(direction)
    }
    return () => {
      if (navigateVisibleList === navigate) {
        navigateVisibleList = null
      }
    }
  }, [
    enabled,
    threads,
    paneKeys,
    onSelectThread,
    activeModal,
    projectSessionStatus,
    selectedPaneKey,
    navigationScope
  ])
  return {
    keyboardTarget: selection?.keyboard ? selection.paneKey : null,
    selectedPaneKey: selection?.paneKey ?? selectedPaneKey,
    selectThread
  }
}
