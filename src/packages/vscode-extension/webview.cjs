const vscode = require('vscode')
const fs = require('node:fs/promises')
const path = require('node:path')
const { randomBytes } = require('node:crypto')

function escapeHtml(value) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]
  )
}

async function webviewHtml(webview, extensionUri, pairing) {
  const root = vscode.Uri.joinPath(extensionUri, 'dist', 'web')
  let html = await fs.readFile(path.join(root.fsPath, 'vscode-index.html'), 'utf8')
  const nonce = randomBytes(24).toString('base64')
  html = html
    .replace(/(src|href)="\.\/([^"<>]+)"/g, (_match, attribute, resource) => {
      if (resource.split('/').includes('..')) {
        throw new Error('无效的插件资源路径。')
      }
      return `${attribute}="${escapeHtml(webview.asWebviewUri(vscode.Uri.joinPath(root, resource)).toString())}"`
    })
    .replace(/<script /g, `<script nonce="${nonce}" `)
  const csp = [
    "default-src 'none'",
    `script-src 'nonce-${nonce}' ${webview.cspSource} 'wasm-unsafe-eval'`,
    `style-src ${webview.cspSource} 'unsafe-inline'`,
    `img-src ${webview.cspSource} data: blob: https:`,
    `font-src ${webview.cspSource} data: blob:`,
    `connect-src ${webview.cspSource} ${pairing.connectSource}`,
    `worker-src blob: data:`,
    `media-src ${webview.cspSource} blob: data:`,
    "frame-src 'self' blob: data:",
    "base-uri 'none'",
    "form-action 'none'"
  ].join('; ')
  return html.replace(
    '<head>',
    `<head><meta http-equiv="Content-Security-Policy" content="${escapeHtml(csp)}">`
  )
}

module.exports = { webviewHtml }
