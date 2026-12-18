import type {
  PluginsApi,
  PluginHostInstallResult
} from '../../../../preload/api/plugins/plugin-host-api'
import type { PluginHostListEntry } from '../../../../shared/plugins/plugin-list-entry'
import { z } from 'zod'
import { translate } from '@/i18n/i18n'
import type { PluginChangeEvent } from '../../../../shared/plugins/events/plugin-change-event'
import { callRuntimeEnvelope, callRuntimeResult } from '../runtime/client/web-runtime-calls'
import { requestVSCodeHost } from './host-bridge'
import {
  assertActiveEnvironment,
  requireActiveEnvironment
} from '../runtime/client/web-runtime-session'

const pluginApprovalSchema = z.object({
  approvalFingerprint: z.string(),
  name: z.string(),
  version: z.string(),
  contentIdentity: z.string(),
  why: z.string(),
  grants: z.object({
    executionDescription: z.string(),
    capabilities: z.array(z.object({ description: z.string() })),
    contributions: z.array(z.object({ kind: z.string(), name: z.string() })).optional()
  })
})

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
    const parsed = pluginApprovalSchema.safeParse(response.error.data)
    if (!parsed.success) {
      throw new Error('后端未返回有效插件授权信息。')
    }
    const approval = parsed.data
    const detail = [
      approval.why,
      approval.grants.executionDescription,
      ...approval.grants.capabilities.map((entry) => entry.description),
      ...(approval.grants.contributions ?? []).map((entry) => `${entry.kind}: ${entry.name}`),
      translate('vscode.pluginVersion', 'Version: {{version}}', { version: approval.version }),
      translate('vscode.pluginContent', 'Content: {{identity}}', {
        identity: approval.contentIdentity
      })
    ].join('\n')
    const approved = await requestVSCodeHost<boolean>('confirmPluginApproval', {
      fingerprint: approval.approvalFingerprint,
      message: translate('vscode.pluginApproval', 'Allow {{name}} {{version}} to run in Orca?', {
        name: approval.name,
        version: approval.version
      }),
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
