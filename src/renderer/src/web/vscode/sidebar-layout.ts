import { appStoreActions } from '@/store/actions'
import { useAppStore } from '@/store/index'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'

export function installVSCodeSidebarLayout(): void {
  const compact = window.matchMedia('(max-width: 700px)')
  const revealContent = (): void => {
    if (compact.matches) {
      appStoreActions.setSidebarOpen(false)
      appStoreActions.setRightSidebarOpen(false)
    }
  }
  revealContent()
  let activeWorktreeId = useAppStore.getState().activeWorktreeId
  const unsubscribe = subscribeAppStoreKeys(['activeWorktreeId'], () => {
    const nextWorktreeId = useAppStore.getState().activeWorktreeId
    if (nextWorktreeId === activeWorktreeId) {
      return
    }
    activeWorktreeId = nextWorktreeId
    if (nextWorktreeId !== null) {
      revealContent()
    }
  })
  compact.addEventListener('change', revealContent)
  window.addEventListener(
    'pagehide',
    () => {
      unsubscribe()
      compact.removeEventListener('change', revealContent)
    },
    { once: true }
  )
}
