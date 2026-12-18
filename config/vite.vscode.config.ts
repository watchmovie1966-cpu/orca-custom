import { resolve } from 'node:path'
import { mergeConfig } from 'vite'
import webConfig from './vite.web.config'

export default mergeConfig(webConfig, {
  cacheDir: resolve('.cache/vite/vscode'),
  build: {
    outDir: resolve('src/packages/vscode-extension/dist/web'),
    rollupOptions: { input: resolve('src/renderer/vscode-index.html') }
  }
})
