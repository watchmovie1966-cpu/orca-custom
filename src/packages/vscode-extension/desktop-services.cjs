const fs = require('node:fs/promises')
const path = require('node:path')
const { cliPath, backendEnvironment, query } = require('./backend.cjs')

function createDesktopServices(vscode, getPairing, companion) {
  const logins = new Map()
  return {
    async request(method, value) {
      switch (method) {
        case 'openNotificationSettings':
          if (process.platform === 'win32') {
            await vscode.env.openExternal(vscode.Uri.parse('ms-settings:notifications'))
          }
          return
        case 'notify':
        case 'dismissNotifications':
        case 'notificationStatus':
        case 'playNotificationSound':
          if (process.platform === 'win32') {
            return companion.request(method, value)
          }
          if (method === 'notificationStatus') {
            return { supported: true, platform: process.platform, requested: true }
          }
          if (method === 'notify') {
            void vscode.window.showInformationMessage(
              `${String(value?.title || 'Orca').slice(0, 63)}: ${String(value?.body || '').slice(0, 4000)}`
            )
            return { delivered: true }
          }
          return method === 'playNotificationSound'
            ? { played: false, reason: 'unsupported-type' }
            : { dismissed: 0 }
        case 'exportPdf': {
          if (typeof value?.html !== 'string') {
            throw new Error('PDF 导出内容无效。')
          }
          const title = [...String(value.title || 'Orca')]
            .map((character) => (character.charCodeAt(0) < 32 ? '_' : character))
            .join('')
            .replace(/[<>:"/\\|?*]/g, '_')
            .slice(0, 100)
          const destination = await vscode.window.showSaveDialog({
            title: '导出 PDF',
            defaultUri: vscode.Uri.file(path.join(require('node:os').homedir(), `${title}.pdf`)),
            filters: { PDF: ['pdf'] }
          })
          if (!destination) {
            return { success: false, cancelled: true }
          }
          if (destination.scheme !== 'file') {
            throw new Error('PDF 只能保存到本机文件。')
          }
          const { renderPdf } = require('./dist/host-services.cjs')
          const bytes = await renderPdf(value.html)
          await fs.writeFile(destination.fsPath, bytes)
          return { success: true, filePath: destination.fsPath }
        }
        case 'resolvePluginGitSource': {
          const { resolvePluginSource } = require('./dist/host-services.cjs')
          return resolvePluginSource(value)
        }
        case 'accountSignIn': {
          const provider = value?.provider
          if (!['claude', 'codex'].includes(provider)) {
            throw new Error('不支持此登录提供方。')
          }
          if (value.accountId) {
            throw new Error(
              '当前 Windows 后端尚未提供保留账号 ID 的重新认证接口，请在 Orca 桌面版中重新认证。新增账号可直接在此登录。'
            )
          }
          if (value.runtime === 'wsl') {
            throw new Error('此入口用于本机账号，WSL 账号请在 Orca 桌面版管理。')
          }
          if (logins.has(provider)) {
            throw new Error('此账号登录正在进行，请先完成或取消。')
          }
          const executable = await cliPath()
          const pairing = getPairing()
          if (!pairing) {
            throw new Error('请先连接本机 Orca。')
          }
          const [localStatus, pairedStatus] = await Promise.all([
            query(['status']),
            query(['status'], pairing.input)
          ])
          if (
            !localStatus.runtime?.runtimeId ||
            localStatus.runtime.runtimeId !== pairedStatus.runtime?.runtimeId ||
            getPairing() !== pairing
          ) {
            throw new Error(
              '当前配对后端与本机 CLI 数据目录不一致，请检查 orca.backendDataPath 后重新连接。'
            )
          }
          if (logins.has(provider)) {
            throw new Error('此账号登录正在进行，请先完成或取消。')
          }
          const terminalEnv = backendEnvironment()
          for (const key of Object.keys(process.env)) {
            if (!(key in terminalEnv)) {
              terminalEnv[key] = null
            }
          }
          return new Promise((resolve, reject) => {
            const terminal = vscode.window.createTerminal({
              name: `Orca · ${provider} 登录`,
              shellPath: executable,
              shellArgs: ['account', 'add', '--agent', provider],
              env: terminalEnv,
              cwd: require('node:os').homedir(),
              isTransient: true
            })
            let settled = false
            let poll
            let deadline
            function finish(code) {
              if (settled) {
                return
              }
              settled = true
              listener.dispose()
              clearInterval(poll)
              clearTimeout(deadline)
              logins.delete(provider)
              if (code === 0) {
                resolve({ completed: true })
              } else {
                reject(new Error('登录已取消或未完成，请查看 Orca 登录终端。'))
              }
            }
            const listener = vscode.window.onDidCloseTerminal((closed) => {
              if (closed === terminal) {
                finish(terminal.exitStatus?.code)
              }
            })
            poll = setInterval(() => {
              if (terminal.exitStatus) {
                finish(terminal.exitStatus.code)
              }
            }, 500)
            deadline = setTimeout(() => {
              terminal.dispose()
              finish(undefined)
            }, 14 * 60_000)
            logins.set(provider, {
              cancel: () => {
                terminal.dispose()
                finish(undefined)
              },
              reject,
              listener
            })
            terminal.show()
          })
        }
        case 'cancelAccountSignIn': {
          const login = logins.get(value?.provider)
          if (!login) {
            return false
          }
          login.cancel()
          return true
        }
        case 'confirmPluginApproval': {
          if (
            typeof value?.fingerprint !== 'string' ||
            !value.fingerprint ||
            value.fingerprint.length > 256
          ) {
            throw new Error('插件授权指纹无效。')
          }
          const choice = await vscode.window.showWarningMessage(
            String(value.message || '此插件需要在本机运行代码。').slice(0, 4000),
            { modal: true, detail: String(value.detail || '').slice(0, 16000) },
            '批准此版本'
          )
          return choice === '批准此版本'
        }
        default:
          throw new Error('不支持的桌面服务。')
      }
    },
    dispose() {
      for (const login of logins.values()) {
        login.listener.dispose()
        login.cancel()
        login.reject(new Error('Orca 登录界面已关闭。'))
      }
      logins.clear()
    }
  }
}

module.exports = { createDesktopServices }
