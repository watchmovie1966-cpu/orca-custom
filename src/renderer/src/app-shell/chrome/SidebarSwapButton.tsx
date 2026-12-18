import { ArrowRightLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { toggleSidebars, useSidebarsSwapped } from './sidebar-placement'

export function SidebarSwapButton(): React.JSX.Element {
  const t = useTranslate()
  const swapped = useSidebarsSwapped()
  const label = t('web.layout.swapSidebars', 'Swap sidebars')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant={swapped ? 'secondary' : 'ghost'}
          size="icon-sm"
          className="shrink-0 [-webkit-app-region:no-drag]"
          aria-label={label}
          aria-pressed={swapped}
          onClick={toggleSidebars}
        >
          <ArrowRightLeft aria-hidden />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
