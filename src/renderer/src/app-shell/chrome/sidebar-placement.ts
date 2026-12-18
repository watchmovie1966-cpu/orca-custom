import { useSyncExternalStore } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { canShowRightSidebarForView } from '@/components/right-sidebar/visibility/right-sidebar-visibility'
import { isWebClientLocation } from '../platform/web-client-location'
import { getRendererAppPlatform } from '../platform/renderer-app-platform'

const listeners = new Set<() => void>()
const placements = new Map<string, boolean>()

export function canSwapSidebars(): boolean {
  return isWebClientLocation() || getRendererAppPlatform() === 'win32'
}

function storageKey(): string {
  return isWebClientLocation()
    ? 'orca.web.sidebar-placement.v1'
    : 'orca.desktop.sidebar-placement.v1'
}

export function sidebarWidthForPlacement(width: number, swapped: boolean): number {
  return swapped && !isWebClientLocation() ? Math.max(320, width) : width
}

function getSnapshot(): boolean {
  if (!canSwapSidebars()) {
    return false
  }
  const key = storageKey()
  if (!placements.has(key)) {
    try {
      placements.set(key, window.localStorage.getItem(key) === 'swapped')
    } catch {
      placements.set(key, false)
    }
  }
  return placements.get(key) ?? false
}

function subscribe(listener: () => void): () => void {
  if (!canSwapSidebars()) {
    return () => {}
  }
  const key = storageKey()
  listeners.add(listener)
  const onStorage = (event: StorageEvent): void => {
    if (event.key !== key && event.key !== null) {
      return
    }
    placements.set(key, event.newValue === 'swapped')
    listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function setSidebarsSwapped(next: boolean): void {
  if (!canSwapSidebars()) {
    return
  }
  const key = storageKey()
  placements.set(key, next)
  try {
    window.localStorage.setItem(key, next ? 'swapped' : 'default')
  } catch {
    // Keep the layout usable when browser storage is unavailable.
  }
  for (const listener of listeners) {
    listener()
  }
}

export function toggleSidebars(): void {
  setSidebarsSwapped(!getSnapshot())
}

export function useSidebarsSwapped(): boolean {
  const activeView = useAppStoreKey('activeView')
  const saved = useSyncExternalStore(subscribe, getSnapshot, () => false)
  return saved && canShowRightSidebarForView(activeView)
}
