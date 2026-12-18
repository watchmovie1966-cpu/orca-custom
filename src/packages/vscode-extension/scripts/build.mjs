import { spawnNativeProcessSync as spawnSync } from '@orca/process-host/native-process-spawn'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { appendBuildOldSpaceOption } from '../../../../config/scripts/tool-invocation/node-old-space-limit.mjs'
import { withRolldownThreadLimit } from '../../../../config/scripts/tool-invocation/rolldown-thread-limit.mjs'
import { buildWindowsLauncher } from './windows-launcher.mjs'
import { buildHostServices } from './host-services.mjs'

const root = fileURLToPath(new URL('../../../../', import.meta.url))
await buildWindowsLauncher()
await buildHostServices()
const result = spawnSync(
  process.execPath,
  [
    resolve(root, 'node_modules/vite/bin/vite.js'),
    'build',
    '--config',
    'config/vite.vscode.config.ts'
  ],
  {
    cwd: root,
    stdio: 'inherit',
    windowsHide: true,
    env: {
      ...withRolldownThreadLimit(process.env),
      ORCA_BACKGROUND_LAUNCH: '1',
      NODE_OPTIONS: appendBuildOldSpaceOption(process.env.NODE_OPTIONS),
      VITE_CONFIG_NATIVE_IGNORE_WARNING: 'true'
    }
  }
)
if (result.error) {
  throw result.error
}
process.exitCode = result.status ?? 1
