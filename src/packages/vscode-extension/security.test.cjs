const { test } = require('node:test')
const assert = require('node:assert/strict')
const {
  parsePairing,
  parseExternalUrl,
  parseLocalPath,
  assertLocalOwner,
  parseOpenResourceUri
} = require('./security.cjs')

test('webview external links cannot invoke commands or local executables', () => {
  assert.equal(parseExternalUrl('https://example.com/docs'), 'https://example.com/docs')
  assert.equal(parseExternalUrl('http://localhost:3000'), 'http://localhost:3000/')
  assert.equal(parseExternalUrl('mailto:dev@example.com'), 'mailto:dev@example.com')
  for (const value of [
    'command:workbench.action.terminal.new',
    'file:///C:/Windows/System32/cmd.exe',
    'vscode://publisher.extension/run',
    'javascript:alert(1)',
    'data:text/html,test',
    'https://user:secret@example.com/',
    null
  ]) {
    assert.throws(() => parseExternalUrl(value))
  }
})

test('native file operations accept only fully qualified ordinary paths', () => {
  assert.equal(
    parseLocalPath('D:\\项目 空格\\a & # %20.txt', 'win32'),
    'D:\\项目 空格\\a & # %20.txt'
  )
  assert.equal(
    parseLocalPath('\\\\server\\share\\file.txt', 'win32'),
    '\\\\server\\share\\file.txt'
  )
  assert.equal(parseLocalPath('/tmp/example', 'linux'), '/tmp/example')
  for (const value of [
    'file:///C:/test.txt',
    'command:run',
    'C:relative',
    '\\root-relative',
    '\\\\?\\C:\\test',
    '\\\\.\\pipe\\test',
    'C:\\file.txt:stream',
    'C:\\file.exe ',
    'C:\\file\nname',
    '../file'
  ]) {
    assert.throws(() => parseLocalPath(value, 'win32'))
  }
  assert.throws(() => parseLocalPath('relative', 'linux'))
})

test('native ownership never aliases another runtime or SSH host to this computer', () => {
  assert.doesNotThrow(() => assertLocalOwner('local', 'paired-runtime'))
  assert.doesNotThrow(() => assertLocalOwner('runtime:paired-runtime', 'paired-runtime'))
  for (const owner of [
    'runtime:other',
    'ssh:host',
    'unresolved',
    null,
    'runtime:paired-runtime%00'
  ]) {
    assert.throws(() => assertLocalOwner(owner, 'paired-runtime'))
  }
})

test('Explorer URI paths survive Chinese, spaces, fragments, percent and ampersand literally', () => {
  const path =
    process.platform === 'win32'
      ? 'D:\\项目 空格\\a & # %20 +.txt'
      : '/tmp/项目 空格/a & # %20 +.txt'
  const uri = {
    scheme: 'vscode',
    authority: 'orca-local.orca-workbench',
    path: '/open',
    query: `path64=${Buffer.from(path).toString('base64url')}`,
    fragment: ''
  }
  assert.equal(parseOpenResourceUri(uri, 'vscode'), path)
  for (const changes of [
    { authority: 'other.extension' },
    { scheme: 'command' },
    { path: '/run' },
    { fragment: 'extra' },
    { query: `${uri.query}&path64=other` },
    { query: 'path64=%%%25' },
    { query: 'path64=Yw' }
  ]) {
    assert.throws(() => parseOpenResourceUri({ ...uri, ...changes }, 'vscode'))
  }
})

test('only loopback runtime offers can authorize this local-file prototype', () => {
  const offer = {
    v: 2,
    endpoint: 'ws://127.0.0.1:6768',
    deviceToken: 'fixture-only',
    publicKeyB64: Buffer.alloc(32, 1).toString('base64'),
    scope: 'runtime'
  }
  const encode = (changes) =>
    `orca://pair?code=${Buffer.from(JSON.stringify({ ...offer, ...changes })).toString('base64url')}`
  assert.equal(parsePairing(encode({})).connectSource, 'ws://127.0.0.1:6768')
  assert.equal(
    parsePairing(encode({})).environmentId,
    parsePairing(encode({ deviceToken: 'replacement-token' })).environmentId
  )
  assert.notEqual(
    parsePairing(encode({})).environmentId,
    parsePairing(encode({ publicKeyB64: Buffer.alloc(32, 2).toString('base64') })).environmentId
  )
  for (const changes of [
    { endpoint: 'ws://127.0.0.1.attacker.invalid:6768' },
    { endpoint: 'ws://192.168.1.2:6768' },
    { endpoint: 'file:///etc/passwd' },
    { endpoint: 'ws://secret@localhost:6768' },
    { scope: 'mobile' },
    { deviceToken: '' },
    { publicKeyB64: 'invalid' }
  ]) {
    assert.throws(() => parsePairing(encode(changes)))
  }
})
