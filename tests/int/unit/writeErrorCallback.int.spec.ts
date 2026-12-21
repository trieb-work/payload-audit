import type { SanitizedCollectionConfig } from 'payload'

import { describe, expect, it, vi } from 'vitest'

import type { PayloadRequest } from '../../../src/types'

import { createAuditAfterChangeHook } from '../../../src/hooks/afterChangeHook'
import { createAuditAfterDeleteHook } from '../../../src/hooks/afterDeleteHook'
import { AUDIT_LOG_CUSTOM_KEY } from '../../../src/types'
import { emitAuthEvent } from '../../../src/utils/emitAuthEvent'
import { resolveAuthEventsConfig } from '../../../src/utils/resolveAuthEvents'

const writeError = new Error('audit insert failed')

const makeReq = (create: ReturnType<typeof vi.fn>) =>
  ({
    headers: new Headers({ 'user-agent': 'unit-test/1.0' }),
    payload: {
      config: { custom: {} },
      create,
      logger: { error: vi.fn() },
    },
    transactionID: 'business-tx',
  }) as unknown as PayloadRequest

const hookOptions = (onWriteError?: (error: unknown, context: unknown) => void) => ({
  auditCollectionSlug: 'audit-logs',
  authCollectionSlugs: ['users'],
  collectionSlug: 'posts',
  isUpload: false,
  onWriteError,
})

const runtime = (onWriteError?: (error: unknown, context: unknown) => void) => ({
  auditCollectionSlug: 'audit-logs',
  authCollectionSlugs: ['users'],
  authEvents: resolveAuthEventsConfig(),
  delegation: { enabled: true, maxChainDepth: 10 },
  forensics: {
    authStrategy: true,
    requestMethod: true,
    requestPath: false,
    tokenFingerprint: true,
  },
  onWriteError,
})

describe('onWriteError (afterChange)', () => {
  it('reports the failed audit write and the context to the host', async () => {
    const create = vi.fn().mockRejectedValue(writeError)
    const onWriteError = vi.fn()
    const req = makeReq(create)

    await createAuditAfterChangeHook(hookOptions(onWriteError))({
      collection: { slug: 'posts' } as SanitizedCollectionConfig,
      context: {},
      data: {},
      doc: { id: 'p1', title: 'Hello' },
      operation: 'update',
      previousDoc: {},
      req,
    })

    expect(onWriteError).toHaveBeenCalledTimes(1)
    expect(onWriteError).toHaveBeenCalledWith(writeError, {
      action: 'update',
      auditCollectionSlug: 'audit-logs',
      collection: 'posts',
      docId: 'p1',
      operation: 'update',
    })
  })

  it('does not break the operation when the callback throws', async () => {
    const create = vi.fn().mockRejectedValue(writeError)
    const onWriteError = vi.fn(() => {
      throw new Error('tracking down')
    })
    const req = makeReq(create)

    await expect(
      createAuditAfterChangeHook(hookOptions(onWriteError))({
        collection: { slug: 'posts' } as SanitizedCollectionConfig,
        context: {},
        data: {},
        doc: { id: 'p1', title: 'Hello' },
        operation: 'create',
        previousDoc: {},
        req,
      }),
    ).resolves.toEqual({ id: 'p1', title: 'Hello' })
    expect(req.payload.logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ err: expect.any(Error) }),
      '[payload-audit] onWriteError callback failed (afterChange)',
    )
  })
})

describe('onWriteError (afterDelete)', () => {
  it('reports the failed audit write and the context to the host', async () => {
    const create = vi.fn().mockRejectedValue(writeError)
    const onWriteError = vi.fn()
    const req = makeReq(create)

    await createAuditAfterDeleteHook(hookOptions(onWriteError))({
      id: 'p1',
      collection: { slug: 'posts' } as SanitizedCollectionConfig,
      context: {},
      doc: { id: 'p1', title: 'Hello' },
      req,
    })

    expect(onWriteError).toHaveBeenCalledWith(writeError, {
      action: 'delete',
      auditCollectionSlug: 'audit-logs',
      collection: 'posts',
      docId: 'p1',
      operation: 'delete',
    })
  })

  it('does not break the operation when the callback throws', async () => {
    const create = vi.fn().mockRejectedValue(writeError)
    const onWriteError = vi.fn(() => {
      throw new Error('tracking down')
    })
    const req = makeReq(create)

    await expect(
      createAuditAfterDeleteHook(hookOptions(onWriteError))({
        id: 'p1',
        collection: { slug: 'posts' } as SanitizedCollectionConfig,
        context: {},
        doc: { id: 'p1' },
        req,
      }),
    ).resolves.toEqual({ id: 'p1' })
    expect(req.payload.logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ err: expect.any(Error) }),
      '[payload-audit] onWriteError callback failed (afterDelete)',
    )
  })
})

describe('onWriteError (auth events)', () => {
  it('reports failed auth audit writes via config.custom.auditLog', async () => {
    const create = vi.fn().mockRejectedValue(writeError)
    const onWriteError = vi.fn()
    const req = makeReq(create)
    ;(req.payload as unknown as { config: { custom: Record<string, unknown> } }).config.custom = {
      [AUDIT_LOG_CUSTOM_KEY]: runtime(onWriteError),
    }

    await emitAuthEvent({
      event: 'login.success',
      req,
      user: { id: 'u1', collection: 'users', email: 'a@example.com' },
    })

    expect(onWriteError).toHaveBeenCalledWith(writeError, {
      action: 'auth.login.success',
      auditCollectionSlug: 'audit-logs',
      collection: 'users',
      docId: 'u1',
      operation: 'login.success',
    })
  })

  it('does not break auth when the callback throws', async () => {
    const create = vi.fn().mockRejectedValue(writeError)
    const onWriteError = vi.fn(() => {
      throw new Error('tracking down')
    })
    const req = makeReq(create)
    ;(req.payload as unknown as { config: { custom: Record<string, unknown> } }).config.custom = {
      [AUDIT_LOG_CUSTOM_KEY]: runtime(onWriteError),
    }

    await expect(
      emitAuthEvent({
        event: 'logout',
        req,
        user: { id: 'u1', collection: 'users' },
      }),
    ).resolves.toBeUndefined()
    expect(req.payload.logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ err: expect.any(Error) }),
      '[payload-audit] onWriteError callback failed (auth event)',
    )
  })
})
