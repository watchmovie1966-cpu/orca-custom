import { Bell } from 'lucide-react'
import { useId, type Ref } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { ACTIVITY_THREAD_STATUS_FILTERS } from '@/components/activity/threads/activity-thread-status-filter'
import { useProjectSessionStatus } from './project-session-status-context'

export function ProjectSessionStatusMenu({
  badgeTarget,
  badgeTooltipTarget
}: {
  badgeTarget?: Ref<HTMLSpanElement>
  badgeTooltipTarget?: Ref<HTMLSpanElement>
}): React.JSX.Element | null {
  const t = useTranslate()
  const status = useProjectSessionStatus()
  const active = useAppStoreKey('sidebarBody', (body) => body === 'agents')
  const badgeId = useId()
  if (!status) {
    return null
  }
  const labels = {
    all: t('vscode.projectSessions.all', 'All sessions'),
    active: t('vscode.projectSessions.active', 'Active sessions'),
    working: t('vscode.projectSessions.working', 'Working'),
    attention: t('vscode.projectSessions.attention', 'Needs you')
  }
  const title = t('vscode.projectSessions.statusFilter', 'Session status filter')
  const projects = t('vscode.projectSessions.showProjects', 'Show projects and workspaces')
  const label = `${title}: ${active ? labels[status.filter] : projects}`
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="muted-field-icon"
              size="icon-xs"
              className="relative"
              aria-label={label}
              aria-pressed={active}
              aria-describedby={badgeId}
            >
              <Bell className="size-3.5" />
              <span
                id={badgeId}
                ref={badgeTarget}
                className="pointer-events-none absolute inset-0"
              />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          {label}
          <span ref={badgeTooltipTarget} className="block empty:hidden" />
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" side="bottom" className="w-52">
        <DropdownMenuLabel>{title}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={active ? status.filter : ''}
          onValueChange={(value) => {
            const filter = ACTIVITY_THREAD_STATUS_FILTERS.find((filter) => filter === value)
            if (filter) {
              status.setFilter(filter)
            }
          }}
        >
          {ACTIVITY_THREAD_STATUS_FILTERS.map((filter) => (
            <DropdownMenuRadioItem key={filter} value={filter}>
              {labels[filter]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => status.setEnabled(false)}>{projects}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
