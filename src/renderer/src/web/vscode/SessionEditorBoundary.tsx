import type { NativeChatViewProps } from '@/components/native-chat/native-chat-view-types'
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
        正在移交会话…
      </div>
    )
  }
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-background p-4 text-foreground">
      <p className="text-sm">此会话已在独立的 VS Code 编辑区标签页中打开。</p>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => void requestVSCodeHost('focusSessionEditor', editor.id)}>
          前往会话
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void requestVSCodeHost('returnSessionEditor', editor.id)}
        >
          移回此处
        </Button>
      </div>
    </div>
  )
}
