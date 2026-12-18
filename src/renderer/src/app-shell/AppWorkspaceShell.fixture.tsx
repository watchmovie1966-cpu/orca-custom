import { defineFixture } from '../component-fixtures/component-fixture'
import { getDefaultSettings } from '../../../shared/orca-profiles/constants'
import { useFloatingWorkspacePanel } from '../components/floating-terminal/workspace/use-floating-workspace-panel'
import { useAppChromeLayout } from './chrome/use-app-chrome-layout'
import { AppWorkspaceShell } from './AppWorkspaceShell'
import { ConfirmationDialogProvider } from '../components/dismiss/confirmation/confirmation-dialog'
import { LinkRoutingPreferenceDialogProvider } from '../components/link-actions/link-routing-preference-dialog'

function BrowserWorkspace(): React.JSX.Element {
  const layout = useAppChromeLayout()
  const floatingWorkspace = useFloatingWorkspacePanel()
  return (
    <div className="app-layout" style={{ height: 800, width: '100%' }}>
      <ConfirmationDialogProvider>
        <LinkRoutingPreferenceDialogProvider>
          <AppWorkspaceShell
            layout={layout}
            floatingWorkspace={{ ...floatingWorkspace, showToggleButton: false }}
          />
        </LinkRoutingPreferenceDialogProvider>
      </ConfirmationDialogProvider>
    </div>
  )
}

export const browserWorkspace = defineFixture({
  width: 1440,
  store: {
    activeView: 'terminal',
    sidebarOpen: true,
    sidebarWidth: 280,
    rightSidebarOpen: true,
    rightSidebarTab: 'explorer',
    rightSidebarWidth: 350,
    settings: {
      ...getDefaultSettings('/home/fixture'),
      botsEnabled: false,
      experimentalAppRail: true,
      floatingTerminalEnabled: false
    }
  },
  setup: () => {
    Reflect.set(window, '__ORCA_WEB_CLIENT__', true)
  },
  render: () => <BrowserWorkspace />
})
