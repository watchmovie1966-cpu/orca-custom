import { memo } from 'react'
import { RightSidebar } from '@/components/right-sidebar/right-sidebar-preload'
import { SidebarToggleIcon } from '@/components/icons/SidebarToggleIcon'
import { useTranslate } from '@/i18n/use-translate'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { keepPaneFocusPressProps } from '@/lib/overlay-interaction/focus-keeping-press'
import { useShortcutLabel } from '../../lib/keyboard/useShortcutLabel'
import { useAppStore } from '../../store'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { selectRightSidebarOwnerWorktreeId } from '../../lib/workspace/creation/worktree-creation-surface'
import { useBotForWorkspace } from '../../components/bots/bot-workspace'
import { useBotNeedsYouCount, useBotNow } from '../../components/bots/use-bot-now'
import { appStoreActions } from '@/store/actions'
import { useSidebarsSwapped } from './sidebar-placement'
import { cn } from '@/lib/class-names'

export function RightSidebarToggleSpacer({ className }: { className?: string }): React.JSX.Element {
  const swapped = useSidebarsSwapped()
  return (
    <div
      className={cn('shrink-0 [-webkit-app-region:no-drag]', className)}
      style={{
        width: swapped
          ? 'calc(40px + var(--window-controls-leading-width, 0px))'
          : 'calc(40px + var(--window-controls-width, 0px))',
        order: swapped ? -1 : undefined
      }}
    />
  )
}

export const RightSidebarToggle = memo(function RightSidebarToggle(): React.JSX.Element {
  const t = useTranslate()
  const sidebarsSwapped = useSidebarsSwapped()
  const toggleRightSidebar = appStoreActions.toggleRightSidebar
  const rightSidebarShortcutLabel = useShortcutLabel('sidebar.right.toggle')
  const open = useAppStoreKey('rightSidebarOpen')
  const bot = useBotForWorkspace(useAppStore(selectRightSidebarOwnerWorktreeId))
  // A bot page's closed panel badges what needs the owner (the open panel's Activity tab counts it); it never opens by itself.
  const shown = open ? null : bot
  const needsYou = useBotNeedsYouCount(shown, useBotNow(shown))
  const needsYouLabel =
    needsYou > 0
      ? t('bots.panel.showNeedYou', 'Show panel · {{count}} need you', {
          count: needsYou,
          defaultValue_one: 'Show panel · {{count}} needs you'
        })
      : null
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          className="sidebar-toggle relative mr-2"
          onClick={toggleRightSidebar}
          onPointerEnter={RightSidebar.preload}
          onFocus={RightSidebar.preload}
          {...keepPaneFocusPressProps}
          aria-label={
            needsYouLabel ??
            (sidebarsSwapped
              ? t('web.layout.toggleToolsSidebar', 'Toggle tools sidebar')
              : t('auto.App.9e0b441a91', 'Toggle right sidebar'))
          }
        >
          <SidebarToggleIcon side={sidebarsSwapped ? 'left' : 'right'} size={16} />
          {needsYouLabel ? (
            <span
              aria-hidden
              className="absolute -right-0.5 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-agent-question px-1 text-3xs font-semibold leading-none text-white tabular-nums ring-2 ring-background"
            >
              {needsYou}
            </span>
          ) : null}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {needsYouLabel ??
          (sidebarsSwapped
            ? t('web.layout.toggleToolsSidebarShortcut', 'Toggle tools sidebar ({{shortcut}})', {
                shortcut: rightSidebarShortcutLabel
              })
            : t('auto.App.c184e056de', 'Toggle right sidebar ({{value0}})', {
                value0: rightSidebarShortcutLabel
              }))}
      </TooltipContent>
    </Tooltip>
  )
})
