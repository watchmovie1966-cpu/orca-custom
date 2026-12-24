import { agentListStatusNeedsYou } from '../../../../../shared/agent-status/presentation/agent-list-status'
import { activityThreadStatusId } from './activity-thread-presentation'
import type { AgentPaneThread } from './activity-thread-types'

export const ACTIVITY_THREAD_STATUS_FILTERS = ['all', 'active', 'working', 'attention'] as const
export type ActivityThreadStatusFilter = (typeof ACTIVITY_THREAD_STATUS_FILTERS)[number]

export function matchesActivityThreadStatusFilter(
  thread: AgentPaneThread,
  filter: ActivityThreadStatusFilter
): boolean {
  if (filter === 'all') {
    return true
  }
  const status = activityThreadStatusId(thread)
  const working = status === 'working' || status === 'monitoring'
  const attention = agentListStatusNeedsYou(status)
  return filter === 'active' ? working || attention : filter === 'working' ? working : attention
}
