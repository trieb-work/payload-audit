import type { CollectionAfterDeleteHook } from 'payload'

import type { AuditAction, AuditHookOptions } from '../types.js'

import { extractTenant, extractTenantName } from '../utils/extractTenant.js'
import { resolveDocTitle } from '../utils/resolveDocTitle.js'
import { shouldSkipDocumentAudit } from '../utils/shouldSkipDocumentAudit.js'
import { writeAuditLog } from '../utils/writeAuditLog.js'

/**
 * Builds an `afterDelete` hook that records a delete audit entry.
 *
 * On upload-enabled collections the action is recorded as `file_delete`, since
 * deleting the document removes the underlying stored file.
 *
 * Failures are logged but never thrown. See `shouldSkipDocumentAudit` for the
 * context flags that suppress logging. An optional `onWriteError` callback
 * additionally surfaces the failure (e.g. to error tracking) and is guarded so
 * it cannot break the operation.
 */
export function createAuditAfterDeleteHook(options: AuditHookOptions): CollectionAfterDeleteHook {
  const {
    auditCollectionSlug,
    authCollectionSlugs,
    collectionSlug,
    delegation,
    forensics,
    isUpload,
    onWriteError,
    tenantFieldName,
    useAsTitle,
  } = options

  return async ({ id, context, doc, req }) => {
    if (shouldSkipDocumentAudit(context, collectionSlug, authCollectionSlugs)) {
      return doc
    }

    const action: AuditAction = isUpload ? 'file_delete' : 'delete'

    try {
      await writeAuditLog({
        action,
        auditCollectionSlug,
        authCollectionSlugs,
        collection: collectionSlug,
        delegation,
        docId: String(id),
        docTitle: resolveDocTitle(doc as Record<string, unknown>, id, useAsTitle),
        forensics,
        req,
        tenant:
          tenantFieldName ?
            extractTenant(doc as Record<string, unknown>, tenantFieldName)
          : undefined,
        tenantFieldName,
        tenantName:
          tenantFieldName ?
            extractTenantName(doc as Record<string, unknown>, tenantFieldName)
          : undefined,
      })
    } catch (error) {
      req.payload.logger.error(
        { collection: collectionSlug, docId: id, err: error, operation: 'delete' },
        '[payload-audit] Failed to write audit log (afterDelete)',
      )
      // Surface the failure (log alone is not enough for silent audit loss).
      // The callback is guarded: notifying must never break the operation.
      if (onWriteError) {
        try {
          onWriteError(error, {
            action,
            auditCollectionSlug,
            collection: collectionSlug,
            docId: String(id),
            operation: 'delete',
          })
        } catch (callbackError) {
          req.payload.logger.error(
            { err: callbackError },
            '[payload-audit] onWriteError callback failed (afterDelete)',
          )
        }
      }
    }

    return doc
  }
}
