---
'@trieb.work/payload-audit': minor
---

Add `onWriteError` option and `AuditWriteErrorContext` /
`AuditWriteErrorHandler` types. Failed audit writes (afterChange, afterDelete,
auth events) are still logged and never break the audited operation, but the
host can now be notified via a guarded callback. The audit insert runs on a
request copy without `transactionID`, so a failing audit write never rolls back
the business write (or uncommitted audit entry does not abort the operation).
