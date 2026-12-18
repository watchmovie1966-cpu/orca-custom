import { readFile, stat } from 'node:fs/promises'

const root = new URL('../dist/web/', import.meta.url)
const html = await readFile(new URL('vscode-index.html', root), 'utf8')
const scripts = [...html.matchAll(/src="\.\/([^"<>]+\.js)"/g)]
if (!scripts.length) {
  throw new Error('Build the Orca VS Code renderer before packaging.')
}
for (const [, resource] of scripts) {
  await stat(new URL(resource, root))
}
if (process.platform === 'win32') {
  await stat(new URL('../dist/windows/orca-workbench-open.exe', import.meta.url))
  await stat(new URL('../dist/windows/orca-native-host.exe', import.meta.url))
}
await stat(new URL('../dist/host-services.cjs', import.meta.url))
await stat(new URL('../dist/process-host.cjs', import.meta.url))
