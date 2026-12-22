import { z } from 'zod'

const id = z.string().min(1).max(4096)
export const VSCODE_NAVIGATION_REQUESTED = 'orca:vscode-navigation-requested'
const navigationSchema = z.object({
  environmentId: id,
  worktreeId: id.nullable(),
  repoId: id.nullable(),
  hostTabId: id.nullable(),
  savedAt: z.number().finite().nonnegative().optional(),
  activeView: z.enum([
    'terminal',
    'settings',
    'tasks',
    'activity',
    'automations',
    'space',
    'skills',
    'plugins',
    'artifacts',
    'mobile'
  ])
})

export type VSCodeWorkspaceNavigation = z.infer<typeof navigationSchema>

export function readVSCodeWorkspaceNavigation(
  value: unknown,
  environmentId: string
): VSCodeWorkspaceNavigation | null {
  const parsed = z.object({ workspaceNavigation: navigationSchema }).safeParse(value)
  return parsed.success && parsed.data.workspaceNavigation.environmentId === environmentId
    ? parsed.data.workspaceNavigation
    : null
}

export function newestVSCodeWorkspaceNavigation(
  environmentId: string,
  ...states: unknown[]
): VSCodeWorkspaceNavigation | null {
  return states.reduce<VSCodeWorkspaceNavigation | null>((newest, state) => {
    const next = readVSCodeWorkspaceNavigation(state, environmentId)
    return next && (!newest || (next.savedAt ?? 0) > (newest.savedAt ?? 0)) ? next : newest
  }, null)
}
