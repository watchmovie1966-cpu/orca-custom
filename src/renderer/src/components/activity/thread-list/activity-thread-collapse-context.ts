import { createContext, useMemo, useState } from 'react'

export type ActivityThreadCollapseState = {
  collapsedGroupKeys: ReadonlySet<string>
  onToggleGroupCollapse: (groupKey: string) => void
}

/** Retain caller-owned collapsed groups across pane unmounts; explicit collapse props take precedence. */
export const ActivityThreadCollapseContext = createContext<ActivityThreadCollapseState | null>(null)

export function useActivityThreadCollapseState(): ActivityThreadCollapseState {
  const [collapsedGroupKeys, setCollapsedGroupKeys] = useState<ReadonlySet<string>>(() => new Set())
  return useMemo(
    () => ({
      collapsedGroupKeys,
      onToggleGroupCollapse: (groupKey: string) =>
        setCollapsedGroupKeys((previous) => {
          const next = new Set(previous)
          if (next.has(groupKey)) {
            next.delete(groupKey)
          } else {
            next.add(groupKey)
          }
          return next
        })
    }),
    [collapsedGroupKeys]
  )
}
