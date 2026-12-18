import type { ShellApi } from '../../../../preload/api/terminal/shell-api'
import type { ShellOpenLocalPathResult } from '../../../../shared/shell/opening/shell-open-types'
import { requestVSCodeHost } from './host-bridge'
import { translate } from '@/i18n/i18n'
import { holdBrowserAttachmentFiles } from '@/lib/files/drop/browser-attachment-files'
import { IMAGE_FILE_MIME_TYPES } from '../../../../shared/file-preview/image-mime-types'
import { MEDIA_FILE_MIME_TYPES } from '../../../../shared/file-preview/media-mime-types'

type PickedFile = { path: string; name: string; dataBase64: string }

async function pickFiles(kind?: 'image' | 'audio', multiple = false): Promise<PickedFile[]> {
  return requestVSCodeHost('pickFiles', { kind, multiple })
}

async function pickAttachments(multiple: boolean): Promise<string[]> {
  const picked = await pickFiles(undefined, multiple)
  return holdBrowserAttachmentFiles(
    picked.map(
      (entry) =>
        new File(
          [Uint8Array.from(atob(entry.dataBase64), (character) => character.charCodeAt(0))],
          entry.name,
          {
            type:
              IMAGE_FILE_MIME_TYPES[entry.name.slice(entry.name.lastIndexOf('.')).toLowerCase()] ||
              MEDIA_FILE_MIME_TYPES[entry.name.slice(entry.name.lastIndexOf('.')).toLowerCase()] ||
              ''
          }
        )
    )
  )
}

export async function pickVSCodeDirectories(
  defaultPath?: string,
  multiple = false
): Promise<string[]> {
  return requestVSCodeHost<string[]>('pickDirectory', { defaultPath, multiple })
}

async function openNativePath(
  ...[path, ownerHostId, location]: Parameters<ShellApi['openFilePath']>
): Promise<ShellOpenLocalPathResult> {
  return requestVSCodeHost('openPath', { path, ownerHostId, location })
}

export function createVSCodeShellApi(): Partial<ShellApi> {
  return {
    openPath: async (path, ownerHostId) => {
      const result = await openNativePath(path, ownerHostId)
      if (!result.ok) {
        throw new Error('无法在本机打开此文件。')
      }
    },
    openInFileManager: (path, ownerHostId) =>
      requestVSCodeHost('revealPath', { path, ownerHostId }),
    openInExternalEditor: async (request) => {
      const { useAppStore } = await import('@/store')
      const application = useAppStore
        .getState()
        .settings?.openInApplications?.find((entry) => entry.id === request.openInApplicationId)
      const editorId =
        request.builtInEditorId ?? (application?.command === 'code' ? 'vscode' : undefined)
      return requestVSCodeHost('openInEditor', { ...request, editorId })
    },
    openFilePath: async (path, ownerHostId, location) =>
      (await openNativePath(path, ownerHostId, location)).ok,
    openFileUri: async (uri, ownerHostId) => {
      const parsed = new URL(uri)
      if (parsed.protocol !== 'file:') {
        return 'failed'
      }
      const decoded = decodeURIComponent(parsed.pathname)
      const path = parsed.hostname
        ? `//${parsed.hostname}${decoded}`
        : /^\/[a-z]:\//i.test(decoded)
          ? decoded.slice(1)
          : decoded
      return (await openNativePath(path, ownerHostId)).ok ? 'opened' : 'failed'
    },
    pathExists: (path) => requestVSCodeHost('pathExists', { path, ownerHostId: 'local' }),
    pathsExist: (paths) =>
      Promise.all(
        paths.map((path) =>
          requestVSCodeHost<boolean>('pathExists', { path, ownerHostId: 'local' })
        )
      ),
    pickAttachments: () => pickAttachments(true),
    pickAttachment: async () => (await pickAttachments(false))[0] ?? null,
    pickImage: async () => (await pickFiles('image'))[0]?.path ?? null,
    pickAudio: async () => (await pickFiles('audio'))[0]?.path ?? null,
    pickRepoIconImage: async () => {
      const file = (await pickFiles('image'))[0]
      if (!file) {
        return null
      }
      if (!file.name.toLowerCase().endsWith('.png')) {
        return {
          ok: false,
          errorCode: 'notPng',
          error: translate('vscode.repoIconPng', 'Repo icons must be PNG files.')
        }
      }
      if (file.dataBase64.length > Math.ceil((256 * 1024) / 3) * 4) {
        return {
          ok: false,
          errorCode: 'tooLarge',
          error: translate('vscode.repoIconSize', 'Repo icon image must be 256KB or smaller.')
        }
      }
      return { dataUrl: `data:image/png;base64,${file.dataBase64}`, fileName: file.name }
    },
    pickDirectory: async ({ defaultPath }) => (await pickVSCodeDirectories(defaultPath))[0] ?? null
  }
}
