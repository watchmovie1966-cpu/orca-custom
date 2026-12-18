const fs = require('node:fs/promises')
const path = require('node:path')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const execute = promisify(execFile)
const KEYS = [
  '*\\shell\\OrcaVSCodeWorkbench',
  'Directory\\shell\\OrcaVSCodeWorkbench',
  'Directory\\Background\\shell\\OrcaVSCodeWorkbench',
  'Drive\\shell\\OrcaVSCodeWorkbench'
]

async function registry(args) {
  const executable = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe')
  return execute(executable, args, { windowsHide: true, timeout: 10_000 })
}

async function installWindowsMenu({ extensionPath, storagePath, codePath, scheme }) {
  if (process.platform !== 'win32' || !['vscode', 'vscode-insiders'].includes(scheme)) {
    throw new Error('此入口仅支持 Windows 桌面版 VS Code。')
  }
  await fs.access(codePath)
  const directory = path.join(storagePath, 'windows')
  const launcher = path.join(directory, 'orca-workbench-open.exe')
  await fs.mkdir(directory, { recursive: true })
  await fs.copyFile(
    path.join(extensionPath, 'dist', 'windows', 'orca-workbench-open.exe'),
    launcher
  )
  for (const key of KEYS) {
    const fullKey = `HKCU\\Software\\Classes\\${key}`
    const target = key.includes('Background') ? '%V' : '%1'
    const values = [
      ['/ve', '用 Orca（VS Code）打开'],
      ['/v', 'Icon', codePath],
      ['/v', 'MultiSelectModel', 'Single']
    ]
    for (const value of values) {
      await registry([
        'add',
        fullKey,
        ...value.slice(0, -1),
        '/t',
        'REG_SZ',
        '/d',
        value.at(-1),
        '/f'
      ])
    }
    await registry([
      'add',
      `${fullKey}\\command`,
      '/ve',
      '/t',
      'REG_SZ',
      '/d',
      `"${launcher}" --code "${codePath}" --scheme "${scheme}" --path "${target}/"`,
      '/f'
    ])
  }
  await fs.writeFile(
    path.join(directory, 'installed.json'),
    JSON.stringify({ scheme, codePath }),
    'utf8'
  )
}

async function uninstallWindowsMenu(storagePath) {
  if (process.platform !== 'win32') {
    return
  }
  for (const key of KEYS) {
    try {
      await registry(['delete', `HKCU\\Software\\Classes\\${key}`, '/f'])
    } catch (error) {
      if (error.code !== 1) {
        throw error
      }
    }
  }
  await fs.rm(path.join(storagePath, 'windows', 'installed.json'), { force: true })
}

module.exports = { installWindowsMenu, uninstallWindowsMenu }
