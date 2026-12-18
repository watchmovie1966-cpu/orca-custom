import { isVSCodeClient } from '@/app-shell/platform/vscode-client'

/** Srcdoc inherits the Webview CSP; keep opaque frame isolation while authorizing its scripts. */
export function vscodeFrameDocument(html: string): string {
  if (!isVSCodeClient()) {
    return html
  }
  const nonce = document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce
  if (!nonce) {
    return html
  }
  const frame = new DOMParser().parseFromString(html, 'text/html')
  const policies = Array.from(frame.querySelectorAll<HTMLMetaElement>('meta[http-equiv]')).filter(
    (meta) => meta.httpEquiv.toLowerCase() === 'content-security-policy'
  )
  const scriptDirective = /(^|;)\s*script-src(?:-elem)?\s+([^;]+)/gi
  const noncePolicies = policies.flatMap((meta) =>
    Array.from(meta.content.matchAll(scriptDirective), (match) =>
      Array.from(match[2].matchAll(/'nonce-([^']+)'/g), (source) => source[1])
    ).filter((sources) => sources.length > 0)
  )
  for (const script of frame.querySelectorAll('script')) {
    if (noncePolicies.every((sources) => sources.includes(script.nonce))) {
      script.setAttribute('nonce', nonce)
    }
  }
  for (const meta of policies) {
    meta.content = meta.content.replace(scriptDirective, (directive) =>
      directive.replace(/'nonce-[^']+'/g, `'nonce-${nonce}'`)
    )
  }
  return `<!doctype html>${frame.documentElement.outerHTML}`
}
