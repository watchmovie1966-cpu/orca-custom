const { createHash } = require('node:crypto')
const path = require('node:path')

function parsePairing(input) {
  if (typeof input !== 'string' || input.length > 32768) {
    throw new Error('配对信息无效。')
  }
  let code = input.trim()
  if (code.startsWith('http://') || code.startsWith('https://')) {
    const page = new URL(code)
    code = new URLSearchParams(page.hash.slice(1)).get('pairing') || ''
  }
  if (code.startsWith('orca://')) {
    code = new URL(code).searchParams.get('code') || ''
  }
  let offer
  try {
    offer = JSON.parse(Buffer.from(code, 'base64url').toString('utf8'))
  } catch {
    throw new Error('无法解析 Orca 配对链接。')
  }
  if (
    !offer ||
    offer.v !== 2 ||
    typeof offer.endpoint !== 'string' ||
    typeof offer.deviceToken !== 'string' ||
    !offer.deviceToken ||
    typeof offer.publicKeyB64 !== 'string' ||
    Buffer.from(offer.publicKeyB64, 'base64').length !== 32 ||
    (offer.scope && offer.scope !== 'runtime')
  ) {
    throw new Error('需要 Orca 运行时配对链接。')
  }
  const endpoint = new URL(offer.endpoint)
  if (
    !['ws:', 'wss:'].includes(endpoint.protocol) ||
    endpoint.username ||
    endpoint.password ||
    endpoint.hash ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname)
  ) {
    throw new Error('此原型支持本机 Orca 后端，请使用 127.0.0.1 的配对链接。')
  }
  return {
    input: `orca://pair?code=${code}`,
    endpoint: endpoint.href,
    connectSource: endpoint.origin,
    environmentId: `vscode-${createHash('sha256').update(offer.publicKeyB64).digest('hex').slice(0, 24)}`
  }
}

function parseExternalUrl(value) {
  if (typeof value !== 'string' || value.length > 32768) {
    throw new Error('链接无效。')
  }
  const url = new URL(value)
  if (!['http:', 'https:', 'mailto:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('仅支持网页或邮件链接。')
  }
  return url.href
}

function parseLocalPath(value, platform = process.platform) {
  if (
    typeof value !== 'string' ||
    !value ||
    value.length > 32768 ||
    [...value].some((character) => character.charCodeAt(0) < 32)
  ) {
    throw new Error('本机文件路径无效。')
  }
  if (platform === 'win32') {
    if (
      !/^(?:[a-z]:[\\/]|\\\\[^\\/]+[\\/][^\\/]+)/i.test(value) ||
      /^\\\\[?.][\\/]/.test(value) ||
      /[:<>"|?*]/.test(value.replace(/^[a-z]:/i, '')) ||
      value.split(/[\\/]/).some((part) => part !== '.' && part !== '..' && /[. ]$/.test(part))
    ) {
      throw new Error('需要完整的 Windows 文件路径。')
    }
    return path.win32.normalize(value)
  }
  if (!path.posix.isAbsolute(value)) {
    throw new Error('需要绝对文件路径。')
  }
  return path.posix.normalize(value)
}

function assertLocalOwner(ownerHostId, environmentId) {
  if (ownerHostId !== 'local' && ownerHostId !== `runtime:${encodeURIComponent(environmentId)}`) {
    const error = new Error('此文件属于其他主机，无法在本机打开。')
    error.code = 'REMOTE_PATH'
    throw error
  }
}

function parseOpenResourceUri(uri, scheme) {
  if (
    uri.scheme !== scheme ||
    uri.authority !== 'orca-local.orca-workbench' ||
    uri.path !== '/open' ||
    uri.fragment
  ) {
    throw new Error('Orca 打开链接无效。')
  }
  const params = new URLSearchParams(uri.query)
  const encoded = params.get('path64')
  if (params.size !== 1 || !encoded || !/^[\w-]+$/.test(encoded)) {
    throw new Error('Orca 打开链接缺少文件路径。')
  }
  const decoded = Buffer.from(encoded, 'base64url').toString('utf8')
  if (Buffer.from(decoded, 'utf8').toString('base64url') !== encoded) {
    throw new Error('Orca 文件路径编码无效。')
  }
  return parseLocalPath(decoded)
}

module.exports = {
  parsePairing,
  parseExternalUrl,
  parseLocalPath,
  assertLocalOwner,
  parseOpenResourceUri
}
