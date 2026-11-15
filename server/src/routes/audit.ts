import { Router } from 'express'
import { store } from '../lib/store.js'

export const auditRouter = Router()

auditRouter.get('/audit', (req, res) => {
  const limit = Math.min(500, Math.max(1, Number(req.query.limit ?? 100)))
  const query = String(req.query.q ?? '').toLowerCase().trim()
  const resultFilter = String(req.query.result ?? '')
  const actionFilter = String(req.query.action ?? '')

  let entries = store.data.audit
  if (query) {
    entries = entries.filter(
      (entry) =>
        entry.target.toLowerCase().includes(query) ||
        entry.detail.toLowerCase().includes(query) ||
        entry.actor.toLowerCase().includes(query),
    )
  }
  if (resultFilter) entries = entries.filter((entry) => entry.result === resultFilter)
  if (actionFilter) entries = entries.filter((entry) => entry.action === actionFilter)

  res.json({ entries: entries.slice(0, limit), total: entries.length })
})
