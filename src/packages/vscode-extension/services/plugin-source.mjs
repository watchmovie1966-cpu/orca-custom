import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative, isAbsolute } from 'node:path'
import { isAllowedPluginGitUrl } from '../../../shared/plugins/installation/plugin-install-lockfile'
import { isSafePluginGitRef } from '../../../shared/plugins/installation/plugin-git-install-input'
import {
  pluginGitConfigArgs,
  pluginGitListRefsArgs,
  pluginGitRemoteHeadArgs
} from '../../../shared/plugins/installation/plugin-git-arguments'
import {
  compareAppVersions,
  isValidAppVersion
} from '../../../shared/app-lifecycle/identity/app-version'

const execute = promisify(execFile)

export async function resolvePluginSource(value) {
  if (
    !value ||
    typeof value.url !== 'string' ||
    typeof value.ref !== 'string' ||
    !isAllowedPluginGitUrl(value.url) ||
    (value.ref && !isSafePluginGitRef(value.ref))
  ) {
    throw new Error('插件 Git 地址或版本无效。')
  }
  if (/^[a-f\d]{40}$/i.test(value.ref)) {
    return { ok: true, url: value.url, ref: value.ref, commit: value.ref, kind: 'commit' }
  }
  const directory = await mkdtemp(join(tmpdir(), 'orca-vscode-plugin-ref-'))
  const run = async (args) =>
    (
      await execute('git', [...pluginGitConfigArgs(join(directory, 'no-hooks')), ...args], {
        cwd: directory,
        windowsHide: true,
        timeout: 30_000,
        maxBuffer: 4 * 1024 * 1024,
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0',
          GCM_INTERACTIVE: 'never',
          ORCA_BACKGROUND_LAUNCH: '1'
        }
      })
    ).stdout
  try {
    const output = await run(pluginGitListRefsArgs(value.url))
    const refs = new Map()
    const tags = []
    for (const line of output.split('\n')) {
      const [commit, ref] = line.trim().split(/\s+/)
      if (!commit || !ref || !/^[a-f\d]{40}$/.test(commit)) {
        continue
      }
      refs.set(ref, commit)
      if (
        ref.startsWith('refs/tags/') &&
        !ref.endsWith('^{}') &&
        isValidAppVersion(ref.slice(10))
      ) {
        tags.push(ref.slice(10))
      }
    }
    let ref = value.ref
    if (!ref) {
      const stable = tags.filter((tag) => !tag.replace(/\+.*$/, '').includes('-'))
      ref = (stable.length ? stable : tags).sort(compareAppVersions).at(-1) || ''
    }
    const tag = ref.startsWith('refs/tags/') ? ref.slice(10) : ref
    const commit =
      refs.get(`refs/tags/${tag}^{}`) ||
      refs.get(`refs/tags/${tag}`) ||
      refs.get(ref) ||
      refs.get(`refs/heads/${ref}`)
    if (commit) {
      return {
        ok: true,
        url: value.url,
        ref,
        commit,
        kind: refs.has(`refs/tags/${tag}`) ? (value.ref ? 'tag' : 'latest-tag') : 'branch'
      }
    }
    if (value.ref) {
      return { ok: false, reason: 'ref-not-found', ref: value.ref }
    }
    const head = await run(pluginGitRemoteHeadArgs(value.url))
    const match = head.match(/^([a-f\d]{40})\s+HEAD$/m)
    if (!match) {
      return { ok: false, reason: 'unreachable', error: '无法解析仓库默认分支。' }
    }
    return { ok: true, url: value.url, ref: 'HEAD', commit: match[1], kind: 'default-branch' }
  } catch {
    return {
      ok: false,
      reason: 'unreachable',
      error: '无法访问插件仓库，请检查 Git、代理和仓库权限。'
    }
  } finally {
    const child = relative(tmpdir(), directory)
    if (
      child.startsWith('orca-vscode-plugin-ref-') &&
      !child.includes('..') &&
      !isAbsolute(child)
    ) {
      await rm(directory, { recursive: true, force: true, maxRetries: 3 }).catch(() => {})
    }
  }
}
