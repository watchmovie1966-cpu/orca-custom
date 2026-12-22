export function isVSCodeClient(): boolean {
  return typeof window !== 'undefined' && window.__ORCA_VSCODE__ === true
}

export function isVSCodeProjectNavigator(): boolean {
  return (
    isVSCodeClient() &&
    (window.__ORCA_VSCODE_VIEW__ === 'projects' || window.__ORCA_VSCODE_VIEW__ === 'projectsEditor')
  )
}

export function isVSCodeLocalHost(ownerHostId: string): boolean {
  if (!isVSCodeClient()) {
    return false
  }
  const environmentId = window.__ORCA_VSCODE_ENVIRONMENT_ID__
  return (
    ownerHostId === 'local' ||
    Boolean(environmentId && ownerHostId === `runtime:${encodeURIComponent(environmentId)}`)
  )
}

declare global {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- Window needs declaration merging.
  interface Window {
    __ORCA_VSCODE__?: boolean
    __ORCA_VSCODE_ENVIRONMENT_ID__?: string
    __ORCA_VSCODE_VIEW__?: 'editor' | 'sidebar' | 'projects' | 'projectsEditor'
  }
}
