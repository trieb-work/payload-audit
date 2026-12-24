import type { Config, Plugin } from 'payload'

import type { AuditLogPluginConfig } from './types.js'

import { buildAuditLogsCollection } from './collections/auditLogs.js'
import { createAuditAfterChangeHook } from './hooks/afterChangeHook.js'
import { createAuditAfterDeleteHook } from './hooks/afterDeleteHook.js'
import {
  createAuditAfterErrorHook,
  createAuditAfterForgotPasswordHook,
  createAuditAfterLoginHook,
  createAuditAfterLogoutHook,
  createAuditAfterRefreshHook,
  createAuditBeforeOperationHook,
} from './hooks/authEventHooks.js'
import { createPruneAuditLogsTask } from './tasks/pruneAuditLogs.js'
import { AUDIT_LOG_CUSTOM_KEY, DEFAULT_AUDIT_COLLECTION_SLUG } from './types.js'
import { resolveAuthEventsConfig } from './utils/resolveAuthEvents.js'

/**
 * Payload's internal collections. These are never audited: they are framework
 * bookkeeping (jobs, locks, preferences, migrations, key-value) and auditing
 * them would create noise and, in the case of `payload-jobs`, feedback from the
 * prune task itself.
 */
const PAYLOAD_INTERNAL_COLLECTIONS = [
  'payload-jobs',
  'payload-locked-documents',
  'payload-preferences',
  'payload-migrations',
  'payload-kv',
]

/**
 * Payload CMS audit logging plugin.
 *
 * Attaches `afterChange` and `afterDelete` hooks to every collection (except
 * those opted out via `disabledCollections` and the audit collection itself),
 * and registers an immutable `audit-logs` collection that records the trail.
 *
 * @example
 * ```ts
 * plugins: [
 *   auditLogPlugin({
 *     disabledCollections: ['sessions'],
 *     access: { read: ({ req }) => req.user?.role === 'admin' },
 *   }),
 * ]
 * ```
 */
export const auditLogPlugin =
  (pluginConfig: AuditLogPluginConfig = {}): Plugin =>
  (config: Config): Config => {
    if (pluginConfig.enabled === false) {
      return config
    }

    const auditCollectionSlug = pluginConfig.collectionSlug ?? DEFAULT_AUDIT_COLLECTION_SLUG

    // Never audit the audit collection itself (would recurse), Payload's
    // internal collections, or any explicitly disabled collections.
    const disabled = new Set(pluginConfig.disabledCollections ?? [])
    disabled.add(auditCollectionSlug)
    for (const slug of PAYLOAD_INTERNAL_COLLECTIONS) {
      disabled.add(slug)
    }

    const collections = config.collections ?? []

    // Auth-enabled collections shape the `actor` relationship on the trail.
    const authCollectionSlugs = collections
      .filter((collection) => Boolean(collection.auth))
      .map((collection) => collection.slug)

    // Resolve multi-tenant settings (disabled unless explicitly enabled or
    // auto-detected).
    const mt = pluginConfig.multiTenant
    const tenantFieldName = mt?.tenantFieldName ?? 'tenant'
    const tenantsCollectionSlug = mt?.tenantsCollectionSlug ?? 'tenants'

    let multiTenantEnabled = mt?.enabled ?? false
    if (mt?.autoDetect && !multiTenantEnabled) {
      for (const collection of collections) {
        if (disabled.has(collection.slug)) {
          continue
        }
        const hasTenantField = collection.fields?.some(
          (field) =>
            'name' in field && typeof field.name === 'string' && field.name === tenantFieldName,
        )
        if (hasTenantField) {
          multiTenantEnabled = true
          break
        }
      }
    }

    const multiTenant =
      multiTenantEnabled ?
        {
          tenantFieldName,
          tenantsCollectionSlug,
        }
      : undefined

    // Resolve forensic capture flags. `authStrategy` and `requestMethod`
    // default to `true` (safe, no sensitive data); `requestPath` and
    // `tokenFingerprint` default to `false` (opt-in due to sensitivity).
    const f = pluginConfig.forensics
    const forensics = {
      authStrategy: f?.authStrategy ?? true,
      requestMethod: f?.requestMethod ?? true,
      requestPath: f?.requestPath ?? false,
      tokenFingerprint: f?.tokenFingerprint ?? false,
    }

    // Resolve delegation defaults. Enabled by default in enterprise setups so
    // delegation events are never missed; existing consumers can opt out.
    const delegation = {
      enabled: pluginConfig.delegation?.enabled ?? true,
      maxChainDepth: pluginConfig.delegation?.maxChainDepth ?? 10,
    }

    const authEvents = resolveAuthEventsConfig(pluginConfig.authEvents)

    for (const collection of collections) {
      if (disabled.has(collection.slug)) {
        continue
      }

      const useAsTitle =
        typeof collection.admin?.useAsTitle === 'string' ? collection.admin.useAsTitle : undefined

      const hookOptions = {
        auditCollectionSlug,
        authCollectionSlugs,
        collectionSlug: collection.slug,
        delegation,
        forensics,
        isUpload: Boolean(collection.upload),
        onWriteError: pluginConfig.onWriteError,
        tenantFieldName: multiTenant?.tenantFieldName,
        useAsTitle,
      }

      collection.hooks ??= {}
      collection.hooks.afterChange = [
        ...(collection.hooks.afterChange ?? []),
        createAuditAfterChangeHook(hookOptions),
      ]
      collection.hooks.afterDelete = [
        ...(collection.hooks.afterDelete ?? []),
        createAuditAfterDeleteHook(hookOptions),
      ]

      if (authEvents.enabled && collection.auth) {
        collection.hooks.beforeOperation = [
          ...(collection.hooks.beforeOperation ?? []),
          createAuditBeforeOperationHook(),
        ]
        collection.hooks.afterLogin = [
          ...(collection.hooks.afterLogin ?? []),
          createAuditAfterLoginHook(),
        ]
        collection.hooks.afterLogout = [
          ...(collection.hooks.afterLogout ?? []),
          createAuditAfterLogoutHook(),
        ]
        collection.hooks.afterError = [
          ...(collection.hooks.afterError ?? []),
          createAuditAfterErrorHook(),
        ]
        if (authEvents.events.refresh) {
          collection.hooks.afterRefresh = [
            ...(collection.hooks.afterRefresh ?? []),
            createAuditAfterRefreshHook(),
          ]
        }
        if (authEvents.events.forgotPassword) {
          collection.hooks.afterForgotPassword = [
            ...(collection.hooks.afterForgotPassword ?? []),
            createAuditAfterForgotPasswordHook(),
          ]
        }
      }
    }

    if (authEvents.enabled) {
      config.hooks ??= {}
      config.hooks.afterError = [...(config.hooks.afterError ?? []), createAuditAfterErrorHook()]
    }

    config.custom = {
      ...(config.custom ?? {}),
      [AUDIT_LOG_CUSTOM_KEY]: {
        auditCollectionSlug,
        authCollectionSlugs,
        authEvents,
        delegation,
        forensics,
        onWriteError: pluginConfig.onWriteError,
      },
    }

    config.collections = [
      ...collections,
      buildAuditLogsCollection({
        slug: auditCollectionSlug,
        access: pluginConfig.access,
        authCollectionSlugs,
        authEvents,
        delegation,
        extraActions: pluginConfig.extraActions,
        forensics,
        multiTenant,
      }),
    ]

    // Register the retention/prune task only when a limit is configured. The
    // task is appended to any existing jobs the host app already defines.
    const retention = pluginConfig.retention
    if (retention && (retention.maxAge != null || retention.maxEntries != null)) {
      const pruneTask = createPruneAuditLogsTask({
        auditCollectionSlug,
        cron: retention.cron,
        disableSchedule: retention.disableSchedule,
        maxAge: retention.maxAge,
        maxEntries: retention.maxEntries,
        queue: retention.queue,
      })

      config.jobs ??= {}
      config.jobs.tasks = [...(config.jobs.tasks ?? []), pruneTask]
    }

    return config
  }
