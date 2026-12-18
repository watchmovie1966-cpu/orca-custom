import { resolve } from 'node:path'
import { mergeConfig } from 'vite'
import webConfig from './vite.web.config'
import { vscodeWorkers } from '../src/packages/vscode-extension/scripts/vscode-workers.mjs'

export default mergeConfig(webConfig, {
  cacheDir: resolve('.cache/vite/vscode'),
  plugins: [vscodeWorkers()],
  experimental: {
    renderBuiltUrl(filename, { hostType }) {
      return hostType === 'js'
        ? {
            runtime: `new URL(${JSON.stringify(filename)}, globalThis.__ORCA_VSCODE_ASSET_BASE__ || new URL('../', import.meta.url)).href`
          }
        : { relative: true }
    }
  },
  worker: {
    format: 'es',
    rollupOptions: { output: { codeSplitting: false } }
  },
  build: {
    outDir: resolve('src/packages/vscode-extension', 'dist', 'web'),
    rollupOptions: { input: resolve('src/renderer/vscode-index.html') }
  }
})
