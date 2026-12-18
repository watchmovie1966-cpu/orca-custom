const vscode = require('vscode')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const execute = promisify(execFile)

async function cliPath() {
  const configured = vscode.workspace.getConfiguration('orca').get('cliPath', '').trim()
  const candidates = configured
    ? [configured]
    : process.platform === 'win32'
      ? [
          path.join(
            process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
            'Programs',
            'orca',
            'resources',
            'bin',
            'orca.exe'
          )
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/Orca.app/Contents/Resources/bin/orca',
            '/usr/local/bin/orca',
            path.join(os.homedir(), '.local/bin/orca')
          ]
        : [path.join(os.homedir(), '.local/bin/orca'), '/usr/local/bin/orca', '/usr/bin/orca']
  for (const candidate of candidates) {
    if (
      !path.isAbsolute(candidate) ||
      (process.platform === 'win32' && !candidate.toLowerCase().endsWith('.exe'))
    ) {
      continue
    }
    try {
      if ((await fs.stat(candidate)).isFile()) {
        return candidate
      }
    } catch {}
  }
  throw new Error('找不到 Orca CLI。请在插件设置中填写 orca.cliPath，并先启动 Orca 后端。')
}

function backendEnvironment(pairingInput) {
  const env = { ...process.env }
  for (const key of Object.keys(env)) {
    if (key.toUpperCase().startsWith('ORCA_') || key === 'ELECTRON_RUN_AS_NODE') {
      delete env[key]
    }
  }
  env.ORCA_BACKGROUND_LAUNCH = '1'
  const profile = vscode.workspace.getConfiguration('orca').get('backendDataPath', '').trim()
  if (profile) {
    env.ORCA_USER_DATA_PATH = profile
  }
  if (pairingInput) {
    env.ORCA_PAIRING_CODE = pairingInput
  }
  return env
}

async function query(args, pairingInput) {
  const executable = await cliPath()
  const env = backendEnvironment(pairingInput)
  let stdout
  try {
    ;({ stdout } = await execute(executable, [...args, '--json'], {
      env,
      windowsHide: true,
      timeout: 25000,
      maxBuffer: 16 * 1024 * 1024,
      encoding: 'utf8'
    }))
  } catch {
    throw new Error('Orca 后端请求失败。确认 Orca 正在运行，CLI 与数据目录配置正确，或重新配对。')
  }
  let response
  try {
    response = JSON.parse(stdout)
  } catch {
    throw new Error('Orca CLI 未返回有效 JSON。')
  }
  if (!response.ok || !response.result) {
    throw new Error('Orca 后端未能完成请求，请检查连接。')
  }
  return response.result
}

module.exports = { query, cliPath, backendEnvironment }
