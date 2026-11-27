import type { CallLog } from '../types'
import { storage } from './storage'

export const MAX_CALL_LOGS = 500

let sequence = 0

export function createCallLog(input: Omit<CallLog, 'id' | 'createdAt'>): CallLog {
  sequence += 1
  const now = Date.now()
  return { ...input, id: `log-${now}-${sequence}`, createdAt: now }
}

export async function appendCallLog(log: CallLog): Promise<void> {
  try {
    const existing = (await storage.getCallLogs()) ?? []
    const next = [...existing, log].slice(-MAX_CALL_LOGS)
    await storage.saveCallLogs(next)
  } catch {
    // 日志是 best-effort，写入失败不影响主流程
  }
}