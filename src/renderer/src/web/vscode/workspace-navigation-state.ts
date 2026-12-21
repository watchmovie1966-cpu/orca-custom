import { z } from 'zod'

const id = z.string().min(1).max(4096)
const navigationSchema = z.object({
  environmentId: id,
  worktreeId: id.nullable(),
  repoId: id.nullable(),
  hostTabId: id.nullable(),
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
