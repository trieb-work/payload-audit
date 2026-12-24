export { buildAuditLogsCollection } from './collections/auditLogs.js'
export type { BuildAuditLogsCollectionArgs } from './collections/auditLogs.js'

export { createAuditAfterChangeHook } from './hooks/afterChangeHook.js'
export { createAuditAfterDeleteHook } from './hooks/afterDeleteHook.js'
export {
  createAuditAfterErrorHook,
  createAuditAfterForgotPasswordHook,
  createAuditAfterLoginHook,
  createAuditAfterLogoutHook,
  createAuditAfterRefreshHook,
  createAuditBeforeOperationHook,
} from './hooks/authEventHooks.js'

export { auditLogPlugin } from './plugin.js'

export {
  createPruneAuditLogsTask,
  type CreatePruneAuditLogsTaskArgs,
  PRUNE_AUDIT_LOGS_TASK_SLUG,
  pruneAuditLogs,
  type PruneAuditLogsArgs,
  type PruneAuditLogsResult,
} from './tasks/pruneAuditLogs.js'

export {
  AUDIT_LOG_CUSTOM_KEY,
  type AuditAccessConfig,
  type AuditAction,
  type AuditAuthCaptureIdentifier,
  type AuditAuthEvent,
  type AuditAuthEventsConfig,
  type AuditDelegationChainEntry,
  type AuditDelegationConfig,
  type AuditDelegationUser,
  type AuditExtraAction,
  type AuditHookOptions,
  type AuditLogCustomConfig,
  type AuditLogPluginConfig,
  type AuditMultiTenantConfig,
  type AuditRequestContext,
  type AuditRetentionConfig,
  type AuditWriteErrorContext,
  type AuditWriteErrorHandler,
  DEFAULT_AUDIT_COLLECTION_SLUG,
  type RequestMeta,
  type ResolvedAuditAuthEventsConfig,
} from './types.js'

export { emitAuthEvent } from './utils/emitAuthEvent.js'
export type { EmitAuthEventArgs } from './utils/emitAuthEvent.js'
export { extractRequestMeta } from './utils/extractRequestMeta.js'
export { extractTenant, extractTenantName } from './utils/extractTenant.js'
export {
  AUTH_EVENT_TO_ACTION,
  BUILT_IN_AUTH_ACTION_OPTIONS,
  resolveAuthEventsConfig,
} from './utils/resolveAuthEvents.js'
export { resolveDelegation } from './utils/resolveDelegation.js'
export type { ResolvedDelegation } from './utils/resolveDelegation.js'
export { resolveDocTitle } from './utils/resolveDocTitle.js'
export { writeAuditLog } from './utils/writeAuditLog.js'
export type { WriteAuditLogArgs } from './utils/writeAuditLog.js'
