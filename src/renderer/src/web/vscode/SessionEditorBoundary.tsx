import type { NativeChatViewProps } from '@/components/native-chat/native-chat-view-types'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { getVSCodeSessionEditor, useVSCodeSessionEditors } from './session-editor-state'
import { requestVSCodeHost } from './host-bridge'

export function SessionEditorBoundary({
  view,
  children
}: {
  view: NativeChatViewProps
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const editors = useVSCodeSessionEditors()
  const environmentId =
    view.mode === 'structured' && view.target.kind === 'environment'
      ? view.target.environmentId
      : null
  const editor =
    view.mode === 'structured'
      ? editors.find(
          (entry) =>
            entry.session.environmentId === environmentId &&
            entry.session.sessionId === view.sessionId
        )
      : undefined
  if (!editor || editor.id === getVSCodeSessionEditor()?.id) {
    return <>{children}</>
  }
  if (editor.id === 'pending') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-background p-4 text-sm text-foreground">
        {t('vscode.movingSession', 'Moving session…')}
      </div>
    )
  }
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-background p-4 text-foreground">
      <p className="text-sm">
        {t('vscode.sessionInEditor', 'This session is open in a separate VS Code editor tab.')}
      </p>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => void requestVSCodeHost('focusSessionEditor', editor.id)}>
          {t('vscode.goToSession', 'Go to Session')}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void requestVSCodeHost('returnSessionEditor', editor.id)}
        >
          {t('vscode.moveBackHere', 'Move Back Here')}
        </Button>
      </div>
    </div>
  )
}
