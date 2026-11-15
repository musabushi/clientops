import { Router } from 'express'
import { adComputers, AdUnavailableError } from '../ad/index.js'
import { audit } from '../lib/audit.js'
import { store } from '../lib/store.js'
import { isDemoMode } from '../providers/index.js'
import { getHostDetail, getHosts } from '../services/monitoring.js'
import type { HostRole, InventoryHost } from '../types.js'

export const hostsRouter = Router()

const ROLES: HostRole[] = ['server', 'workstation', 'laptop']
const HOSTNAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,62}$/

interface DiscoverCandidate {
  hostname: string
  role: HostRole
  site: string
  department?: string
}

const DISCOVERABLE: DiscoverCandidate[] = [
  { hostname: 'WS-1007', role: 'workstation', site: 'Stockholm', department: 'Ekonomi' },
  { hostname: 'WS-1008', role: 'workstation', site: 'Göteborg', department: 'Produktion' },
  { hostname: 'LT-2004', role: 'laptop', site: 'Stockholm', department: 'Sälj' },
  { hostname: 'SRV-TEST01', role: 'server', site: 'Stockholm', department: 'IT' },
]

function createHost(input: {
  hostname: string
  role: HostRole
  site: string
  department?: string
  source: InventoryHost['source']
}): InventoryHost | null {
  const hostname = input.hostname.trim()
  if (store.data.hosts.some((host) => host.hostname.toLowerCase() === hostname.toLowerCase())) {
    return null
  }
  const host: InventoryHost = {
    id: hostname.toLowerCase().replace(/[^a-z0-9._-]/g, '-'),
    hostname,
    fqdn: `${hostname.toLowerCase()}.${store.data.settings.domain}`,
    role: input.role,
    site: input.site || 'Stockholm',
    department: input.department,
    tags: [],
    notes: '',
    source: input.source,
    createdAt: new Date().toISOString(),
  }
  store.data.hosts.push(host)
  store.save()
  return host
}

hostsRouter.get('/hosts', async (_req, res) => {
  res.json({ hosts: await getHosts() })
})

hostsRouter.post('/hosts/discover', async (_req, res) => {
  let candidates: DiscoverCandidate[] = DISCOVERABLE
  if (!isDemoMode()) {
    try {
      const computers = await adComputers()
      candidates = computers
        .filter((computer) => computer.enabled)
        .map((computer) => ({
          hostname: computer.name,
          role: /^SRV-/i.test(computer.name) || /server/i.test(computer.os)
            ? ('server' as HostRole)
            : /^LT-/i.test(computer.name)
              ? ('laptop' as HostRole)
              : ('workstation' as HostRole),
          site: computer.ou?.split('/').pop() || 'Stockholm',
          department: computer.description || undefined,
        }))
    } catch (error) {
      if (error instanceof AdUnavailableError) {
        res.status(503).json({ error: error.message })
        return
      }
      throw error
    }
  }

  const added: InventoryHost[] = []
  for (const candidate of candidates) {
    const host = createHost({ ...candidate, source: 'ad' })
    if (host) added.push(host)
  }

  if (added.length) {
    audit({
      action: 'host.discover',
      target: 'Active Directory',
      detail: `La till ${added.length} dator(er): ${added.map((host) => host.hostname).join(', ')}`,
      result: 'success',
    })
  }

  res.json({ added, skipped: candidates.length - added.length })
})

hostsRouter.post('/hosts', (req, res) => {
  const body = (req.body ?? {}) as {
    hostname?: string
    role?: HostRole
    site?: string
    department?: string
    tags?: string[]
    notes?: string
  }
  const hostname = String(body.hostname ?? '').trim()
  if (!HOSTNAME_PATTERN.test(hostname)) {
    res.status(400).json({ error: 'Ange ett giltigt datornamn (t.ex. WS-1009).' })
    return
  }
  const role = body.role && ROLES.includes(body.role) ? body.role : 'workstation'
  const host = createHost({
    hostname,
    role,
    site: String(body.site ?? 'Stockholm'),
    department: body.department,
    source: 'manual',
  })
  if (!host) {
    res.status(409).json({ error: `${hostname} finns redan i inventariet.` })
    return
  }
  host.tags = Array.isArray(body.tags) ? body.tags.map(String).slice(0, 8) : []
  host.notes = String(body.notes ?? '').slice(0, 500)
  store.save()
  audit({
    action: 'host.add',
    target: host.hostname,
    detail: `La till ${host.hostname} (${role})`,
    result: 'success',
    hostId: host.id,
  })
  res.status(201).json({ host })
})

hostsRouter.get('/hosts/:id', async (req, res) => {
  const detail = await getHostDetail(req.params.id)
  if (!detail) {
    res.status(404).json({ error: 'Datorn hittades inte.' })
    return
  }
  res.json(detail)
})

hostsRouter.post('/hosts/:id/refresh', async (req, res) => {
  const detail = await getHostDetail(req.params.id, true)
  if (!detail) {
    res.status(404).json({ error: 'Datorn hittades inte.' })
    return
  }
  res.json(detail)
})

hostsRouter.patch('/hosts/:id', (req, res) => {
  const host = store.data.hosts.find((item) => item.id === req.params.id)
  if (!host) {
    res.status(404).json({ error: 'Datorn hittades inte.' })
    return
  }
  const body = (req.body ?? {}) as { role?: HostRole; site?: string; department?: string; tags?: string[]; notes?: string }
  if (body.role && ROLES.includes(body.role)) host.role = body.role
  if (typeof body.site === 'string' && body.site.trim()) host.site = body.site.trim().slice(0, 60)
  if (typeof body.department === 'string') host.department = body.department.trim().slice(0, 60) || undefined
  if (Array.isArray(body.tags)) host.tags = body.tags.map(String).slice(0, 8)
  if (typeof body.notes === 'string') host.notes = body.notes.slice(0, 500)
  store.save()
  res.json({ host })
})

hostsRouter.delete('/hosts/:id', (req, res) => {
  const index = store.data.hosts.findIndex((item) => item.id === req.params.id)
  if (index === -1) {
    res.status(404).json({ error: 'Datorn hittades inte.' })
    return
  }
  const [removed] = store.data.hosts.splice(index, 1)
  store.save()
  if (removed) {
    audit({
      action: 'host.remove',
      target: removed.hostname,
      detail: 'Tog bort datorn från inventariet',
      result: 'success',
      hostId: removed.id,
    })
  }
  res.json({ ok: true })
})
