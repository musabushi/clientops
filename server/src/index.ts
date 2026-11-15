import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import cors from 'cors'
import express, { type NextFunction, type Request, type Response } from 'express'
import { adRouter } from './routes/ad.js'
import { auditRouter } from './routes/audit.js'
import { dashboardRouter } from './routes/dashboard.js'
import { hostsRouter } from './routes/hosts.js'
import { jobsRouter } from './routes/jobs.js'
import { scriptsRouter } from './routes/scripts.js'
import { settingsRouter } from './routes/settings.js'
import { systemRouter } from './routes/system.js'
import { store } from './lib/store.js'

const app = express()
app.disable('x-powered-by')
app.use(cors())
app.use(express.json({ limit: '2mb' }))

app.use(
  '/api',
  systemRouter,
  settingsRouter,
  dashboardRouter,
  hostsRouter,
  scriptsRouter,
  jobsRouter,
  adRouter,
  auditRouter,
)

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API-endpointen finns inte.' })
})

const here = path.dirname(fileURLToPath(import.meta.url))
const webDist = path.resolve(here, '../../web/dist')

if (fs.existsSync(webDist)) {
  app.use(express.static(webDist))
  app.use((req, res, next) => {
    if (req.method !== 'GET') {
      next()
      return
    }
    res.sendFile(path.join(webDist, 'index.html'))
  })
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const name = (err as Error)?.name
  if (name === 'AdUnavailableError') {
    res.status(503).json({ error: (err as Error).message })
    return
  }
  console.error('[api]', err)
  const message = err instanceof Error ? err.message : 'Internt serverfel'
  res.status(500).json({ error: message })
})

const port = Number(process.env.PORT ?? 5177)

app.listen(port, () => {
  console.log(`ClientOps API lyssnar på http://localhost:${port}`)
  console.log(`Läge: ${store.data.settings.mode === 'demo' ? 'DEMO (fejkdata)' : 'LIVE (WinRM + AD)'}`)
  console.log(`Datorer i inventariet: ${store.data.hosts.length}`)
})
