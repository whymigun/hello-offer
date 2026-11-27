import { beforeEach, describe, expect, it } from 'vitest'
import { appendCallLog, createCallLog, MAX_CALL_LOGS } from './callLog'
import { storage } from './storage'
import type { CallLog } from '../types'

beforeEach(() => {
  localStorage.clear()
})

describe('callLog', () => {
  it('createCallLog 生成唯一 id 与时间戳', () => {
    const a = createCallLog({ kind: 'generate', ok: true, durationMs: 120 })
    const b = createCallLog({ kind: 'generate', ok: true, durationMs: 120 })
    expect(a.id).not.toBe(b.id)
    expect(a.createdAt).toBeGreaterThan(0)
  })

  it('appendCallLog 追加日志', async () => {
    await appendCallLog(createCallLog({ kind: 'extract', ok: true, durationMs: 10 }))
    const logs = await storage.getCallLogs()
    expect(logs).toHaveLength(1)
    expect(logs![0].kind).toBe('extract')
  })

  it('超过上限时淘汰最旧日志', async () => {
    const seeded: CallLog[] = Array.from({ length: MAX_CALL_LOGS }, (_, index) => ({
      id: `old-${index}`,
      kind: 'generate',
      ok: true,
      durationMs: 1,
      createdAt: index,
    }))
    await storage.saveCallLogs(seeded)
    await appendCallLog(createCallLog({ kind: 'search', ok: true, durationMs: 2 }))
    const logs = await storage.getCallLogs()
    expect(logs).toHaveLength(MAX_CALL_LOGS)
    expect(logs![0].id).toBe('old-1')
    expect(logs!.at(-1)!.kind).toBe('search')
  })
})