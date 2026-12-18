const path = require('node:path')
const fs = require('node:fs/promises')
const { createHash } = require('node:crypto')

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

function pathKey(value) {
  return process.platform === 'win32' ? path.resolve(value).toLowerCase() : path.resolve(value)
}

async function resolveWorkspaceFile(root, candidate) {
  if (typeof candidate !== 'string' || !path.isAbsolute(candidate)) {
    throw new Error('需要工作区内的绝对路径。')
  }
  const [realRoot, realFile] = await Promise.all([fs.realpath(root), fs.realpath(candidate)])
  const relative = path.relative(realRoot, realFile)
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error('文件不在所选工作区内。')
  }
  return realFile
}

module.exports = { parsePairing, pathKey, resolveWorkspaceFile }
