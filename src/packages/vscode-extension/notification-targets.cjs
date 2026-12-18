const fs = require('node:fs/promises')
const path = require('node:path')
const { randomBytes } = require('node:crypto')

const LIFETIME = 7 * 24 * 60 * 60_000
const TOKEN = /^[a-f0-9]{48}$/

function parseNotificationTarget(value) {
  if (value == null) {
    return null
  }
  const text = (key, required = false) => {
    const field = value[key]
    if (field == null && !required) {
      return undefined
    }
    if (
      typeof field !== 'string' ||
      !field ||
      field.length > 2048 ||
      [...field].some((character) => character.charCodeAt(0) < 32)
    ) {
      throw new Error('通知会话目标无效。')
    }
    return field
  }
  if (typeof value !== 'object' || !['terminal', 'agent-session'].includes(value.surface)) {
    throw new Error('通知会话目标无效。')
  }
  return {
    surface: value.surface,
    worktreeId: text('worktreeId', true),
    tabId: text('tabId', true),
    leafId: text('leafId'),
    paneKey: text('paneKey'),
    sessionId: text('sessionId')
  }
}

function parseNotificationUri(uri, scheme) {
  const params = new URLSearchParams(uri.query)
  const token = params.get('token')
  const windows = params.getAll('windowId')
  if (
    uri.scheme !== scheme ||
    uri.authority !== 'orca-local.orca-workbench' ||
    uri.path !== '/notification' ||
    uri.fragment ||
    params.getAll('token').length !== 1 ||
    windows.length > 1 ||
    (windows.length === 1 && !/^\d+$/.test(windows[0])) ||
    [...params.keys()].some((key) => key !== 'token' && key !== 'windowId') ||
    !TOKEN.test(token ?? '')
  ) {
    throw new Error('Orca 通知链接无效。')
  }
  return token
}

function createNotificationTargets(directory) {
  return {
    async save(environmentId, target) {
      await fs.mkdir(directory, { recursive: true })
      const files = (await fs.readdir(directory)).filter((name) => TOKEN.test(name))
      const now = Date.now()
      const entries = await Promise.all(
        files.map(async (name) => {
          const filename = path.join(directory, name)
          try {
            return { filename, modified: (await fs.stat(filename)).mtimeMs }
          } catch (error) {
            if (error.code !== 'ENOENT') {
              throw error
            }
          }
        })
      )
      const sorted = entries.filter(Boolean).sort((a, b) => b.modified - a.modified)
      await Promise.all(
        sorted
          .filter((entry, index) => index >= 511 || now - entry.modified > LIFETIME)
          .map(async ({ filename }) => {
            try {
              await fs.unlink(filename)
            } catch (error) {
              if (error.code !== 'ENOENT') {
                throw error
              }
            }
          })
      )
      const token = randomBytes(24).toString('hex')
      await fs.writeFile(
        path.join(directory, token),
        JSON.stringify({
          environmentId,
          expires: now + LIFETIME,
          target: parseNotificationTarget(target)
        }),
        { encoding: 'utf8', flag: 'wx', mode: 0o600 }
      )
      return token
    },
    async read(token, environmentId) {
      if (!TOKEN.test(token)) {
        throw new Error('Orca 通知链接无效。')
      }
      let record
      try {
        record = JSON.parse(await fs.readFile(path.join(directory, token), 'utf8'))
      } catch {
        throw new Error('此通知已失效，请在 VS Code 中打开 Orca。')
      }
      if (
        !environmentId ||
        record.environmentId !== environmentId ||
        !Number.isFinite(record.expires) ||
        record.expires <= Date.now()
      ) {
        throw new Error('此通知已过期或属于其他 Orca 连接。')
      }
      return parseNotificationTarget(record.target)
    }
  }
}

module.exports = { parseNotificationTarget, parseNotificationUri, createNotificationTargets }
