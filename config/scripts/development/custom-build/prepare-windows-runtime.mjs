import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs'

const repo = resolve(import.meta.dirname, '../../../..')
const require = createRequire(join(repo, 'package.json'))
const asar = require('@electron/asar')
const pickle = createRequire(require.resolve('@electron/asar'))('chromium-pickle-js')
const fuses = require('@electron/fuses')
const installed =
  process.env.ORCA_INSTALLED_APP_DIR || join(homedir(), 'AppData/Local/Programs/orca')
assert.equal(process.platform, 'win32', 'Windows runtime packaging requires Windows')
const installedResources = join(installed, 'resources')
const originalArchive = join(installedResources, 'app.asar')
const originalPackage = JSON.parse(asar.extractFile(originalArchive, 'package.json'))
const originalIdentity = JSON.parse(
  readFileSync(join(installedResources, 'app.asar.unpacked/out/package.json'), 'utf8')
)
const sourcePackage = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'))
const baselineCommit = '9e391d93703592dabfb638e4a057bd48c2c52d3e'
assert.equal(
  originalPackage.version,
  sourcePackage.version,
  'Installed runtime and source versions must match'
)
assert.equal(
  originalIdentity.commit,
  baselineCommit,
  'Installed runtime must match the inspected source revision'
)
assert(existsSync(join(repo, 'out/renderer/index.html')), 'Build the desktop renderer first')

const wire = await fuses.getCurrentFuseWire(join(installed, 'Orca.exe'))
assert.notEqual(
  wire[fuses.FuseV1Options.EnableEmbeddedAsarIntegrityValidation],
  49,
  'This runtime requires an embedded ASAR integrity update; preserve its validation policy'
)

const app = join(repo, 'dist/custom-windows/Orca-custom-win-x64')
function cleanGenerated(path, allowedRoot) {
  const target = resolve(path)
  const allowed = resolve(allowedRoot)
  assert(target.startsWith(allowed + sep), `Refusing to remove an out-of-scope path: ${target}`)
  if (existsSync(target)) {
    console.log(`Replacing generated output: ${target}`)
    rmSync(target, { recursive: true, force: true })
  }
  mkdirSync(target, { recursive: true })
}

if (!existsSync(join(app, 'Orca.exe'))) {
  cleanGenerated(app, join(repo, 'dist/custom-windows'))
  console.log(`Copying verified ${originalPackage.version} runtime to ${app}`)
  cpSync(installed, app, {
    recursive: true,
    filter: (path) => !/^Uninstall .*\.exe$/i.test(path.slice(path.lastIndexOf(sep) + 1))
  })
}
const customization = {
  name: 'three-column-sidebar-layout',
  sourceCommit: baselineCommit,
  builtAt: new Date().toISOString(),
  runtimeSource: 'matching-installed-1.4.312',
  platforms: ['web', 'win32']
}
const destinationResources = join(app, 'resources')
const copiedRenderer = join(destinationResources, 'app.asar.unpacked/out/renderer')
cleanGenerated(copiedRenderer, app)
cpSync(join(repo, 'out/renderer'), copiedRenderer, { recursive: true })
const archiveBytes = readFileSync(originalArchive)
const originalHeader = JSON.parse(
  archiveBytes.subarray(16, 16 + archiveBytes.readUInt32LE(12)).toString()
)
function rendererTree(directory) {
  const files = {}
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      files[entry.name] = rendererTree(path)
    } else {
      const bytes = readFileSync(path)
      const blockSize = 4 * 1024 * 1024
      const blocks = []
      for (let start = 0; start < bytes.length; start += blockSize) {
        blocks.push(
          createHash('sha256')
            .update(bytes.subarray(start, start + blockSize))
            .digest('hex')
        )
      }
      files[entry.name] = {
        size: bytes.length,
        unpacked: true,
        integrity: {
          algorithm: 'SHA256',
          hash: createHash('sha256').update(bytes).digest('hex'),
          blockSize,
          blocks
        }
      }
    }
  }
  return { files }
}
originalHeader.files.out.files.renderer = rendererTree(copiedRenderer)
const headerPickle = pickle.createEmpty()
headerPickle.writeString(JSON.stringify(originalHeader))
const headerBytes = headerPickle.toBuffer()
const sizePickle = pickle.createEmpty()
sizePickle.writeUInt32(headerBytes.length)
console.log('Updating renderer metadata while preserving the original packed runtime bytes')
writeFileSync(
  join(destinationResources, 'app.asar'),
  Buffer.concat([
    sizePickle.toBuffer(),
    headerBytes,
    archiveBytes.subarray(8 + archiveBytes.readUInt32LE(4))
  ])
)
asar.uncacheAll()

const { verifyPackagedMainChunks } = require(
  join(
    repo,
    'config/scripts/desktop-distribution/runtime-verification/verify-packaged-main-chunks.cjs'
  )
)
const { verifyPackagedDaemonEntryBoots } = require(
  join(
    repo,
    'config/scripts/desktop-distribution/runtime-verification/verify-packaged-daemon-entry.cjs'
  )
)
const { verifyPackagedRustTerminalHostBoots } = require(
  join(
    repo,
    'config/scripts/desktop-distribution/runtime-verification/verify-packaged-rust-terminal-host.cjs'
  )
)
const { verifyPackagedWindowsNodePty } = require(
  join(
    repo,
    'config/scripts/desktop-distribution/runtime-verification/verify-packaged-node-pty-job-ownership.cjs'
  )
)
verifyPackagedMainChunks(destinationResources)
verifyPackagedDaemonEntryBoots(destinationResources)
verifyPackagedRustTerminalHostBoots(destinationResources, {
  platform: 'win32',
  arch: 'x64',
  required: true
})
verifyPackagedWindowsNodePty(destinationResources, 'x64')
assert.equal(
  createHash('sha256')
    .update(readFileSync(join(app, 'Orca.exe')))
    .digest('hex'),
  createHash('sha256')
    .update(readFileSync(join(installed, 'Orca.exe')))
    .digest('hex'),
  'The verified runtime executable must remain unchanged'
)
const buildInfo = {
  ...customization,
  version: sourcePackage.version,
  applicationDirectory: relative(repo, app),
  runtimeChecks: 'passed',
  installer: 'pending'
}
writeFileSync(
  join(repo, 'dist/custom-windows/build-info.json'),
  `${JSON.stringify(buildInfo, null, 2)}\n`
)
console.log(`Prepared desktop application: ${app}`)
