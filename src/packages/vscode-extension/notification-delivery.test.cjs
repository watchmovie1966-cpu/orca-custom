const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createNotificationDelivery } = require('./notification-delivery.cjs')

test('one notification owns delivery across concurrent surfaces and failed attempts can retry', async () => {
  const deliver = createNotificationDelivery()
  const notification = { source: 'agent-task-complete', notificationId: 'chat-one:turn-one' }
  const calls = []
  let finish
  const pending = new Promise((resolve) => {
    finish = resolve
  })
  const first = deliver('paired-one', notification, async () => {
    calls.push('first')
    await pending
    return { delivered: true }
  })
  const duplicate = () =>
    deliver('paired-one', notification, async () => {
      assert.fail('A duplicate must not reach native delivery')
    })
  assert.deepEqual(await Promise.all([duplicate(), duplicate()]), [
    { delivered: false, reason: 'cooldown' },
    { delivered: false, reason: 'cooldown' }
  ])
  finish()
  assert.deepEqual(await first, { delivered: true })
  assert.deepEqual(await duplicate(), { delivered: false, reason: 'cooldown' })
  assert.deepEqual(calls, ['first'])

  const success = async () => ({ delivered: true })
  assert.deepEqual(await deliver('paired-two', notification, success), { delivered: true })
  assert.deepEqual(
    await deliver('paired-one', { ...notification, executionHost: 'runtime:other' }, success),
    { delivered: true }
  )
  assert.deepEqual(
    await deliver('paired-one', { ...notification, notificationId: 'chat-two:turn-one' }, success),
    { delivered: true }
  )
  assert.deepEqual(
    await deliver('paired-one', { ...notification, notificationId: 'chat-one:turn-two' }, success),
    { delivered: true }
  )

  const retry = { ...notification, notificationId: 'retry' }
  await assert.rejects(
    deliver('paired-one', retry, async () => {
      throw new Error('Native delivery failed')
    }),
    /Native delivery failed/
  )
  assert.deepEqual(
    await deliver('paired-one', retry, async () => ({ delivered: false, reason: 'not-displayed' })),
    { delivered: false, reason: 'not-displayed' }
  )
  assert.deepEqual(await deliver('paired-one', retry, success), { delivered: true })
})
