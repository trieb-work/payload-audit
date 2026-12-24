---
'@trieb.work/payload-audit': patch
---

Fix ESM loading in Node: relative imports in `dist/` now use explicit `.js`
extensions, so `import('@trieb.work/payload-audit')` works outside bundlers
(fixes #19).
