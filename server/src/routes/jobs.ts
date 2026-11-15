import { Router } from 'express'
import { jobs } from '../lib/jobs.js'
import { store } from '../lib/store.js'
import { collectOne } from '../providers/index.js'
import { offlineSnapshot } from '../providers/hosts-live.js'
import { startScriptJob } from '../services/runner.js'
import type { HostSnapshot, InventoryHost } from '../types.js'

export const jobsRouter = Router()

const DANGEROUS = [
  { pattern: /\b(restart|stop|shutdown)[- ]computer\b/i, label: 'Startar om eller stänger av datorn' },
  {
    pattern: /\bremove-(item|adgroupmember|aduser|adcomputer|localuser|localgroupmember|ciminstance|cdxml)\b/i,
    label: 'Tar bort resurser',
  },
  { pattern: /\b(format-volume|clear-disk|initialize-disk)\b/i, label: 'Raderar eller formaterar en disk' },
  { pattern: /\b(set-executionpolicy|disable-[a-z]+|uninstall-[a-z]+)\b/i, label: 'Ändrar systemkonfiguration' },
  { pattern: /\bdel\s|\brmdir\b|\brd\s/i, label: 'Raderar filer eller mappar' },
]

function detectDangerous(code: string): string[] {
  const labels = new Set<string>()
  for (const rule of DANGEROUS) {
    if (rule.pattern.test(code)) labels.add(rule.label)
  }
  return [...labels]
}

jobsRouter.get('/jobs', (_req, res) => {
  res.json({ jobs: jobs.list(30) })
})

jobsRouter.get('/jobs/:id', (req, res) => {
  const job = jobs.get(req.params.id)
  if (!job) {
    res.status(404).json({ error: 'Körningen hittades inte.' })
    return
  }
  res.json({ job })
})

jobsRouter.post('/jobs/run', async (req, res) => {
  const settings = store.data.settings
  if (settings.readOnly) {
    res.status(403).json({ error: 'Verktyget är i read-only-läge. Stäng av det i Inställningar för att köra skript.' })
    return
  }

  const body = (req.body ?? {}) as {
    hostIds?: string[]
    code?: string
    scriptName?: string
    confirmed?: boolean
  }
  const code = String(body.code ?? '')
  if (!code.trim()) {
    res.status(400).json({ error: 'Skriptet är tomt.' })
    return
  }
  if (code.length > 20_000) {
    res.status(400).json({ error: 'Skriptet är för stort (max 20 000 tecken).' })
    return
  }

  const hostIds = Array.isArray(body.hostIds) ? body.hostIds.map(String).slice(0, 25) : []
  if (!hostIds.length) {
    res.status(400).json({ error: 'Välj minst en dator.' })
    return
  }

  const inventory = hostIds
    .map((id) => store.data.hosts.find((host) => host.id === id))
    .filter((host): host is InventoryHost => Boolean(host))
  if (inventory.length !== hostIds.length) {
    res.status(400).json({ error: 'En eller flera valda datorer finns inte i inventariet.' })
    return
  }

  const matches = detectDangerous(code)
  if (matches.length && settings.requireConfirm && body.confirmed !== true) {
    res.status(409).json({ requiresConfirmation: true, matches })
    return
  }

  const snapshots: HostSnapshot[] = await Promise.all(
    inventory.map(async (host) => {
      try {
        return await collectOne(host)
      } catch {
        return offlineSnapshot(host)
      }
    }),
  )

  const scriptName = String(body.scriptName ?? 'Ad hoc-skript').slice(0, 100)
  const created = []
  for (let index = 0; index < inventory.length; index += 1) {
    const job = await startScriptJob({
      inv: inventory[index]!,
      snapshot: snapshots[index]!,
      scriptName,
      code,
    })
    const { events: _events, ...rest } = job
    created.push(rest)
  }

  res.status(202).json({ jobs: created })
})

jobsRouter.post('/jobs/:id/cancel', (req, res) => {
  const cancelled = jobs.cancel(req.params.id)
  res.json({ cancelled })
})

jobsRouter.get('/jobs/:id/stream', (req, res) => {
  const job = jobs.get(req.params.id)
  if (!job) {
    res.status(404).json({ error: 'Körningen hittades inte.' })
    return
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  })
  res.write('retry: 2000\n\n')

  const send = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  }

  for (const event of job.events) send('line', event)
  send('status', { status: job.status, exitCode: job.exitCode, finishedAt: job.finishedAt })

  if (job.status !== 'running') {
    send('end', {})
    res.end()
    return
  }

  let unsubscribe: () => void = () => {}
  const heartbeat = setInterval(() => res.write(': ping\n\n'), 15_000)
  const cleanup = () => {
    clearInterval(heartbeat)
    unsubscribe()
  }

  unsubscribe = jobs.subscribe(job.id, (message) => {
    if (message.kind === 'line') {
      send('line', message.event)
      return
    }
    send('status', message)
    send('end', {})
    cleanup()
    res.end()
  })

  req.on('close', cleanup)
})
