import { SidebarToggleIcon } from '@/components/icons/SidebarToggleIcon'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useShortcutLabel } from '@/lib/keyboard/useShortcutLabel'
import { keepPaneFocusPressProps } from '@/lib/overlay-interaction/focus-keeping-press'
import { appStoreActions } from '@/store/actions'
import { useSidebarsSwapped } from '@/app-shell/chrome/sidebar-placement'

export function RightSidebarCloseButton(): React.JSX.Element {
  const t = useTranslate()
  const swapped = useSidebarsSwapped()
  const shortcut = useShortcutLabel('sidebar.right.toggle')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="sidebar-toggle mr-1"
          onClick={appStoreActions.toggleRightSidebar}
          {...keepPaneFocusPressProps}
          aria-label={
            swapped
              ? t('web.layout.toggleToolsSidebar', 'Toggle tools sidebar')
              : t('auto.components.right.sidebar.index.e8e2e4ce74', 'Toggle right sidebar')
          }
        >
          <SidebarToggleIcon side={swapped ? 'left' : 'right'} size={16} />
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {swapped
          ? t('web.layout.toggleToolsSidebarShortcut', 'Toggle tools sidebar ({{shortcut}})', {
              shortcut
            })
          : t(
              'auto.components.right.sidebar.index.9fffaf17c1',
              'Toggle right sidebar ({{value0}})',
              {
                value0: shortcut
              }
            )}
      </TooltipContent>
    </Tooltip>
  )
}
