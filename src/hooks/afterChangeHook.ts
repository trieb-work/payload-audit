import type { CollectionAfterChangeHook } from 'payload'

import type { AuditAction, AuditHookOptions } from '../types.js'

import { extractTenant, extractTenantName } from '../utils/extractTenant.js'
import { resolveDocTitle } from '../utils/resolveDocTitle.js'
import { shouldSkipDocumentAudit } from '../utils/shouldSkipDocumentAudit.js'
import { writeAuditLog } from '../utils/writeAuditLog.js'

/**
 * Builds an `afterChange` hook that records a create or update audit entry.
 *
 * On upload-enabled collections a create is recorded as `file_upload`, since
 * the document represents a newly stored file; everything else maps to the
 * standard `create` / `update` actions.
 *
 * Failures are logged but never thrown — audit logging must not break the
 * operation that triggered it. An optional `onWriteError` callback additionally
 * surfaces the failure to the host application (e.g. error tracking) and is
 * itself guarded so it can never break the operation either.
 * `context.skipAuditLog` opts a single operation
 * out; `skipAuthInternalAudit` suppresses only auth-collection writes during
 * Payload login/logout handling.
 */
export function createAuditAfterChangeHook(options: AuditHookOptions): CollectionAfterChangeHook {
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

  return async ({ context, doc, operation, req }) => {
    if (shouldSkipDocumentAudit(context, collectionSlug, authCollectionSlugs)) {
      return doc
    }

    const action: AuditAction =
      operation === 'create' ?
        isUpload ? 'file_upload'
        : 'create'
      : 'update'

    try {
      await writeAuditLog({
        action,
        auditCollectionSlug,
        authCollectionSlugs,
        collection: collectionSlug,
        delegation,
        docId: String(doc.id),
        docTitle: resolveDocTitle(doc, doc.id, useAsTitle),
        forensics,
        req,
        tenant: tenantFieldName ? extractTenant(doc, tenantFieldName) : undefined,
        tenantFieldName,
        tenantName: tenantFieldName ? extractTenantName(doc, tenantFieldName) : undefined,
      })
    } catch (error) {
      req.payload.logger.error(
        { collection: collectionSlug, docId: doc?.id, err: error, operation },
        '[payload-audit] Failed to write audit log (afterChange)',
      )
      // Surface the failure (log alone is not enough for silent audit loss).
      // The callback is guarded: notifying must never break the operation.
      if (onWriteError) {
        try {
          onWriteError(error, {
            action,
            auditCollectionSlug,
            collection: collectionSlug,
            docId: doc?.id != null ? String(doc.id) : '',
            operation,
          })
        } catch (callbackError) {
          req.payload.logger.error(
            { err: callbackError },
            '[payload-audit] onWriteError callback failed (afterChange)',
          )
        }
      }
    }

    return doc
  }
}
