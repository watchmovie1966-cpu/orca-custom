import { spawnNativeProcessSync as spawnSync } from '@orca/process-host/native-process-spawn'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

export async function buildWindowsLauncher() {
  if (process.platform !== 'win32') {
    return
  }
  const root = fileURLToPath(new URL('../', import.meta.url))
  const output = join(root, 'dist', 'windows')
  await mkdir(output, { recursive: true })
  const compiler = join(
    process.env.SystemRoot || 'C:\\Windows',
    'Microsoft.NET',
    'Framework64',
    'v4.0.30319',
    'csc.exe'
  )
  const result = spawnSync(
    compiler,
    [
      '/nologo',
      '/target:winexe',
      '/optimize+',
      `/out:${join(output, 'orca-workbench-open.exe')}`,
      join(root, 'scripts', 'windows', 'OrcaWorkbenchOpen.cs')
    ],
    {
      windowsHide: true,
      stdio: 'inherit',
      env: { ...process.env, ORCA_BACKGROUND_LAUNCH: '1' }
    }
  )
  if (result.error) {
    throw result.error
  }
  if (result.status !== 0) {
    throw new Error('Could not build the Windows Explorer launcher.')
  }
  const nativeResult = spawnSync(
    compiler,
    [
      '/nologo',
      '/target:winexe',
      '/optimize+',
      '/reference:System.Windows.Forms.dll',
      '/reference:System.Drawing.dll',
      '/reference:System.Web.Extensions.dll',
      `/out:${join(output, 'orca-native-host.exe')}`,
      join(root, 'scripts', 'windows', 'OrcaNativeHost.cs')
    ],
    { windowsHide: true, stdio: 'inherit', env: { ...process.env, ORCA_BACKGROUND_LAUNCH: '1' } }
  )
  if (nativeResult.error) {
    throw nativeResult.error
  }
  if (nativeResult.status !== 0) {
    throw new Error('Could not build the Windows native companion.')
  }
}
