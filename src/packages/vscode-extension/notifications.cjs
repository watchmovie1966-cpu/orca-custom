const path = require('node:path')
const { createHash } = require('node:crypto')
const {
  createNotificationTargets,
  parseNotificationTarget,
  parseNotificationUri
} = require('./notification-targets.cjs')
const { createNotificationDelivery } = require('./notification-delivery.cjs')

function createNotifications(vscode, context, getPairing, companion, reveal) {
  const extensionAuthority = context.extension.id
  const deliver = createNotificationDelivery()
  const targets = createNotificationTargets(
    path.join(context.globalStorageUri.fsPath, 'notifications')
  )
  const appId = `Orca.Workbench.${createHash('sha256')
    .update(`${process.execPath}\0${vscode.env.uriScheme}`)
    .digest('hex')
    .slice(0, 16)}`
  const configure = () =>
    companion.request('configureNotifications', {
      appId,
      editorPath: process.execPath,
      scheme: vscode.env.uriScheme,
      displayName: `Orca (${vscode.env.appName})`
    })
  return {
    async request(method, value) {
      if (method === 'notify') {
        const pairing = getPairing()
        if (!pairing) {
          throw new Error('请先连接 Orca。')
        }
        const notification = {
          ...value,
          target: parseNotificationTarget(value?.target),
          title: String(value?.title || 'Orca').slice(0, 63),
          body: String(value?.body || '').slice(0, 4000)
        }
        return deliver(pairing.environmentId, notification, async () => {
          const token = await targets.save(pairing.environmentId, notification.target)
          const uri = vscode.Uri.from({
            scheme: vscode.env.uriScheme,
            authority: extensionAuthority,
            path: '/notification',
            query: `token=${token}`
          })
          const { title, body } = notification
          if (process.platform === 'win32') {
            await configure()
            const activationUri = (await vscode.env.asExternalUri(uri)).toString()
            if (getPairing() !== pairing) {
              return { delivered: false, reason: 'invalid-request' }
            }
            return companion.request('notify', {
              title,
              body,
              activationUri,
              tag: token.slice(0, 16)
            })
          }
          void vscode.window
            .showInformationMessage(`${title}: ${body}`, '打开会话')
            .then(async (choice) => {
              if (choice === '打开会话') {
                await reveal(await targets.read(token, getPairing()?.environmentId))
              }
            })
            .catch((error) => vscode.window.showErrorMessage(String(error.message)))
          return { delivered: true }
        })
      }
      if (process.platform === 'win32') {
        if (method !== 'playNotificationSound') {
          await configure()
        }
        return companion.request(method, value)
      }
      if (method === 'notificationStatus') {
        return { supported: true, platform: process.platform, requested: true }
      }
      return method === 'playNotificationSound'
        ? { played: false, reason: 'unsupported-type' }
        : { dismissed: 0 }
    },
    async handleUri(uri) {
      const token = parseNotificationUri(uri, vscode.env.uriScheme, extensionAuthority)
      await reveal(await targets.read(token, getPairing()?.environmentId))
    }
  }
}

module.exports = { createNotifications }
