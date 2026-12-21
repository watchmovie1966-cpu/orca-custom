import type { PreloadApi } from '../../../../../preload/api-types'
import { noopUnsubscribe } from '../web-storage'

// A browser tab has no OS window to ask, so its page's own focus and visibility stand in.
function isWebWindowShown(): boolean {
  return document.visibilityState === 'visible'
}

function isWebWindowActive(): boolean {
  return isWebWindowShown() && document.hasFocus()
}

function onWebWindowShownChanged(callback: (shown: boolean) => void): () => void {
  const relay = (): void => callback(isWebWindowShown())
  document.addEventListener('visibilitychange', relay)
  return () => document.removeEventListener('visibilitychange', relay)
}

function onWebWindowActiveChanged(callback: (active: boolean) => void): () => void {
  const relay = (): void => callback(isWebWindowActive())
  window.addEventListener('focus', relay)
  window.addEventListener('blur', relay)
  document.addEventListener('visibilitychange', relay)
  return () => {
    window.removeEventListener('focus', relay)
    window.removeEventListener('blur', relay)
    document.removeEventListener('visibilitychange', relay)
  }
}

export function createWebUiNativeWindowApi() {
  return {
    // Why: a paired web client has no OS sleep signal; occlusion-driven visibilitychange already covers wake recovery.
    onSystemResumed: () => noopUnsubscribe,
    syncWindowChrome: () => {},
    setMarkdownEditorFocused: () => {},
    setRichMarkdownContextMenuTarget: () => {},
    markPlainTextContextMenuTarget: () => {},
    setTerminalInputFocused: () => {},
    setFloatingFocus: () => {},
    setShortcutRecorderFocused: () => {},
    setSandboxedFrameFocused: () => {},
    onRichMarkdownContextCommand: () => noopUnsubscribe,
    onFullscreenChanged: () => noopUnsubscribe,
    minimize: () => {},
    maximize: () => {},
    onMaximizeChanged: () => noopUnsubscribe,
    isWindowActive: () => Promise.resolve(isWebWindowActive()),
    onWindowActiveChanged: onWebWindowActiveChanged,
    // The generic fallback returns false, which permanently pauses visible terminal output.
    isWindowShown: () => Promise.resolve(isWebWindowShown()),
    onWindowShownChanged: onWebWindowShownChanged,
    requestClose: () => {},
    popupMenu: () => {},
    openSettings: () => {},
    onWindowCloseRequested: () => noopUnsubscribe,
    confirmWindowClose: () => {},
    cancelWindowClose: () => {},
    notifyWindowRevealed: () => {}
  } satisfies Partial<PreloadApi['ui']>
}
