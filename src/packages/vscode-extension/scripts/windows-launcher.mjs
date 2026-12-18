import { spawnNativeProcessSync as spawnSync } from '@orca/process-host/native-process-spawn'
import { mkdir, readdir, access } from 'node:fs/promises'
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
      '/utf8output',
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
  const versionOrder = new Intl.Collator(undefined, { numeric: true })
  const sdkRoot = join(
    process.env['ProgramFiles(x86)'] || process.env.ProgramFiles,
    'Windows Kits',
    '10',
    'UnionMetadata'
  )
  const versions = (await readdir(sdkRoot))
    .filter((name) => /^10\.[\d.]+$/.test(name))
    .sort((a, b) => versionOrder.compare(b, a))
  const metadata = join(sdkRoot, versions[0] || '', 'Windows.winmd')
  const facadeRoot = join(
    process.env['ProgramFiles(x86)'] || process.env.ProgramFiles,
    'Reference Assemblies',
    'Microsoft',
    'Framework',
    '.NETFramework'
  )
  const frameworks = (await readdir(facadeRoot))
    .filter((name) => /^v4\.[\d.]+$/.test(name))
    .sort((a, b) => versionOrder.compare(b, a))
  const facade = join(facadeRoot, frameworks[0] || '', 'Facades', 'System.Runtime.dll')
  await Promise.all([access(metadata), access(facade)])
  const nativeResult = spawnSync(
    compiler,
    [
      '/nologo',
      '/utf8output',
      '/target:winexe',
      '/optimize+',
      '/reference:System.Windows.Forms.dll',
      '/reference:System.Drawing.dll',
      '/reference:System.Web.Extensions.dll',
      `/reference:${metadata}`,
      `/reference:${facade}`,
      `/reference:${join(compiler, '..', 'System.Runtime.WindowsRuntime.dll')}`,
      `/out:${join(output, 'orca-native-host.exe')}`,
      join(root, 'scripts', 'windows', 'OrcaNativeHost.cs'),
      join(root, 'scripts', 'windows', 'OrcaNotifications.cs')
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
