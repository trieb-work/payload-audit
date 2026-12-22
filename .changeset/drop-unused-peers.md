---
'@trieb.work/payload-audit': patch
---

Drop unused peer dependencies `next`, `react` and `@payloadcms/db-mongodb`. The
plugin only imports `payload` (plus `node:crypto`), so consumers on Next 16 or
other database adapters no longer get unmet-peer warnings.
