export function isVSCodeClient(): boolean {
  return typeof window !== 'undefined' && window.__ORCA_VSCODE__ === true
}

declare global {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- Window needs declaration merging.
  interface Window {
    __ORCA_VSCODE__?: boolean
  }
}
