import { build } from 'rolldown'
import { fileURLToPath } from 'node:url'

export async function buildHostServices() {
  await build({
    input: fileURLToPath(new URL('../services/index.mjs', import.meta.url)),
    platform: 'node',
    external: [/^node:/],
    output: {
      file: fileURLToPath(new URL('../dist/host-services.cjs', import.meta.url)),
      format: 'cjs'
    }
  })
}
