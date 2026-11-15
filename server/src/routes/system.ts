import os from 'node:os'
import { Router } from 'express'
import { currentActor } from '../lib/audit.js'
import { getSystemFacts } from '../lib/system.js'
import { store } from '../lib/store.js'

const startedAt = new Date().toISOString()

export const systemRouter = Router()

systemRouter.get('/system', async (_req, res) => {
  const facts = await getSystemFacts()
  const settings = store.data.settings
  res.json({
    app: 'ClientOps',
    version: '0.1.0',
    mode: settings.mode,
    user: currentActor(),
    host: os.hostname(),
    platform: `${os.type()} ${os.release()}`,
    powershell: facts.powershell,
    adModule: facts.adModule,
    domainJoined: facts.domainJoined,
    domain: facts.domain || settings.domain,
    startedAt,
    demo: settings.mode === 'demo',
  })
})
