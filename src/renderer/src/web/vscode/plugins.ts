import type {
  PluginsApi,
  PluginHostInstallResult
} from '../../../../preload/api/plugins/plugin-host-api'
import type { PluginHostListEntry } from '../../../../shared/plugins/plugin-list-entry'
import type { PluginApprovalRequest } from '../../../../shared/plugins/approval/plugin-cli-approval'
import type { PluginChangeEvent } from '../../../../shared/plugins/events/plugin-change-event'
import { callRuntimeEnvelope, callRuntimeResult } from '../runtime/client/web-runtime-calls'
import { requestVSCodeHost } from './host-bridge'
import {
  assertActiveEnvironment,
  requireActiveEnvironment
} from '../runtime/client/web-runtime-session'

async function pluginCall<T>(
  method: string,
  params?: Record<string, unknown>,
  allowApproval = false,
  environmentId = requireActiveEnvironment().id
): Promise<T> {
  assertActiveEnvironment(environmentId)
  const response = await callRuntimeEnvelope<T>(method, params, 120_000)
  assertActiveEnvironment(environmentId)
  if (response.ok) {
    return response.result
  }
  if (allowApproval && ['approval_required', 'approval_stale'].includes(response.error.code)) {
    const approval = response.error.data as PluginApprovalRequest | undefined
    if (
      !approval ||
      typeof approval.approvalFingerprint !== 'string' ||
      typeof approval.name !== 'string' ||
      !approval.grants
    ) {
      throw new Error('后端未返回有效插件授权信息。')
    }
    const detail = [
      approval.why,
      approval.grants.executionDescription,
      ...approval.grants.capabilities.map((entry) => entry.description),
      ...(approval.grants.contributions ?? []).map((entry) => `${entry.kind}: ${entry.name}`),
      `版本：${approval.version}`,
      `内容：${approval.contentIdentity}`
    ].join('\n')
    const approved = await requestVSCodeHost<boolean>('confirmPluginApproval', {
      fingerprint: approval.approvalFingerprint,
      message: `允许 ${approval.name} ${approval.version} 在 Orca 中运行？`,
      detail
    })
    if (!approved) {
      throw new Error('已取消插件授权。')
    }
    assertActiveEnvironment(environmentId)
    return pluginCall<T>(
      method,
      { ...params, approvalFingerprint: approval.approvalFingerprint },
      false,
      environmentId
    )
  }
  throw new Error(response.error.message)
}

export function createVSCodePluginsApi(): Partial<PluginsApi> {
  const listeners = new Set<(event: PluginChangeEvent) => void>()
  const list = () => callRuntimeResult<PluginHostListEntry[]>('plugins.list')
  const changed = () => {
    for (const listener of listeners) {
      listener({ contentPacksChanged: true })
    }
  }
  async function mutation<T>(
    method: string,
    params?: Record<string, unknown>,
    approval = false
  ): Promise<T> {
    const result = await pluginCall<T>(method, params, approval)
    changed()
    return result
  }
  return {
    list,
    resolveGitSource: (args) => requestVSCodeHost('resolvePluginGitSource', args),
    setEnabled: (args) => mutation('plugins.setEnabled', args, args.enabled),
    consent: (args) => mutation('plugins.consent', args, args.decision === 'approve'),
    refresh: () => mutation('plugins.refresh'),
    remove: async (args) => {
      await mutation('plugins.uninstall', args)
      return list()
    },
    getLogs: async (args) =>
      (
        await pluginCall<{ lines: Awaited<ReturnType<PluginsApi['getLogs']>> }>(
          'plugins.getLogs',
          args
        )
      ).lines,
    invokeCommand: (args) => pluginCall('plugins.invokeCommand', args),
    readPanelEntry: (args) => pluginCall('plugins.readPanelEntry', args),
    panelAction: async (args) =>
      (
        await pluginCall<{ outcome: Awaited<ReturnType<PluginsApi['panelAction']>> }>(
          'plugins.panelAction',
          args
        )
      ).outcome,
    install: async (source): Promise<PluginHostInstallResult> => {
      try {
        const rpcSource =
          source.kind === 'local-path'
            ? source
            : { kind: 'git', input: `${source.url}#${source.expectedCommit || source.ref}` }
        const result = await mutation<{
          pluginKey: string
          version: string
          contentHash: string
          resolvedCommit: string | null
          plugin: PluginHostListEntry | null
        }>('plugins.install', { source: rpcSource }, true)
        return {
          ok: true,
          pluginKey: result.pluginKey,
          version: result.version,
          contentHash: result.contentHash,
          resolvedCommit: result.resolvedCommit,
          consentFingerprint: result.plugin?.consentFingerprint || '',
          needsReview: result.plugin?.needsReconsent ?? false
        }
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : '插件安装失败。' }
      }
    },
    onChanged: (callback) => {
      listeners.add(callback)
      return () => listeners.delete(callback)
    },
    getAutoUpdateState: async () => ({ updated: {}, needsReview: {} }),
    takeUpdateReviewNotices: async () => [],
    getInstallCounts: async () => ({}),
    listMarketplaces: async () => [],
    listMarketplacePlugins: async () => [],
    listLanguagePacks: async () => [],
    listThemes: async () => [],
    listTerminalThemes: async () => [],
    listIconThemes: async () => [],
    listSyntaxes: async () => []
  }
}
