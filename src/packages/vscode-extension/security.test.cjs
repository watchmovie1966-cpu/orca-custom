const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { parsePairing, resolveWorkspaceFile } = require('./security.cjs')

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

test('native file access rejects traversal, sibling-prefix and symlink escapes', async () => {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'orca-vscode-boundary-'))
  try {
    const root = path.join(temporary, 'workspace')
    const outside = path.join(temporary, 'workspace-other')
    await fs.mkdir(root)
    await fs.mkdir(outside)
    await fs.writeFile(path.join(root, 'readme.md'), 'fixture')
    await fs.writeFile(path.join(outside, 'private.md'), 'outside')
    await fs.symlink(
      outside,
      path.join(root, 'escape'),
      process.platform === 'win32' ? 'junction' : 'dir'
    )
    assert.equal(
      await resolveWorkspaceFile(root, path.join(root, 'readme.md')),
      await fs.realpath(path.join(root, 'readme.md'))
    )
    for (const candidate of [
      path.join(root, '..', 'workspace-other', 'private.md'),
      path.join(root, 'escape', 'private.md')
    ]) {
      await assert.rejects(resolveWorkspaceFile(root, candidate), /文件不在所选工作区内/)
    }
    await assert.rejects(resolveWorkspaceFile(root, '../private.md'))
  } finally {
    await fs.rm(temporary, { recursive: true, force: true })
  }
})
