import { randomUUID } from 'node:crypto'
import type { AuditAction, AuditEntry, AuditResult } from '../types.js'
import { store } from './store.js'

export function currentActor(): string {
  return process.env.CLIENTOPS_ACTOR || process.env.USERNAME || process.env.USER || 'okänd'
}

export function audit(input: {
  action: AuditAction
  target: string
  detail: string
  result: AuditResult
  hostId?: string
  durationMs?: number
  actor?: string
}): AuditEntry {
  const entry: AuditEntry = {
    id: randomUUID(),
    ts: new Date().toISOString(),
    actor: input.actor ?? currentActor(),
    action: input.action,
    target: input.target,
    detail: input.detail,
    result: input.result,
    hostId: input.hostId,
    durationMs: input.durationMs,
  }
  store.data.audit.unshift(entry)
  if (store.data.audit.length > 800) {
    store.data.audit.length = 800
  }
  store.save()
  return entry
}

export function updateAudit(
  id: string,
  patch: Partial<Pick<AuditEntry, 'result' | 'durationMs' | 'detail'>>,
): void {
  const entry = store.data.audit.find((item) => item.id === id)
  if (!entry) return
  Object.assign(entry, patch)
  store.save()
}
