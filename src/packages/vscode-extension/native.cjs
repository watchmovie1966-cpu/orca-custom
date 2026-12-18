const fs = require('node:fs/promises')
const path = require('node:path')
const { parseLocalPath, assertLocalOwner } = require('./security.cjs')

const SYSTEM_DOCUMENT_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.bmp',
  '.ico',
  '.mp3',
  '.mp4',
  '.wav',
  '.m4a',
  '.mov',
  '.webm',
  '.ogg',
  '.flac',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.odt',
  '.ods',
  '.odp',
  '.rtf'
])

async function existingPath(value) {
  const requested = parseLocalPath(value)
  const resolved = parseLocalPath(await fs.realpath(requested))
  return { path: requested, resolved, stat: await fs.stat(resolved) }
}

async function describeResource(value, workspaceFolders = []) {
  const resource = await existingPath(value)
  if (!resource.stat.isDirectory() && !resource.stat.isFile()) {
    throw new Error('仅支持普通文件或文件夹。')
  }
  let root = resource.stat.isDirectory() ? resource.path : path.dirname(resource.path)
  for (const folder of [...workspaceFolders].sort((a, b) => b.length - a.length)) {
    const relative = path.relative(folder, root)
    if (
      relative === '' ||
      (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative))
    ) {
      root = folder
      break
    }
  }
  let workspacePath = root
  let isGit = false
  for (let candidate = root; ; candidate = path.dirname(candidate)) {
    try {
      await fs.stat(path.join(candidate, '.git'))
      workspacePath = candidate
      isGit = true
      break
    } catch {}
    if (path.dirname(candidate) === candidate) {
      break
    }
  }
  return { path: resource.path, isDirectory: resource.stat.isDirectory(), workspacePath, isGit }
}

function nativeFailure(error) {
  return {
    ok: false,
    reason:
      error.code === 'REMOTE_PATH'
        ? 'remote-runtime-unsupported'
        : error.code === 'ENOENT' || error.code === 'ENOTDIR'
          ? 'not-found'
          : 'launch-failed'
  }
}

async function handleNativeRequest(vscode, method, value, environmentId) {
  if (method === 'pickFiles') {
    const filters =
      value?.kind === 'image'
        ? { 图片: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'] }
        : value?.kind === 'audio'
          ? { 音频: ['mp3', 'wav', 'm4a', 'ogg', 'flac'] }
          : undefined
    const selected = await vscode.window.showOpenDialog({
      title: 'Orca · 选择文件',
      canSelectFiles: true,
      canSelectFolders: false,
      canSelectMany: value?.multiple === true,
      filters
    })
    let total = 0
    return Promise.all(
      (selected || [])
        .filter((uri) => uri.scheme === 'file')
        .map(async (uri) => {
          const file = await existingPath(uri.fsPath)
          if (
            !file.stat.isFile() ||
            file.stat.size > 24 * 1024 * 1024 ||
            (total += file.stat.size) > 48 * 1024 * 1024
          ) {
            throw new Error('所选文件过大，请分批添加。')
          }
          return {
            path: file.path,
            name: path.basename(file.path),
            dataBase64: (await fs.readFile(file.path)).toString('base64')
          }
        })
    )
  }
  if (method === 'pickDirectory') {
    const selected = await vscode.window.showOpenDialog({
      title: 'Orca · 选择文件夹',
      openLabel: '选择文件夹',
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: value?.multiple === true,
      defaultUri: value?.defaultPath
        ? vscode.Uri.file(parseLocalPath(value.defaultPath))
        : undefined
    })
    return (selected ?? []).filter((uri) => uri.scheme === 'file').map((uri) => uri.fsPath)
  }
  if (!value || typeof value !== 'object') {
    throw new Error('本机文件操作参数无效。')
  }
  assertLocalOwner(value.ownerHostId, environmentId)
  if (method === 'prepareDroppedPaths') {
    if (
      !Array.isArray(value.paths) ||
      value.paths.length > 256 ||
      Buffer.byteLength(JSON.stringify(value.paths)) > 256 * 1024
    ) {
      throw new Error('拖入的文件过多或路径过长。')
    }
    const paths = []
    for (const target of value.paths) {
      const file = await existingPath(target)
      paths.push(file.path)
    }
    return { paths, failures: [] }
  }
  if (method === 'pathExists') {
    try {
      await existingPath(value.path)
      return true
    } catch {
      return false
    }
  }
  try {
    const resource = await existingPath(value.path)
    const uri = vscode.Uri.file(resource.path)
    switch (method) {
      case 'revealPath':
        await vscode.commands.executeCommand('revealFileInOS', uri)
        return { ok: true }
      case 'openInEditor': {
        if (value.editorId !== 'vscode') {
          throw new Error('此扩展目前支持在 VS Code 中打开；其他编辑器请从系统资源管理器打开。')
        }
        await (resource.stat.isDirectory()
          ? vscode.commands.executeCommand('vscode.openFolder', uri, { forceNewWindow: true })
          : vscode.commands.executeCommand('vscode.open', uri, { preview: false }))
        return { ok: true }
      }
      case 'openPath':
        if (
          resource.stat.isDirectory() ||
          SYSTEM_DOCUMENT_EXTENSIONS.has(path.extname(resource.resolved).toLowerCase())
        ) {
          if (!(await vscode.env.openExternal(uri))) {
            throw new Error('系统无法打开此文件。')
          }
        } else {
          await vscode.commands.executeCommand('vscode.open', uri, {
            preview: false,
            ...(Number.isSafeInteger(value.location?.line) && value.location.line > 0
              ? {
                  selection: new vscode.Range(
                    value.location.line - 1,
                    Math.max(0, (value.location.column || 1) - 1),
                    value.location.line - 1,
                    Math.max(0, (value.location.column || 1) - 1)
                  )
                }
              : {})
          })
        }
        return { ok: true }
      default:
        throw new Error('不支持的本机文件操作。')
    }
  } catch (error) {
    if (method === 'openInEditor' && !error.code) {
      throw error
    }
    return nativeFailure(error)
  }
}

module.exports = { describeResource, handleNativeRequest }
