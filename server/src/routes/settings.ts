import { Router } from 'express'
import { audit } from '../lib/audit.js'
import { resetSystemFacts } from '../lib/system.js'
import { store } from '../lib/store.js'
import { invalidateHostCache } from '../providers/hosts-live.js'
import type { Settings } from '../types.js'

export const settingsRouter = Router()

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

settingsRouter.get('/settings', (_req, res) => {
  res.json({ settings: store.data.settings })
})

settingsRouter.put('/settings', (req, res) => {
  const body = (req.body ?? {}) as Partial<Settings>
  const current = store.data.settings
  const next: Settings = { ...current }
  const changes: string[] = []

  if (body.mode === 'demo' || body.mode === 'live') {
    if (body.mode !== current.mode) changes.push(`Läge: ${current.mode} → ${body.mode}`)
    next.mode = body.mode
  }
  if (typeof body.company === 'string' && body.company.trim()) {
    const value = body.company.trim().slice(0, 80)
    if (value !== current.company) changes.push(`Företag: ${value}`)
    next.company = value
  }
  if (typeof body.domain === 'string' && body.domain.trim()) {
    const value = body.domain.trim().toLowerCase().slice(0, 80)
    if (value !== current.domain) changes.push(`Domän: ${value}`)
    next.domain = value
  }
  if (Number.isFinite(body.refreshSeconds)) {
    const value = clamp(Math.round(Number(body.refreshSeconds)), 5, 600)
    if (value !== current.refreshSeconds) changes.push(`Uppdateringsintervall: ${value} s`)
    next.refreshSeconds = value
  }
  if (Number.isFinite(body.ramWarningPct)) {
    const value = clamp(Math.round(Number(body.ramWarningPct)), 50, 99)
    if (value !== current.ramWarningPct) changes.push(`RAM-varning: ${value} %`)
    next.ramWarningPct = value
  }
  if (Number.isFinite(body.diskWarningPct)) {
    const value = clamp(Number(body.diskWarningPct), 50, 98)
    if (value !== current.diskWarningPct) changes.push(`Diskvarning: ${value} %`)
    next.diskWarningPct = value
  }
  if (Number.isFinite(body.diskCriticalPct)) {
    const value = clamp(Number(body.diskCriticalPct), 55, 99.5)
    if (value !== current.diskCriticalPct) changes.push(`Kritisk disk: ${value} %`)
    next.diskCriticalPct = value
  }
  if (next.diskCriticalPct <= next.diskWarningPct) {
    next.diskCriticalPct = Math.min(99.5, next.diskWarningPct + 1)
  }
  if (Number.isFinite(body.scriptTimeoutSeconds)) {
    const value = clamp(Math.round(Number(body.scriptTimeoutSeconds)), 5, 3600)
    if (value !== current.scriptTimeoutSeconds) changes.push(`Script-timeout: ${value} s`)
    next.scriptTimeoutSeconds = value
  }
  if (typeof body.requireConfirm === 'boolean') {
    if (body.requireConfirm !== current.requireConfirm) {
      changes.push(`Bekräftelse vid destruktiva kommandon: ${body.requireConfirm ? 'på' : 'av'}`)
    }
    next.requireConfirm = body.requireConfirm
  }
  if (typeof body.readOnly === 'boolean') {
    if (body.readOnly !== current.readOnly) changes.push(`Read-only-läge: ${body.readOnly ? 'på' : 'av'}`)
    next.readOnly = body.readOnly
  }

  store.data.settings = next
  store.save()

  if (next.mode !== current.mode) {
    invalidateHostCache()
    resetSystemFacts()
  }

  if (changes.length) {
    audit({
      action: 'settings.update',
      target: 'Inställningar',
      detail: changes.join(' · '),
      result: 'success',
    })
  }

  res.json({ settings: next, changed: changes })
})
