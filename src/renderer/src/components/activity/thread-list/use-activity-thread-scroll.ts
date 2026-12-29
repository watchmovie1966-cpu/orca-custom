import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import type React from 'react'
import type { Virtualizer } from '@tanstack/react-virtual'

// Allow briefly undersized content to hydrate before restoring scroll; abandon stale offsets before later growth can yank the viewport.
const DEFERRED_SCROLL_RESTORE_WINDOW_MS = 3000

export function useActivityThreadScroll({
  virtualizer,
  scrollContainerRef,
  scrollTopRef,
  keyboardTarget,
  selectedItemIndex
}: {
  virtualizer: Pick<Virtualizer<Element, Element>, 'scrollToIndex' | 'getTotalSize'>
  scrollContainerRef: React.RefObject<HTMLDivElement | null>
  scrollTopRef?: React.MutableRefObject<number>
  keyboardTarget: string | null
  selectedItemIndex: number | null
}): React.UIEventHandler<HTMLDivElement> {
  const hasRestoredScrollRef = useRef(false)
  const handleScroll = useCallback(
    (event: React.UIEvent<HTMLDivElement>) => {
      if (!scrollTopRef) {
        return
      }
      const scrollTop = event.currentTarget.scrollTop
      // A clamp-to-0 fired before the deferred restore must not wipe the saved offset.
      if (!hasRestoredScrollRef.current) {
        if (scrollTop === 0) {
          return
        }
        hasRestoredScrollRef.current = true
      }
      scrollTopRef.current = scrollTop
    },
    [scrollTopRef]
  )
  useLayoutEffect(() => {
    if (keyboardTarget !== null && selectedItemIndex !== null) {
      hasRestoredScrollRef.current = true
      virtualizer.scrollToIndex(selectedItemIndex, { align: 'auto', behavior: 'auto' })
    }
  }, [keyboardTarget, selectedItemIndex, virtualizer])

  // Wait for content to contain the saved offset; pre-hydration clamping would consume the one restore.
  const totalSize = virtualizer.getTotalSize()
  const restoreArmedAtRef = useRef<number | null>(null)
  useEffect(() => {
    if (!scrollTopRef || hasRestoredScrollRef.current) {
      return
    }
    if (restoreArmedAtRef.current === null) {
      restoreArmedAtRef.current = Date.now()
    } else if (Date.now() - restoreArmedAtRef.current > DEFERRED_SCROLL_RESTORE_WINDOW_MS) {
      // Abandon offsets the shrunken list cannot hold before later growth can yank the viewport.
      hasRestoredScrollRef.current = true
      scrollTopRef.current = 0
      return
    }
    const scrollContainer = scrollContainerRef.current
    if (!scrollContainer) {
      return
    }
    // Use max scroll offset, not content height, or a taller viewport clamps to zero and consumes the restore.
    const maxScrollTop = Math.max(0, totalSize - scrollContainer.clientHeight)
    if (scrollTopRef.current > maxScrollTop) {
      return
    }
    scrollContainer.scrollTop = scrollTopRef.current
    hasRestoredScrollRef.current = true
  }, [scrollContainerRef, scrollTopRef, totalSize])

  return handleScroll
}
