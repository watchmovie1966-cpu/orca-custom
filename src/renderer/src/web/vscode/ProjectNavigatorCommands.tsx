import { useEffect } from 'react'
import { useProjectSessionStatus } from '@/components/sidebar/session-status/project-session-status-context'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { postVSCodeHostEvent, subscribeVSCodeHostEvent } from './host-bridge'

export default function ProjectNavigatorCommands(): null {
  const status = useProjectSessionStatus()
  const active = useAppStoreKey('sidebarBody', (body) => body === 'agents')
  useEffect(
    () => subscribeVSCodeHostEvent('orca.toggleProjectSessions', () => status?.setEnabled(!active)),
    [active, status]
  )
  useEffect(() => {
    postVSCodeHostEvent('orca.projectNavigatorReady')
    const reportFocus = (): void => postVSCodeHostEvent('orca.projectNavigatorFocus')
    window.addEventListener('focus', reportFocus)
    document.addEventListener('focusin', reportFocus)
    document.addEventListener('pointerdown', reportFocus, true)
    if (document.hasFocus()) {
      reportFocus()
    }
    return () => {
      window.removeEventListener('focus', reportFocus)
      document.removeEventListener('focusin', reportFocus)
      document.removeEventListener('pointerdown', reportFocus, true)
    }
  }, [])
  return null
}
