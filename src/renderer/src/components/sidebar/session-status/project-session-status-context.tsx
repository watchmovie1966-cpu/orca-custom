import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { z } from 'zod'
import { appStoreActions } from '@/store/actions'
import {
  ACTIVITY_THREAD_STATUS_FILTERS,
  type ActivityThreadStatusFilter
} from '@/components/activity/threads/activity-thread-status-filter'

const preferenceSchema = z.object({
  enabled: z.boolean(),
  filter: z.enum(ACTIVITY_THREAD_STATUS_FILTERS)
})
type Preference = z.infer<typeof preferenceSchema>
type ProjectSessionStatus = {
  filter: ActivityThreadStatusFilter
  setFilter: (filter: ActivityThreadStatusFilter) => void
  setEnabled: (enabled: boolean) => void
}
const ProjectSessionStatusContext = createContext<ProjectSessionStatus | null>(null)

function readPreference(storageKey: string): { preference: Preference; firstUse: boolean } {
  try {
    const parsed = preferenceSchema.safeParse(
      JSON.parse(window.localStorage.getItem(storageKey) ?? 'null')
    )
    if (parsed.success) {
      return { preference: parsed.data, firstUse: false }
    }
  } catch {
    // Storage may be unavailable; keep this view usable with its default filter.
  }
  return { preference: { enabled: true, filter: 'active' }, firstUse: true }
}

export function ProjectSessionStatusProvider({
  storageKey,
  children
}: {
  storageKey: string
  children: ReactNode
}): React.JSX.Element {
  const [initial] = useState(() => readPreference(storageKey))
  const [preference, setPreference] = useState(initial.preference)
  useEffect(() => {
    if (initial.firstUse) {
      appStoreActions.setAgentsGroupBy('status')
    }
  }, [initial.firstUse])
  useEffect(() => {
    appStoreActions.setSidebarBody(preference.enabled ? 'agents' : 'workspaces')
  }, [preference.enabled])
  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(preference))
    } catch {
      // Retain the current choice in memory when browser storage is unavailable.
    }
  }, [preference, storageKey])
  const setFilter = useCallback((filter: ActivityThreadStatusFilter) => {
    setPreference((previous) => ({ ...previous, enabled: true, filter }))
    appStoreActions.setSidebarBody('agents')
  }, [])
  const setEnabled = useCallback((enabled: boolean) => {
    setPreference((previous) => ({ ...previous, enabled }))
    appStoreActions.setSidebarBody(enabled ? 'agents' : 'workspaces')
  }, [])
  const value = useMemo(
    () => ({ filter: preference.filter, setFilter, setEnabled }),
    [preference.filter, setFilter, setEnabled]
  )
  return (
    <ProjectSessionStatusContext.Provider value={value}>
      {children}
    </ProjectSessionStatusContext.Provider>
  )
}

export function useProjectSessionStatus(): ProjectSessionStatus | null {
  return useContext(ProjectSessionStatusContext)
}
