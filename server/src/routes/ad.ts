import { Router } from 'express'
import {
  adAddMember,
  adComputers,
  adGroupDetail,
  adGroups,
  adOverview,
  adOus,
  adRemoveMember,
  adUsers,
} from '../ad/index.js'
import { audit } from '../lib/audit.js'
import { store } from '../lib/store.js'

export const adRouter = Router()

function query(req: { query: Record<string, unknown> }): string {
  return String(req.query.q ?? '')
}

adRouter.get('/ad/overview', async (_req, res) => {
  res.json(await adOverview())
})

adRouter.get('/ad/users', async (req, res) => {
  res.json({ users: await adUsers(query(req)) })
})

adRouter.get('/ad/groups', async (req, res) => {
  res.json({ groups: await adGroups(query(req)) })
})

adRouter.get('/ad/groups/:sam', async (req, res) => {
  const detail = await adGroupDetail(req.params.sam)
  if (!detail) {
    res.status(404).json({ error: 'Gruppen hittades inte.' })
    return
  }
  res.json(detail)
})

adRouter.post('/ad/groups/:sam/members', async (req, res) => {
  if (store.data.settings.readOnly) {
    res.status(403).json({ error: 'Verktyget är i read-only-läge.' })
    return
  }
  const body = (req.body ?? {}) as { member?: string; action?: 'add' | 'remove' }
  const member = String(body.member ?? '').trim()
  if (!member) {
    res.status(400).json({ error: 'Ange en användare.' })
    return
  }
  const action = body.action === 'remove' ? 'remove' : 'add'
  try {
    const detail =
      action === 'add'
        ? await adAddMember(req.params.sam, member)
        : await adRemoveMember(req.params.sam, member)
    audit({
      action: action === 'add' ? 'ad.member.add' : 'ad.member.remove',
      target: detail.group.name,
      detail: `${action === 'add' ? 'Lade till' : 'Tog bort'} ${member}`,
      result: 'success',
    })
    res.json(detail)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Kunde inte uppdatera gruppen.'
    res.status(400).json({ error: message })
  }
})

adRouter.get('/ad/computers', async (req, res) => {
  const computers = await adComputers(query(req))
  res.json({ computers })
})

adRouter.get('/ad/ous', async (_req, res) => {
  res.json({ ous: await adOus() })
})
