const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const { createNotificationTargets, parseNotificationUri } = require('./notification-targets.cjs')

test('notification links resolve only their persisted session and paired environment across reloads', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'orca-notification-'))
  try {
    const targets = createNotificationTargets(directory)
    const session = {
      surface: 'agent-session',
      worktreeId: 'folder-中文',
      tabId: 'agent-session:first',
      sessionId: 'first'
    }
    const token = await targets.save('paired-one', session)
    await targets.save('paired-one', { ...session, sessionId: 'second' })
    const reloaded = createNotificationTargets(directory)
    assert.deepEqual(await reloaded.read(token, 'paired-one'), {
      ...session,
      leafId: undefined,
      paneKey: undefined
    })
    await assert.rejects(reloaded.read(token, 'paired-two'))
    await assert.rejects(reloaded.read('../outside', 'paired-one'))
    const uri = {
      scheme: 'vscode',
      authority: 'aiself.orca-workbench',
      path: '/notification',
      query: `token=${token}`,
      fragment: ''
    }
    for (const authority of ['aiself.orca-workbench', 'orca-local.orca-workbench']) {
      const ownedUri = { ...uri, authority }
      assert.equal(parseNotificationUri(ownedUri, 'vscode', authority), token)
      assert.equal(
        parseNotificationUri(
          { ...ownedUri, query: `${uri.query}&windowId=7` },
          'vscode',
          authority
        ),
        token
      )
      const otherAuthority =
        authority === 'aiself.orca-workbench'
          ? 'orca-local.orca-workbench'
          : 'aiself.orca-workbench'
      assert.throws(() => parseNotificationUri(ownedUri, 'vscode', otherAuthority))
      assert.throws(() => parseNotificationUri(ownedUri, 'vscode'))
    }
    for (const change of [
      { scheme: 'orca' },
      { authority: 'another.extension' },
      { path: '/open' },
      { query: `token=${token}&token=${token}` },
      { query: `token=${token}&windowId=7&windowId=8` },
      { query: `token=${token}&command=run` },
      { query: `token=${token}&windowId=_blank` },
      { query: 'token=../outside' },
      { fragment: 'extra' }
    ]) {
      assert.throws(() => parseNotificationUri({ ...uri, ...change }, 'vscode', uri.authority))
    }
    const filename = path.join(directory, token)
    const record = JSON.parse(await fs.readFile(filename, 'utf8'))
    record.expires = 0
    await fs.writeFile(filename, JSON.stringify(record))
    await assert.rejects(reloaded.read(token, 'paired-one'))
  } finally {
    await fs.rm(directory, { recursive: true, force: true })
  }
})
